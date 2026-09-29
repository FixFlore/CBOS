import "server-only";
import { getConfig } from "../config";
import { openDatabase, type Db } from "./client";

// Process-wide connection for the running app. Cached on globalThis so dev hot reloads do not
// open a new connection per edit. Migrations are applied only by `npm run db:migrate`.
const globalForDb = globalThis as unknown as { __bertoosDb?: Db };

export function getDb(): Db {
  globalForDb.__bertoosDb ??= openDatabase(getConfig().databasePath);
  return globalForDb.__bertoosDb;
}

export type { Db } from "./client";
export { nowIso } from "./client";
