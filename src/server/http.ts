import "server-only";
import { csrfTokenFor, safeEqual } from "./auth/tokens";
import type { Context } from "./context";
import { AppError, ForbiddenError, toPublicError, UnauthenticatedError } from "./errors";
import { logger } from "./logger";

// Route-handler helpers (architecture.md § HTTP security baseline).
// - Errors become JSON with a stable code; internals are only logged.
// - GET/HEAD handlers must never change state.
// - State-changing handlers must pass assertStateChangingRequest (exact Origin + CSRF token).

export function jsonError(e: unknown, requestId?: string): Response {
  const status = e instanceof AppError ? e.status : 500;
  if (status >= 500) logger.error("route handler error", { requestId, error: e });
  return Response.json(
    { error: toPublicError(e) },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export const CSRF_HEADER = "x-csrf-token";

/**
 * Required for every state-changing route handler: the request's Origin must exactly match the
 * app's own origin, and the per-session CSRF token header must be valid.
 */
export function assertStateChangingRequest(req: Request, ctx: Context): void {
  if (!ctx.principal?.sessionTokenHash) throw new UnauthenticatedError();
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const origin = req.headers.get("origin");
  if (!origin || origin !== `${proto}://${host}`)
    throw new ForbiddenError("Cross-origin request rejected");
  const token = req.headers.get(CSRF_HEADER) ?? "";
  const expected = csrfTokenFor(ctx.principal.sessionTokenHash, ctx.config.appSecret);
  if (!safeEqual(token, expected)) throw new ForbiddenError("Missing or invalid CSRF token");
}
