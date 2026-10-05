import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fail, loadEnv, parseArgs } from "./_cli";

// npm run catalog:import-doors -- --as owner@example.com scripts/seed/doors-2026-10-01.json
// Imports doors, handles and hinges from the owner's door sheet (converted to JSON) through the
// authorized use case. Doors / options that already exist are skipped, never overwritten.
loadEnv();
const { flags, positional } = parseArgs();
const { getConfig } = await import("@/server/config");
const { openDatabase } = await import("@/server/db/client");
const { configureLogger } = await import("@/server/logger");
const { importDoors } = await import("@/server/usecases/doors");
const { users } = await import("@/server/db/schema");
const { eq } = await import("drizzle-orm");

const file = positional[0];
if (typeof flags.as !== "string" || !file) {
  fail("Usage: npm run catalog:import-doors -- --as owner@example.com <doors.json>");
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
  const report = importDoors(ctx, JSON.parse(fs.readFileSync(path.resolve(file), "utf8")));
  db.$client.close();
  console.log(
    `✔ created ${report.created.length} doors, ${report.options} options, ${report.prices} prices`,
  );
  if (report.skipped.length)
    console.log(`  skipped (already present): ${report.skipped.join(", ")}`);
} catch (e) {
  fail((e as Error).message);
}
