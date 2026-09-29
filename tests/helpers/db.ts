import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDatabase, type Db } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";

export type TestEnv = { dir: string; dataDir: string; dbPath: string; db: Db; cleanup: () => void };

/** A real SQLite database in a temp directory, migrated from zero (bertoos-testing rule 2). */
export async function createTestDb(): Promise<TestEnv> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bertoos-test-"));
  const dataDir = path.join(dir, "data");
  const dbPath = path.join(dataDir, "bertoos.db");
  await runMigrations({
    databasePath: dbPath,
    backupDir: path.join(dataDir, "backups"),
    backupKey: null,
  });
  const db = openDatabase(dbPath);
  return {
    dir,
    dataDir,
    dbPath,
    db,
    cleanup: () => {
      try {
        db.$client.close();
      } catch {
        /* already closed */
      }
      removeTempDir(dir);
    },
  };
}

/**
 * Removes a test temp directory. Managed originals are read-only by design, and on Windows
 * deleting read-only or just-created files can fail transiently (e.g. antivirus scans), so write
 * permission is restored first and removal is retried. Only ever used on our own temp dirs.
 */
export function removeTempDir(dir: string): void {
  const makeWritable = (p: string) => {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const abs = path.join(p, e.name);
      if (e.isDirectory()) makeWritable(abs);
      else fs.chmodSync(abs, 0o666);
    }
  };
  try {
    makeWritable(dir);
  } catch {
    /* best effort */
  }
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

export const testKey = () => Buffer.from(process.env.BACKUP_ENCRYPTION_KEY!, "base64");
