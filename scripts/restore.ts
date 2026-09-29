import { fail, loadEnv, parseArgs } from "./_cli";

// npm run backup:restore -- --file data/backups/bertoos-....db.enc --target C:\restore\bertoos.db
// Decrypts and verifies a backup into a NEW file. Never overwrites an existing database; switching
// the running system to the restored file is a deliberate manual step (see README).
loadEnv();
const { flags } = parseArgs();
const { getConfig } = await import("@/server/config");
const { restoreDatabase } = await import("@/server/backup/backup");

if (typeof flags.file !== "string" || typeof flags.target !== "string") {
  fail("Usage: npm run backup:restore -- --file <backup.db.enc> --target <new-database-path>");
}
try {
  const config = getConfig();
  if (!config.backupKey) fail("BACKUP_ENCRYPTION_KEY is not set");
  const r = await restoreDatabase({
    encryptedFile: flags.file,
    key: config.backupKey,
    targetPath: flags.target,
  });
  console.log(
    `✔ Restored to ${r.targetPath} (sha256 ${r.sha256.slice(0, 12)}…, manifest verified: ${r.verifiedAgainstManifest})`,
  );
} catch (e) {
  fail((e as Error).message);
}
