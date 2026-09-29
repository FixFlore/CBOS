import { fail, loadEnv, parseArgs, readNewPassword } from "./_cli";

// npm run user:reset-password -- --email owner@example.com
// Local owner recovery (ADR-008): machine access is the authorization; the action is audited and
// all of that owner's sessions are revoked. Sales passwords are reset by an owner in the app.
loadEnv();
const { flags } = parseArgs();
const { getConfig } = await import("@/server/config");
const { openDatabase } = await import("@/server/db/client");
const { recoverOwnerPasswordLocal } = await import("@/server/usecases/users");

if (typeof flags.email !== "string")
  fail("Usage: npm run user:reset-password -- --email owner@example.com");
try {
  const config = getConfig();
  const db = openDatabase(config.databasePath);
  const password = await readNewPassword(flags);
  const u = await recoverOwnerPasswordLocal({ db, config }, { email: flags.email, password });
  db.$client.close();
  console.log(`✔ Password reset for owner ${u.email}; all sessions revoked.`);
} catch (e) {
  fail((e as Error).message);
}
