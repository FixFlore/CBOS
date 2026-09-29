import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { decryptFile, encryptFile, sha256File } from "./crypto";

// Backups (docs/database.md § Backups, validation-report § 11):
// - database via SQLite's online backup API (WAL-safe), integrity-checked, then encrypted;
// - managed media originals copied encrypted and incrementally (content-addressed by SHA-256);
// - renditions are NOT backed up (regenerable);
// - referenced originals (ADR-027) live outside BertoOS and are NOT backed up here (M10).
// Nothing here deletes or overwrites existing backups; restore never overwrites a live file.

export type BackupManifest = {
  format: "bertoos-db-backup/1";
  createdAt: string;
  label: string;
  plaintextSha256: string;
  plaintextBytes: number;
  encryptedFile: string;
};

function stamp(d = new Date()) {
  return d.toISOString().replace(/[:.]/g, "-");
}

export async function backupDatabase(
  sqlite: Database.Database,
  opts: { outDir: string; key: Buffer; label?: string },
): Promise<{ file: string; manifestFile: string; manifest: BackupManifest }> {
  fs.mkdirSync(opts.outDir, { recursive: true });
  const label = (opts.label ?? "manual").replace(/[^a-z0-9-]/gi, "");
  const base = `bertoos-${stamp()}-${label}`;
  const tmp = path.join(opts.outDir, `.${base}.tmp.db`);
  await sqlite.backup(tmp);
  try {
    const check = new Database(tmp, { readonly: true, fileMustExist: true });
    const result = (check.prepare("PRAGMA integrity_check").get() as { integrity_check: string })
      .integrity_check;
    check.close();
    if (result !== "ok") throw new Error(`Backup copy failed integrity check: ${result}`);
    const plaintextSha256 = await sha256File(tmp);
    const plaintextBytes = fs.statSync(tmp).size;
    const file = path.join(opts.outDir, `${base}.db.enc`);
    await encryptFile(tmp, file, opts.key);
    const manifest: BackupManifest = {
      format: "bertoos-db-backup/1",
      createdAt: new Date().toISOString(),
      label,
      plaintextSha256,
      plaintextBytes,
      encryptedFile: path.basename(file),
    };
    const manifestFile = path.join(opts.outDir, `${base}.json`);
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), { flag: "wx" });
    return { file, manifestFile, manifest };
  } finally {
    fs.rmSync(tmp, { force: true }); // our own plaintext temp copy only
  }
}

export async function restoreDatabase(opts: {
  encryptedFile: string;
  key: Buffer;
  targetPath: string;
}): Promise<{ targetPath: string; sha256: string; verifiedAgainstManifest: boolean }> {
  if (fs.existsSync(opts.targetPath)) {
    throw new Error(`Refusing to overwrite existing file: ${opts.targetPath}`);
  }
  fs.mkdirSync(path.dirname(opts.targetPath), { recursive: true });
  await decryptFile(opts.encryptedFile, opts.targetPath, opts.key);
  const sha256 = await sha256File(opts.targetPath);
  const manifestFile = opts.encryptedFile.replace(/\.db\.enc$/, ".json");
  let verifiedAgainstManifest = false;
  if (fs.existsSync(manifestFile)) {
    const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8")) as BackupManifest;
    if (manifest.plaintextSha256 !== sha256)
      throw new Error("Restored database does not match its manifest hash");
    verifiedAgainstManifest = true;
  }
  const db = new Database(opts.targetPath, { readonly: true, fileMustExist: true });
  const result = (db.prepare("PRAGMA integrity_check").get() as { integrity_check: string })
    .integrity_check;
  db.close();
  if (result !== "ok") throw new Error(`Restored database failed integrity check: ${result}`);
  return { targetPath: opts.targetPath, sha256, verifiedAgainstManifest };
}

/** Incremental encrypted copy of managed originals (content-addressed, immutable). */
export async function backupManagedOriginals(opts: {
  originals: { sha256: string; absolutePath: string }[];
  outDir: string;
  key: Buffer;
}): Promise<{ copied: number; skipped: number }> {
  const mediaDir = path.join(opts.outDir, "media");
  fs.mkdirSync(mediaDir, { recursive: true });
  let copied = 0;
  let skipped = 0;
  for (const o of opts.originals) {
    const dest = path.join(mediaDir, `${o.sha256}.enc`);
    if (fs.existsSync(dest)) {
      skipped++;
      continue;
    }
    const actual = await sha256File(o.absolutePath);
    if (actual !== o.sha256) throw new Error(`Managed original changed on disk: ${o.sha256}`);
    await encryptFile(o.absolutePath, dest, opts.key);
    copied++;
  }
  return { copied, skipped };
}
