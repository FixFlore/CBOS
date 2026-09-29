import { z } from "zod";
import { nowIso } from "../db/client";
import { ROLES } from "../db/schema";
import { assertPasswordPolicy, hashPassword, verifyPassword } from "../auth/password";
import { authorize } from "../auth/permissions";
import type { Context, Deps } from "../context";
import {
  ConflictError,
  ForbiddenError,
  InvalidCredentialsError,
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
  ValidationError,
} from "../errors";
import { countRecentFailures, insertLoginAttempt } from "../repositories/sessions";
import {
  countActiveOwnersExcept,
  countOwners,
  deleteSessionsForUser,
  findUserByEmail,
  findUserById,
  insertUser,
  listAllUsers,
  updateUser,
} from "../repositories/users";
import { recordAudit } from "./audit";

// User administration (ADR-008). Every change to role, active flag or password revokes all of
// the user's sessions. Users are never deleted (trigger users_no_delete).

const email = z.string().trim().toLowerCase().email().max(254);
const newUserInput = z.object({
  name: z.string().trim().min(1).max(120),
  email,
  password: z.string(),
  role: z.enum(ROLES),
});

export type UserDto = {
  id: number;
  name: string;
  email: string;
  role: "owner" | "sales";
  active: boolean;
  version: number;
};

function toDto(u: {
  id: number;
  name: string;
  email: string;
  role: "owner" | "sales";
  active: boolean;
  version: number;
}): UserDto {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    active: u.active,
    version: u.version,
  };
}

function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const r = schema.safeParse(raw);
  if (!r.success)
    throw new ValidationError(
      "Invalid input",
      r.error.issues.map((i) => ({ path: i.path, message: i.message })),
    );
  return r.data;
}

/** Local bootstrap: creates the first owner. Refused once any owner exists (CLI only). */
export async function createFirstOwner(deps: Deps, raw: unknown): Promise<UserDto> {
  const input = parse(newUserInput.omit({ role: true }), raw);
  assertPasswordPolicy(input.password);
  if (countOwners(deps.db) > 0)
    throw new ForbiddenError("An owner already exists; use the owner account to add users");
  if (findUserByEmail(deps.db, input.email)) throw new ConflictError("Email already in use");
  const passwordHash = await hashPassword(input.password);
  return deps.db.transaction((tx) => {
    const u = insertUser(tx, {
      name: input.name,
      email: input.email,
      passwordHash,
      role: "owner",
      now: nowIso(),
    });
    recordAudit(tx, {
      userId: u.id,
      action: "user.bootstrap_owner",
      entity: "user",
      entityId: u.id,
      changes: { role: "owner", email: true },
    });
    return toDto(u);
  });
}

export async function createUser(ctx: Context, raw: unknown): Promise<UserDto> {
  const actor = authorize(ctx, "user.manage");
  const input = parse(newUserInput, raw);
  assertPasswordPolicy(input.password);
  if (findUserByEmail(ctx.db, input.email)) {
    throw new ConflictError("Email already in use");
  }
  const passwordHash = await hashPassword(input.password);
  return ctx.db.transaction((tx) => {
    const u = insertUser(tx, {
      name: input.name,
      email: input.email,
      passwordHash,
      role: input.role,
      now: nowIso(),
    });
    recordAudit(tx, {
      userId: actor.userId,
      action: "user.created",
      entity: "user",
      entityId: u.id,
      changes: { role: u.role, email: true, name: true },
    });
    return toDto(u);
  });
}

const changeInput = z.object({
  userId: z.number().int().positive(),
  version: z.number().int().positive(),
});

function applyChange(
  ctx: Context,
  actorId: number,
  input: { userId: number; version: number },
  values: Parameters<typeof updateUser>[3],
  action: string,
  changes: Record<string, unknown>,
): UserDto {
  return ctx.db.transaction((tx) => {
    const existing = findUserById(tx, input.userId);
    if (!existing) throw new NotFoundError();
    // Never leave BertoOS without an active owner.
    const losesOwner =
      existing.role === "owner" &&
      existing.active &&
      ((values.role && values.role !== "owner") || values.active === false);
    if (losesOwner && countActiveOwnersExcept(tx, existing.id) === 0) {
      throw new ValidationError("At least one active owner is required", { reason: "last_owner" });
    }
    const updated = updateUser(tx, input.userId, input.version, values, nowIso());
    if (!updated) throw new ConflictError();
    const revoked = deleteSessionsForUser(tx, input.userId);
    recordAudit(tx, {
      userId: actorId,
      action,
      entity: "user",
      entityId: input.userId,
      changes: { ...changes, sessionsRevoked: revoked },
    });
    return toDto(updated);
  });
}

