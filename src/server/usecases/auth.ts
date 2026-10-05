import { z } from "zod";
import { nowIso } from "../db/client";
import { getDummyHash, verifyPassword } from "../auth/password";
import { newSessionToken, sha256Hex } from "../auth/tokens";
import type { Deps, Principal } from "../context";
import { InvalidCredentialsError, RateLimitedError, ValidationError } from "../errors";
import { logger } from "../logger";
import {
  countRecentFailures,
  deleteSessionByHash,
  deleteSessionById,
  findSessionWithUser,
  insertLoginAttempt,
  insertSession,
  touchSession,
} from "../repositories/sessions";
import { findUserByEmail, setLastLogin } from "../repositories/users";
import { recordAudit } from "./audit";

// Authentication use cases (ADR-008). These run before a principal exists, so they take Deps.

const loginInput = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(256),
});

export type LoginResult = { token: string; expiresAt: string; principal: Principal };

const TOUCH_INTERVAL_MS = 60_000;

export async function login(deps: Deps, raw: unknown, meta: { ip: string }): Promise<LoginResult> {
  const parsed = loginInput.safeParse(raw);
  if (!parsed.success) throw new ValidationError("Invalid login input");
  const { email, password } = parsed.data;
  const { db, config } = deps;
  const now = new Date();
  const since = nowIso(new Date(now.getTime() - config.login.windowMinutes * 60_000));

  // Rate limiting per account and (when the client IP is known) per IP.
  const emailFailures = countRecentFailures(db, { email }, since);
  const ipFailures = meta.ip !== "unknown" ? countRecentFailures(db, { ip: meta.ip }, since) : 0;
  if (emailFailures >= config.login.maxFailures || ipFailures >= config.login.maxFailures * 4) {
    insertLoginAttempt(db, { email, ip: meta.ip, succeeded: false, now: nowIso(now) });
    logger.warn("login rate limited", { ip: meta.ip });
    throw new RateLimitedError();
  }

  const user = findUserByEmail(db, email);
  // Always run one argon2 verification so timing does not reveal whether the account exists.
  const ok = await verifyPassword(user?.passwordHash ?? (await getDummyHash()), password);
  if (!user || !ok || user.status !== "active") {
    insertLoginAttempt(db, { email, ip: meta.ip, succeeded: false, now: nowIso(now) });
    throw new InvalidCredentialsError();
  }

  const token = newSessionToken();
  const tokenHash = sha256Hex(token);
  const expiresAt = nowIso(new Date(now.getTime() + config.session.absoluteHours * 3_600_000));
  db.transaction((tx) => {
    insertLoginAttempt(tx, { email, ip: meta.ip, succeeded: true, now: nowIso(now) });
    insertSession(tx, { tokenHash, userId: user.id, now: nowIso(now), expiresAt });
    setLastLogin(tx, user.id, nowIso(now));
    recordAudit(tx, {
      userId: user.id,
      action: "auth.login",
      entity: "user",
      entityId: user.id,
      changes: { ip: meta.ip },
    });
  });
  return {
    token,
    expiresAt,
    principal: {
      userId: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
      sessionTokenHash: tokenHash,
    },
  };
}

/**
 * Resolve a session token to a principal. Enforces absolute and idle expiry and that the user is
 * still active; expired sessions are deleted. Returns null for anything invalid.
 */
export function resolveSession(
  deps: Deps,
  token: string | undefined | null,
  now = new Date(),
): Principal | null {
  if (!token || token.length > 128) return null;
  const tokenHash = sha256Hex(token);
  const row = findSessionWithUser(deps.db, tokenHash);
  if (!row) return null;
  const { session, user } = row;
  const idleLimit = now.getTime() - deps.config.session.idleMinutes * 60_000;
  const expired =
    session.expiresAt <= nowIso(now) || new Date(session.lastSeenAt).getTime() < idleLimit;
  if (expired || user.status !== "active") {
    deleteSessionById(deps.db, session.id);
    return null;
  }
  if (now.getTime() - new Date(session.lastSeenAt).getTime() > TOUCH_INTERVAL_MS) {
    touchSession(deps.db, session.id, nowIso(now));
  }
  return {
    userId: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    sessionTokenHash: tokenHash,
  };
}

export function logout(deps: Deps, token: string | undefined | null): void {
  if (!token) return;
  const tokenHash = sha256Hex(token);
  const row = findSessionWithUser(deps.db, tokenHash);
  deps.db.transaction((tx) => {
    deleteSessionByHash(tx, tokenHash);
    if (row)
      recordAudit(tx, {
        userId: row.user.id,
        action: "auth.logout",
        entity: "user",
        entityId: row.user.id,
      });
  });
}
