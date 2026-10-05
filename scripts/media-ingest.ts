import crypto from "node:crypto";
import path from "node:path";
import { fail, loadEnv, parseArgs } from "./_cli";

// npm run media:ingest -- --as owner@example.com [--mode reference|copy] "<folder>"
// Indexes an existing image folder. Originals are only read, never modified. Runs as the named
// owner through the normal authorized use case (no bypass).
loadEnv();
const { flags, positional } = parseArgs();
const { getConfig } = await import("@/server/config");
const { openDatabase } = await import("@/server/db/client");
const { configureLogger } = await import("@/server/logger");
const { ingestFolder } = await import("@/server/usecases/media/ingest");
const { users } = await import("@/server/db/schema");
const { eq } = await import("drizzle-orm");

const folder = positional[0];
if (typeof flags.as !== "string" || !folder) {
  fail(
    'Usage: npm run media:ingest -- --as owner@example.com [--mode reference|copy] "C:\\path\\to\\images"',
  );
}
const mode = flags.mode === "copy" ? "copy" : "reference";

try {
  const config = getConfig();
  configureLogger({ level: config.logLevel, dir: path.join(config.dataDir, "logs") });
  const db = openDatabase(config.databasePath);
  const u = db.select().from(users).where(eq(users.email, flags.as.toLowerCase())).get();
  if (!u || u.status !== "active") fail(`No active user ${flags.as}`);
  const ctx = {
    db,
    config,
    principal: { userId: u.id, role: u.role, name: u.name, email: u.email, sessionTokenHash: null },
    requestId: `cli-${crypto.randomUUID()}`,
    ip: "local-cli",
  };
  console.log(`Indexing ${path.resolve(folder)} (${mode} mode). Originals are read-only.`);
  const r = await ingestFolder(
    ctx,
    { rootPath: folder, mode },
    {
      onProgress: (c) =>
        console.log(`  … ${c.filesSeen} files, ${c.assetsNew} new, ${c.rejected} rejected`),
    },
  );
  db.$client.close();
  console.log(`✔ Batch ${r.batchId} ${r.status}`);
  console.table({
    files: r.filesSeen,
    newImages: r.assetsNew,
    newLocations: r.sourcesNew,
    exactDuplicates: r.exactDuplicates,
    unchanged: r.unchangedSkipped,
    changed: r.sourcesChanged,
    missing: r.sourcesMissing,
    nearDuplicateCandidates: r.nearDuplicateCandidates,
    rejected: r.rejected,
  });
  if (r.status !== "completed") process.exit(1);
} catch (e) {
  fail((e as Error).message);
}
