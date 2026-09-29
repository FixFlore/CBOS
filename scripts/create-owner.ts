import { fail, loadEnv, parseArgs, readNewPassword } from "./_cli";

// npm run user:create-owner -- --name "Full Name" --email owner@example.com
// Creates the FIRST owner only (refused once an owner exists). Password is prompted, not passed.
loadEnv();
const { flags } = parseArgs();
const { getConfig } = await import("@/server/config");
const { openDatabase } = await import("@/server/db/client");
const { createFirstOwner } = await import("@/server/usecases/users");

if (typeof flags.name !== "string" || typeof flags.email !== "string") {
  fail('Usage: npm run user:create-owner -- --name "Full Name" --email owner@example.com');
}
try {
  const config = getConfig();
  const db = openDatabase(config.databasePath);
  const password = await readNewPassword(flags);
  const u = await createFirstOwner(
    { db, config },
    { name: flags.name, email: flags.email, password },
  );
  db.$client.close();
  console.log(`✔ Owner created: ${u.email} (id ${u.id})`);
} catch (e) {
  fail((e as Error).message);
}
