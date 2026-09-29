import crypto from "node:crypto";

export const SESSION_COOKIE = "__Host-bertoos_session";

/** 32 random bytes, URL-safe. The raw token only ever lives in the cookie. */
export function newSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * Per-session CSRF token for state-changing route handlers (architecture.md § HTTP security
 * baseline). Derived with HMAC from the session's token hash — nothing extra is stored.
 */
export function csrfTokenFor(sessionTokenHash: string, appSecret: string): string {
  return crypto
    .createHmac("sha256", appSecret)
    .update(`csrf:${sessionTokenHash}`)
    .digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}
