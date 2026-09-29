import "server-only";
import crypto from "node:crypto";
import path from "node:path";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getConfig } from "../config";
import type { Context, Principal } from "../context";
import { getDb } from "../db";
import { configureLogger } from "../logger";
import { resolveSession } from "../usecases/auth";
import { SESSION_COOKIE } from "./tokens";

let loggerReady = false;

/**
 * Builds the request context once per request (React cache): session → principal.
 * This is the ONLY way web code obtains a Context; every use case then authorizes itself.
 */
export const getRequestContext = cache(async (): Promise<Context> => {
  const config = getConfig();
  if (!loggerReady) {
    configureLogger({
      level: config.logLevel,
      dir: path.join(/*turbopackIgnore: true*/ config.dataDir, "logs"),
    });
    loggerReady = true;
  }
  const db = getDb();
  const [jar, h] = await Promise.all([cookies(), headers()]);
  const principal = resolveSession({ db, config }, jar.get(SESSION_COOKIE)?.value);
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return {
    db,
    config,
    principal,
    requestId: h.get("x-request-id") ?? crypto.randomUUID(),
    // Client IP is only trusted behind the local Caddy proxy (ADR-011).
    ip: config.trustProxy && forwarded ? forwarded : "unknown",
  };
});

/** For pages: returns the principal or redirects to the login page. */
export async function requirePrincipal(
  locale: string,
): Promise<{ ctx: Context; principal: Principal }> {
  const ctx = await getRequestContext();
  if (!ctx.principal) redirect(`/${locale}/login`);
  return { ctx, principal: ctx.principal };
}
