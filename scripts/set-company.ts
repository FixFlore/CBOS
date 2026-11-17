import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fail, loadEnv, parseArgs } from "./_cli";

// npm run company:set -- --as owner@example.com scripts/seed/ciao-berto/company.json
// Sets the company of this install (ADR-035) through the authorized use cases. `images` maps an
// image field to a file next to the JSON; everything else is passed as the settings.
loadEnv();
const { flags, positional } = parseArgs();
const { getConfig } = await import("@/server/config");
const { openDatabase } = await import("@/server/db/client");
const { configureLogger } = await import("@/server/logger");
const { setCompanyImage, updateCompanySettings } = await import("@/server/usecases/company");
const { users } = await import("@/server/db/schema");
const { eq } = await import("drizzle-orm");

const file = positional[0];
if (typeof flags.as !== "string" || !file) {
  fail("Usage: npm run company:set -- --as owner@example.com <company.json>");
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
  const { images = {}, ...settings } = JSON.parse(fs.readFileSync(path.resolve(file), "utf8")) as {
    images?: Record<string, string>;
  };
  const saved = updateCompanySettings(ctx, settings);
  for (const [field, name] of Object.entries(images)) {
    const bytes = new Uint8Array(fs.readFileSync(path.resolve(path.dirname(file), name)));
    setCompanyImage(ctx, { field, bytes });
  }
  db.$client.close();
  console.log(
    `✔ ${saved.productName} — ${saved.name}; images: ${Object.keys(images).join(", ") || "-"}`,
  );
} catch (e) {
  fail((e as Error).message);
}
