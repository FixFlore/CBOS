import { z } from "zod";
import { nowIso } from "../db/client";
import { USER_STATUSES, type Scope, type UserStatus } from "../db/schema";
import { assertPasswordPolicy, hashPassword, verifyPassword } from "../auth/password";
import { authorize, grantsOf, scopeOf, type Permission } from "../auth/permissions";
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
import { findRole, listRolePermissions, listRoles, listShowrooms } from "../repositories/access";
import { countRecentFailures, insertLoginAttempt } from "../repositories/sessions";
import {
  countActiveSuperUsersExcept,
  countSuperUsers,
  deleteSessionsForUser,
  findUserByEmail,
  findUserById,
  insertUser,
  listAllUsers,
  listUserShowrooms,
  replaceUserShowrooms,
  updateUser,
} from "../repositories/users";
import { recordAudit } from "./audit";

// User administration (ADR-008, ADR-031). Every change to role, status, showrooms or password
// revokes all of the user's sessions. Users are never deleted (trigger users_no_delete): people
// who leave are disabled. A user whose role is not the super role can only manage users of their
// own showrooms whose role grants are a subset of their own — never a super-role user.

const email = z.string().trim().toLowerCase().email().max(254);
const phone = z
  .string()
  .trim()
  .max(60)
  .transform((s) => (s === "" ? null : s))
  .nullable()
  .default(null);
const showroomIds = z.array(z.number().int().positive()).max(20).default([]);

export type UserDto = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  status: UserStatus;
  showroomIds: number[];
  lastLoginAt: string | null;
  version: number;
};

type UserRow = NonNullable<ReturnType<typeof findUserById>>;

