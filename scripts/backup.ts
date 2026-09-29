import path from "node:path";
import { fail, loadEnv, parseArgs } from "./_cli";

// npm run backup [-- --label daily]
// Encrypted database backup + incremental encrypted copy of managed originals.
// Referenced originals (ADR-027) are outside BertoOS and are NOT included (decision M10).
// Schedule with Windows Task Scheduler (hourly during opening hours, daily) — see README.
loadEnv();
const { flags } = parseArgs();
const { getConfig } = await import("@/server/config");
const { openDatabase } = await import("@/server/db/client");
const { backupDatabase, backupManagedOriginals } = await import("@/server/backup/backup");
const { mediaAssets } = await import("@/server/db/schema");
const { eq } = await import("drizzle-orm");

try {
  const config = getConfig();
  if (!config.backupKey) fail("BACKUP_ENCRYPTION_KEY is not set");
  const outDir = path.join(config.dataDir, "backups");
  const db = openDatabase(config.databasePath);
  const label = typeof flags.label === "string" ? flags.label : "manual";
  const { file } = await backupDatabase(db.$client, { outDir, key: config.backupKey, label });
  const managed = db
    .select({ sha256: mediaAssets.sha256, managedPath: mediaAssets.managedPath })
    .from(mediaAssets)
    .where(eq(mediaAssets.storageMode, "managed"))
    .all();
  const originalsDir = path.join(config.dataDir, "media", "originals");
  const media = await backupManagedOriginals({
    originals: managed.map((m) => ({
      sha256: m.sha256,
      absolutePath: path.join(originalsDir, m.managedPath!),
    })),
    outDir,
    key: config.backupKey,
  });
  db.$client.close();
  console.log(`✔ Database backup: ${file}`);
  console.log(`✔ Managed originals: ${media.copied} copied, ${media.skipped} already backed up`);
} catch (e) {
  fail((e as Error).message);
}