export function changeRole(ctx: Context, raw: unknown): UserDto {
  const actor = authorize(ctx, "user.manage");
  const input = parse(changeInput.extend({ role: z.enum(ROLES) }), raw);
  return applyChange(ctx, actor.userId, input, { role: input.role }, "user.role_changed", {
    role: input.role,
  });
}

export function setUserActive(ctx: Context, raw: unknown): UserDto {
  const actor = authorize(ctx, "user.manage");
  const input = parse(changeInput.extend({ active: z.boolean() }), raw);
  // Deactivating yourself would lock you out mid-session; another owner must do it.
  if (!input.active && input.userId === actor.userId) {
    throw new ValidationError("You cannot deactivate your own account", {
      reason: "self_deactivate",
    });
  }
  return applyChange(
    ctx,
    actor.userId,
    input,
    { active: input.active },
    input.active ? "user.activated" : "user.deactivated",
    {
      active: input.active,
    },
  );
}

export async function resetUserPassword(ctx: Context, raw: unknown): Promise<UserDto> {
  const actor = authorize(ctx, "user.manage");
  const input = parse(changeInput.extend({ password: z.string() }), raw);
  assertPasswordPolicy(input.password);
  const passwordHash = await hashPassword(input.password);
  return applyChange(ctx, actor.userId, input, { passwordHash }, "user.password_reset", {
    password: true,
  });
}

/**
 * Owner recovery via the local CLI on the server (ADR-008). Machine access is the authorization;
 * the event is audited and all sessions of that owner are revoked.
 */
export async function recoverOwnerPasswordLocal(deps: Deps, raw: unknown): Promise<UserDto> {
  const input = parse(z.object({ email, password: z.string() }), raw);
  assertPasswordPolicy(input.password);
  const user = findUserByEmail(deps.db, input.email);
  if (!user || user.role !== "owner") throw new NotFoundError("No owner with that email");
  const passwordHash = await hashPassword(input.password);
  return deps.db.transaction((tx) => {
    const updated = updateUser(tx, user.id, user.version, { passwordHash, active: true }, nowIso());
    if (!updated) throw new ConflictError();
    const revoked = deleteSessionsForUser(tx, user.id);
    recordAudit(tx, {
      userId: user.id,
      action: "user.owner_recovered_cli",
      entity: "user",
      entityId: user.id,
      changes: { password: true, sessionsRevoked: revoked },
    });
    return toDto(updated);
  });
}

/** Owner-only list of all users (no password hashes). */
export function listUsers(ctx: Context): UserDto[] {
  authorize(ctx, "user.manage");
  return listAllUsers(ctx.db).map(toDto);
}

/** Any signed-in user: own profile (no password hash). */
export function getOwnAccount(ctx: Context): UserDto {
  if (!ctx.principal) throw new UnauthenticatedError();
  const u = findUserById(ctx.db, ctx.principal.userId);
  if (!u) throw new UnauthenticatedError();
  return toDto(u);
}

/**
 * Any signed-in user changes their own password (ADR-008). The current password is required;
 * wrong attempts count toward the same lockout as failed logins. On success ALL of the user's
 * sessions — including the current one — are revoked, so they sign in again with the new password.
 */
export async function changeOwnPassword(ctx: Context, raw: unknown): Promise<void> {
  if (!ctx.principal) throw new UnauthenticatedError();
  const input = parse(
    z.object({ currentPassword: z.string().min(1).max(256), newPassword: z.string() }),
    raw,
  );
  const user = findUserById(ctx.db, ctx.principal.userId);
  if (!user || !user.active) throw new UnauthenticatedError();
  const since = nowIso(new Date(Date.now() - ctx.config.login.windowMinutes * 60_000));
  if (countRecentFailures(ctx.db, { email: user.email }, since) >= ctx.config.login.maxFailures) {
    throw new RateLimitedError();
  }
  if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
    insertLoginAttempt(ctx.db, { email: user.email, ip: ctx.ip, succeeded: false, now: nowIso() });
    throw new InvalidCredentialsError();
  }
  assertPasswordPolicy(input.newPassword);
  if (input.newPassword === input.currentPassword) {
    throw new ValidationError("New password must differ from the current one", {
      reason: "same_password",
    });
  }
  const passwordHash = await hashPassword(input.newPassword);
  ctx.db.transaction((tx) => {
    const updated = updateUser(tx, user.id, user.version, { passwordHash }, nowIso());
    if (!updated) throw new ConflictError();
    const revoked = deleteSessionsForUser(tx, user.id);
    recordAudit(tx, {
      userId: user.id,
      action: "user.password_changed_self",
      entity: "user",
      entityId: user.id,
      changes: { password: true, sessionsRevoked: revoked },
    });
  });
}
