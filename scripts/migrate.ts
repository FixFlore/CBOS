import path from "node:path";
import { fail, loadEnv } from "./_cli";

// npm run db:migrate — applies committed migrations safely (backup first, invariants verified).
loadEnv();
const { getConfig } = await import("@/server/config");
const { runMigrations } = await import("@/server/db/migrate");

try {
  const config = getConfig();
  const r = await runMigrations({
    databasePath: config.databasePath,
    backupDir: path.join(config.dataDir, "backups"),
    backupKey: config.backupKey,
  });
  console.log(`✔ Database ready at ${config.databasePath} — ${r.applied} migration(s) applied.`);
  if (r.backupFile) console.log(`  Pre-migration backup: ${r.backupFile}`);
} catch (e) {
  fail((e as Error).message);
}
