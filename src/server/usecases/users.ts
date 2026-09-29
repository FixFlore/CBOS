import { z } from "zod";
import { nowIso } from "../db/client";
import { ROLES } from "../db/schema";
import { assertPasswordPolicy, hashPassword } from "../auth/password";
import { authorize } from "../auth/permissions";
import type { Context, Deps } from "../context";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import {
  countActiveOwnersExcept,
  countOwners,
  deleteSessionsForUser,
  findUserByEmail,
  findUserById,
  insertUser,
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
  if (findUserByEmail(ctx.db, input.email)) throw new ConflictError("Email already in use");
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
      throw new ValidationError("At least one active owner is required");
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
