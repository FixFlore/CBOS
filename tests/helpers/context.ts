import { loadConfig, type AppConfig } from "@/server/config";
import type { Context, Principal } from "@/server/context";
import type { Db } from "@/server/db/client";
import { createFirstOwner, createUser } from "@/server/usecases/users";

export function testConfig(dataDir: string, overrides: Partial<NodeJS.ProcessEnv> = {}): AppConfig {
  return loadConfig({ ...process.env, NODE_ENV: "test", DATA_DIR: dataDir, ...overrides });
}

export function ctxFor(db: Db, config: AppConfig, principal: Principal | null): Context {
  return { db, config, principal, requestId: "test", ip: "127.0.0.1" };
}

export const OWNER_PASSWORD = "owner-password-123";
export const SALES_PASSWORD = "sales-password-123";

/** Creates an owner (bootstrap) and a sales user; returns principals for both. */
export async function seedUsers(db: Db, config: AppConfig) {
  const owner = await createFirstOwner(
    { db, config },
    { name: "Owner One", email: "owner@example.test", password: OWNER_PASSWORD },
  );
  const ownerP: Principal = {
    userId: owner.id,
    role: "owner",
    name: owner.name,
    email: owner.email,
    sessionTokenHash: null,
  };
  const sales = await createUser(ctxFor(db, config, ownerP), {
    name: "Sales One",
    email: "sales@example.test",
    password: SALES_PASSWORD,
    role: "sales",
    showroomIds: [1], // Prishtina (migration 0013)
  });
  const salesP: Principal = {
    userId: sales.id,
    role: "sales",
    name: sales.name,
    email: sales.email,
    sessionTokenHash: null,
  };
  return { owner, sales, ownerP, salesP };
}
