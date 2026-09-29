import type { AppConfig } from "./config";
import type { Db } from "./db/client";
import type { Role } from "./db/schema";

// Request context passed to every use case: `(ctx, input) → DTO` (ADR-012).
// Built once per request by getRequestContext() (src/server/auth/request-context.ts), by CLI
// scripts for a named owner, or by tests for a chosen principal.

export type Principal = {
  userId: number;
  role: Role;
  name: string;
  email: string;
  sessionTokenHash: string | null; // null for local CLI principals
};

export type Context = {
  principal: Principal | null;
  db: Db;
  config: AppConfig;
  requestId: string;
  ip: string;
};

/** Dependencies for operations that run before authentication (login, bootstrap). */
export type Deps = Pick<Context, "db" | "config">;
