import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fail, loadEnv, parseArgs } from "./_cli";

// npm run catalog:import -- --as owner@example.com scripts/seed/sofas-2026-09-30.json
// Imports sofa/corner models from the owner's data sheet (converted to JSON) through the normal
// authorized use case. Models that already exist (same name + kind) are skipped, never overwritten.
loadEnv();
const { flags, positional } = parseArgs();
const { getConfig } = await import("@/server/config");
const { openDatabase } = await import("@/server/db/client");
const { configureLogger } = await import("@/server/logger");
const { importCatalog } = await import("@/server/usecases/catalog");
const { users } = await import("@/server/db/schema");
const { eq } = await import("drizzle-orm");

const file = positional[0];
if (typeof flags.as !== "string" || !file) {
  fail("Usage: npm run catalog:import -- --as owner@example.com <catalog.json>");
}

try {
  const config = getConfig();
  configureLogger({ level: config.logLevel, dir: path.join(config.dataDir, "logs") });
  const db = openDatabase(config.databasePath);
  const u = db.select().from(users).where(eq(users.email, flags.as.toLowerCase())).get();
  if (!u || u.status !== "active") fail(`No active user ${flags.as}`); // the use case checks permissions
  const ctx = {
    db,
    config,
    principal: { userId: u.id, role: u.role, name: u.name, email: u.email, sessionTokenHash: null },
    requestId: `cli-${crypto.randomUUID()}`,
    ip: "local-cli",
  };
  const report = importCatalog(ctx, JSON.parse(fs.readFileSync(path.resolve(file), "utf8")));
  db.$client.close();
  console.log(`✔ created ${report.created.length} models, ${report.prices} prices`);
  if (report.skipped.length)
    console.log(`  skipped (already present): ${report.skipped.join(", ")}`);
} catch (e) {
  fail((e as Error).message);
}