function toDto(u: UserRow, showrooms: number[]): UserDto {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    status: u.status,
    showroomIds: showrooms,
    lastLoginAt: u.lastLoginAt,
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

const RANK: Record<Scope, number> = { own: 1, showroom: 2, all: 3 };

/**
 * Privilege-escalation guard. The actor may give `roleKey` + `showrooms` to someone (or manage a
 * user who currently has them) only if: the actor has the super role, or the role is not a super
 * role, all of its grants are within the actor's own grants, and the showrooms are the actor's.
 */
function assertCanAssign(ctx: Context, roleKey: string, showrooms: number[]) {
  const g = grantsOf(ctx)!;
  if (g.all) return;
  const role = findRole(ctx.db, roleKey);
  if (!role) throw new ValidationError("unknown role", { reason: "unknown_role" });
  const fail = () => {
    throw new ForbiddenError("Not allowed to manage this user");
  };
  if (role.allPermissions) fail();
  for (const r of listRolePermissions(ctx.db).filter((x) => x.roleKey === roleKey)) {
    const mine = g.perms.get(r.permission);
    if (!mine || RANK[mine] < RANK[r.scope]) fail();
  }
  if (showrooms.some((id) => !g.showroomIds.includes(id))) fail();
}

function showroomsOf(ctx: Context, userId: number) {
  return listUserShowrooms(ctx.db, [userId]).map((r) => r.showroomId);
}

/** Loads a user the actor may act on with `permission` (scope: all / their showrooms / self). */
function loadManaged(ctx: Context, permission: Permission, userId: number) {
  const s = scopeOf(ctx, permission);
  const u = findUserById(ctx.db, userId);
  if (!u) throw new NotFoundError();
  const rooms = showroomsOf(ctx, u.id);
  const visible =
    s.kind === "all" ||
    (s.kind === "own" ? u.id === s.userId : rooms.some((id) => s.showroomIds.includes(id)));
  if (!visible) throw new NotFoundError();
  assertCanAssign(ctx, u.role, rooms);
  return { u, rooms };
}

function validateAssignment(ctx: Context, roleKey: string, rooms: number[]) {
  const role = findRole(ctx.db, roleKey);
  if (!role) throw new ValidationError("unknown role", { reason: "unknown_role" });
  const known = new Set(listShowrooms(ctx.db).map((s) => s.id));
  if (rooms.some((id) => !known.has(id))) throw new NotFoundError();
  if (role.scoped && rooms.length === 0)
    throw new ValidationError("showroom required", { reason: "showroom_required" });
  assertCanAssign(ctx, roleKey, rooms);
}

/** Local bootstrap: creates the first owner (super role). Refused once one exists (CLI only). */
export async function createFirstOwner(deps: Deps, raw: unknown): Promise<UserDto> {
  const input = parse(
    z.object({ name: z.string().trim().min(1).max(120), email, password: z.string() }),
    raw,
  );
  assertPasswordPolicy(input.password);
  if (countSuperUsers(deps.db) > 0)
    throw new ForbiddenError("An owner already exists; use the owner account to add users");
  if (findUserByEmail(deps.db, input.email)) throw new ConflictError("Email already in use");
  const superRole = listRoles(deps.db).find((r) => r.allPermissions);
  if (!superRole) throw new NotFoundError("No owner role");
  const passwordHash = await hashPassword(input.password);
  return deps.db.transaction((tx) => {
    const u = insertUser(tx, {
      name: input.name,
      email: input.email,
      passwordHash,
      role: superRole.key,
      now: nowIso(),
    });
    recordAudit(tx, {
      userId: u.id,
      action: "user.bootstrap_owner",
      entity: "user",
      entityId: u.id,
      changes: { role: superRole.key, email: true },
    });
    return toDto(u, []);
  });
}

const newUserInput = z.object({
  name: z.string().trim().min(1).max(120),
  email,
  phone,
  password: z.string(),
  role: z.string().min(1).max(60),
  showroomIds,
});

export async function createUser(ctx: Context, raw: unknown): Promise<UserDto> {
  const actor = authorize(ctx, "users.create");
  const input = parse(newUserInput, raw);
  validateAssignment(ctx, input.role, input.showroomIds);
  assertPasswordPolicy(input.password);
  if (findUserByEmail(ctx.db, input.email)) throw new ConflictError("Email already in use");
  const passwordHash = await hashPassword(input.password);
  return ctx.db.transaction((tx) => {
    const u = insertUser(tx, {
      name: input.name,
      email: input.email,
      phone: input.phone,
      passwordHash,
      role: input.role,
      createdBy: actor.userId,
      now: nowIso(),
    });
    replaceUserShowrooms(tx, u.id, input.showroomIds);
    recordAudit(tx, {
      userId: actor.userId,
      action: "user.created",
      entity: "user",
      entityId: u.id,
      changes: { role: u.role, showrooms: input.showroomIds, email: true, name: true },
    });
    return toDto(u, input.showroomIds);
  });
}

const change = z.object({
  userId: z.number().int().positive(),
  version: z.number().int().positive(),
});

/** Name, phone, role and showrooms. Role or showroom changes end the user's sessions. */
export function updateUserProfile(ctx: Context, raw: unknown): UserDto {
  const actor = authorize(ctx, "users.edit");
  const input = parse(
    change.extend({
      name: z.string().trim().min(1).max(120),
      phone,
      role: z.string().min(1).max(60),
      showroomIds,
    }),
    raw,
  );
  const { u, rooms } = loadManaged(ctx, "users.edit", input.userId);
  validateAssignment(ctx, input.role, input.showroomIds);
  const roleChanged = input.role !== u.role;
  const roomsChanged = [...rooms].sort().join() !== [...input.showroomIds].sort().join();
  if (roleChanged && u.id === actor.userId)
    throw new ValidationError("You cannot change your own role", { reason: "self_role" });
  return ctx.db.transaction((tx) => {
    if (roleChanged && findRole(tx, u.role)?.allPermissions && u.status === "active")
      if (countActiveSuperUsersExcept(tx, u.id) === 0)
        throw new ValidationError("At least one active owner is required", {
          reason: "last_owner",
        });
    const updated = updateUser(
      tx,
      u.id,
      input.version,
      { name: input.name, phone: input.phone, role: input.role },
      nowIso(),
    );
    if (!updated) throw new ConflictError();
    replaceUserShowrooms(tx, u.id, input.showroomIds);
    const revoked = roleChanged || roomsChanged ? deleteSessionsForUser(tx, u.id) : 0;
    recordAudit(tx, {
      userId: actor.userId,
      action: roleChanged ? "user.role_changed" : "user.updated",
      entity: "user",
      entityId: u.id,
      changes: {
        name: true,
        phone: true,
        ...(roleChanged ? { role: { from: u.role, to: input.role } } : {}),
        ...(roomsChanged ? { showrooms: { from: rooms, to: input.showroomIds } } : {}),
        sessionsRevoked: revoked,
      },
    });
    return toDto(updated, input.showroomIds);
  });
}

/** Active / suspended / disabled (people who leave). Ends the user's sessions. */
export function setUserStatus(ctx: Context, raw: unknown): UserDto {
  const actor = authorize(ctx, "users.disable");
  const input = parse(change.extend({ status: z.enum(USER_STATUSES) }), raw);
  const { u, rooms } = loadManaged(ctx, "users.disable", input.userId);
  if (input.status !== "active" && u.id === actor.userId)
    throw new ValidationError("You cannot deactivate your own account", {
      reason: "self_deactivate",
    });
  return ctx.db.transaction((tx) => {
    if (
      input.status !== "active" &&
      findRole(tx, u.role)?.allPermissions &&
      countActiveSuperUsersExcept(tx, u.id) === 0
    )
      throw new ValidationError("At least one active owner is required", { reason: "last_owner" });
    const updated = updateUser(tx, u.id, input.version, { status: input.status }, nowIso());
    if (!updated) throw new ConflictError();
    const revoked = deleteSessionsForUser(tx, u.id);
    recordAudit(tx, {
      userId: actor.userId,
      action: "user.status_changed",
      entity: "user",
      entityId: u.id,
      changes: { from: u.status, to: input.status, sessionsRevoked: revoked },
    });
    return toDto(updated, rooms);
  });
}

export async function resetUserPassword(ctx: Context, raw: unknown): Promise<UserDto> {
  const actor = authorize(ctx, "users.edit");
  const input = parse(change.extend({ password: z.string() }), raw);
  const { u, rooms } = loadManaged(ctx, "users.edit", input.userId);
  assertPasswordPolicy(input.password);
  const passwordHash = await hashPassword(input.password);
  return ctx.db.transaction((tx) => {
    const updated = updateUser(tx, u.id, input.version, { passwordHash }, nowIso());
    if (!updated) throw new ConflictError();
    const revoked = deleteSessionsForUser(tx, u.id);
    recordAudit(tx, {
      userId: actor.userId,
      action: "user.password_reset",
      entity: "user",
      entityId: u.id,
      changes: { password: true, sessionsRevoked: revoked },
    });
    return toDto(updated, rooms);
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
  if (!user || !findRole(deps.db, user.role)?.allPermissions)
    throw new NotFoundError("No owner with that email");
  const passwordHash = await hashPassword(input.password);
  return deps.db.transaction((tx) => {
    const updated = updateUser(
      tx,
      user.id,
      user.version,
      { passwordHash, status: "active" },
      nowIso(),
    );
    if (!updated) throw new ConflictError();
    const revoked = deleteSessionsForUser(tx, user.id);
    recordAudit(tx, {
      userId: user.id,
      action: "user.owner_recovered_cli",
      entity: "user",
      entityId: user.id,
      changes: { password: true, sessionsRevoked: revoked },
    });
    return toDto(updated, []);
  });
}

/** Users the actor may see: all, those of their showrooms, or only themselves. */
export function listUsers(ctx: Context): UserDto[] {
  const s = scopeOf(ctx, "users.view");
  const all = listAllUsers(ctx.db);
  const rooms = listUserShowrooms(
    ctx.db,
    all.map((u) => u.id),
  );
  const roomsOf = (id: number) => rooms.filter((r) => r.userId === id).map((r) => r.showroomId);
  return all
    .filter(
      (u) =>
        s.kind === "all" ||
        (s.kind === "own"
          ? u.id === s.userId
          : roomsOf(u.id).some((id) => s.showroomIds.includes(id))),
    )
    .map((u) => toDto(u, roomsOf(u.id)));
}

/** Any signed-in user: own profile (no password hash). */
export function getOwnAccount(ctx: Context): UserDto & { roleName: { sq: string; en: string } } {
  if (!ctx.principal) throw new UnauthenticatedError();
  const u = findUserById(ctx.db, ctx.principal.userId);
  if (!u) throw new UnauthenticatedError();
  const role = findRole(ctx.db, u.role);
  return {
    ...toDto(u, showroomsOf(ctx, u.id)),
    roleName: { sq: role?.nameSq ?? u.role, en: role?.nameEn ?? u.role },
  };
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
  if (!user || user.status !== "active") throw new UnauthenticatedError();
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
