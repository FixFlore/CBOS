import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fail, loadEnv, parseArgs } from "./_cli";

// npm run catalog:sync -- --as owner@example.com scripts/seed/sofas-sync-2026-09-30.json
// Applies an owner-APPROVED sofa list (converted to JSON) through the normal authorized use case:
// new models, updated codes/dimensions, new dated prices; sofas not in the list are archived.
loadEnv();
const { flags, positional } = parseArgs();
const { getConfig } = await import("@/server/config");
const { openDatabase } = await import("@/server/db/client");
const { configureLogger } = await import("@/server/logger");
const { syncSofaCatalog } = await import("@/server/usecases/catalog");
const { users } = await import("@/server/db/schema");
const { eq } = await import("drizzle-orm");

const file = positional[0];
if (typeof flags.as !== "string" || !file) {
  fail("Usage: npm run catalog:sync -- --as owner@example.com <sofa-list.json>");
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
  const report = syncSofaCatalog(ctx, JSON.parse(fs.readFileSync(path.resolve(file), "utf8")));
  db.$client.close();
  console.log(`✔ created: ${report.created.join(", ") || "-"}`);
  console.log(`✔ archived: ${report.archived.join(", ") || "-"}`);
  console.log(`✔ ${report.prices} new price rows; updated:`);
  for (const u of report.updated) console.log(`   ${u}`);
} catch (e) {
  fail((e as Error).message);
}
