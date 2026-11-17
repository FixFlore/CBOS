import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fail, loadEnv, parseArgs } from "./_cli";

// npm run catalog:sync-handles -- --as owner@example.com scripts/seed/handles-2026-10-30.json
// Applies the owner-APPROVED door handle list (sold separately) through the authorized use case:
// new handles, new dated prices; handles not in the list are archived.
loadEnv();
const { flags, positional } = parseArgs();
const { getConfig } = await import("@/server/config");
const { openDatabase } = await import("@/server/db/client");
const { configureLogger } = await import("@/server/logger");
const { syncDoorHandles } = await import("@/server/usecases/doors");
const { users } = await import("@/server/db/schema");
const { eq } = await import("drizzle-orm");

const file = positional[0];
if (typeof flags.as !== "string" || !file) {
  fail("Usage: npm run catalog:sync-handles -- --as owner@example.com <handles.json>");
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
  const report = syncDoorHandles(ctx, JSON.parse(fs.readFileSync(path.resolve(file), "utf8")));
  db.$client.close();
  console.log(`✔ created: ${report.created.join(", ") || "-"}`);
  console.log(`✔ archived: ${report.archived.join(", ") || "-"}`);
  console.log(`✔ ${report.prices} new price rows`);
} catch (e) {
  fail((e as Error).message);
}
