import { z } from "zod";
import { authorize, grantsOf, PERMISSION_KEYS, PERMISSIONS, scopeOf } from "../auth/permissions";
import type { Context } from "../context";
import { nowIso } from "../db/client";
import { SCOPES, type Scope } from "../db/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import {
  findRole,
  findShowroom,
  insertRole,
  insertShowroom,
  listAuditRows,
  listRolePermissions,
  listRoles,
  listShowrooms,
  replaceRolePermissions,
  updateShowroom,
  userIdsInShowrooms,
} from "../repositories/access";
import { recordAudit, type AuditChanges } from "./audit";

// Settings → Roles & permissions, Showrooms, Audit log (ADR-031).

function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const r = schema.safeParse(raw);
  if (!r.success)
    throw new ValidationError(
      "Invalid input",
      r.error.issues.map((i) => ({ path: i.path, message: i.message })),
    );
  return r.data;
}

// ---- roles ------------------------------------------------------------------------------------

export type RoleDto = {
  key: string;
  name: { sq: string; en: string };
  allPermissions: boolean;
  scoped: boolean;
  locked: boolean;
  grants: Record<string, Scope>;
};

/** Every role with its grants, and the permission catalogue (for the matrix). */
export function listRolesWithPermissions(ctx: Context) {
  authorize(ctx, "roles.view");
  const rows = listRolePermissions(ctx.db);
  const roles: RoleDto[] = listRoles(ctx.db).map((r) => ({
    key: r.key,
    name: { sq: r.nameSq, en: r.nameEn },
    allPermissions: r.allPermissions,
    scoped: r.scoped,
    locked: r.locked,
    grants: Object.fromEntries(
      rows.filter((x) => x.roleKey === r.key).map((x) => [x.permission, x.scope]),
    ),
  }));
  return {
    roles,
    permissions: PERMISSION_KEYS.map((key) => ({ key, ...PERMISSIONS[key] })),
  };
}

/** Roles the actor may give to a user (super: all; others: roles within their own grants). */
export function listAssignableRoles(ctx: Context) {
  authorize(ctx, "users.view");
  const g = grantsOf(ctx)!;
  const RANK: Record<Scope, number> = { own: 1, showroom: 2, all: 3 };
  const rows = listRolePermissions(ctx.db);
  return listRoles(ctx.db)
    .filter(
      (r) =>
        g.all ||
        (!r.allPermissions &&
          rows
            .filter((x) => x.roleKey === r.key)
            .every((x) => {
              const mine = g.perms.get(x.permission);
              return !!mine && RANK[mine] >= RANK[x.scope];
            })),
    )
    .map((r) => ({ key: r.key, name: { sq: r.nameSq, en: r.nameEn }, scoped: r.scoped }));
}

const grantInput = z.object({
  roleKey: z.string().min(1).max(60),
  grants: z
    .array(z.object({ permission: z.string(), scope: z.enum(SCOPES) }))
    .max(PERMISSION_KEYS.length),
});

/** Owner: replaces an unlocked role's grants. Applies on users' next request. Audited. */
export function setRolePermissions(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "roles.manage");
  const input = parse(grantInput, raw);
  const role = findRole(ctx.db, input.roleKey);
  if (!role) throw new NotFoundError();
  if (role.locked || role.allPermissions)
    throw new ForbiddenError("This role is locked and cannot be edited");
  const grants = input.grants.map((g) => {
    const def = PERMISSIONS[g.permission as keyof typeof PERMISSIONS];
    if (!def) throw new ValidationError("unknown permission");
    return { permission: g.permission, scope: def.scoped ? g.scope : ("all" as const) };
  });
  return ctx.db.transaction((tx) => {
    const before = Object.fromEntries(
      listRolePermissions(tx)
        .filter((x) => x.roleKey === role.key)
        .map((x) => [x.permission, x.scope]),
    );
    replaceRolePermissions(tx, role.key, grants);
    const after = Object.fromEntries(grants.map((g) => [g.permission, g.scope]));
    const changed = Object.fromEntries(
      [...new Set([...Object.keys(before), ...Object.keys(after)])]
        .filter((k) => before[k] !== after[k])
        .map((k) => [k, { from: before[k] ?? null, to: after[k] ?? null }]),
    );
    recordAudit(tx, {
      userId: actor.userId,
      action: "role.permissions_changed",
      entity: "role",
      entityId: role.key,
      changes: changed,
    });
    return { changed: Object.keys(changed).length };
  });
}

/** Owner: a new role (e.g. Finance Staff later) — then give it permissions in the matrix. */
export function createRole(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "roles.manage");
  const input = parse(
    z.object({
      key: z
        .string()
        .trim()
        .regex(/^[a-z][a-z0-9_]{1,40}$/),
      nameSq: z.string().trim().min(1).max(60),
      nameEn: z.string().trim().min(1).max(60),
      scoped: z.boolean(),
    }),
    raw,
  );
  if (findRole(ctx.db, input.key)) throw new ConflictError("role exists");
  return ctx.db.transaction((tx) => {
    const r = insertRole(tx, {
      ...input,
      position: listRoles(tx).length + 1,
      createdAt: nowIso(),
    });
    recordAudit(tx, {
      userId: actor.userId,
      action: "role.created",
      entity: "role",
      entityId: r.key,
      changes: { scoped: r.scoped },
    });
    return r.key;
  });
}

// ---- showrooms --------------------------------------------------------------------------------

export type ShowroomDto = { id: number; name: string; address: string | null; active: boolean };

/** Showrooms the actor may see (all, or their own). */
export function listShowroomsFor(ctx: Context): ShowroomDto[] {
  const s = scopeOf(ctx, "showroom.view");
  return listShowrooms(ctx.db)
    .filter((r) => s.kind === "all" || s.showroomIds.includes(r.id))
    .map(({ id, name, address, active }) => ({ id, name, address, active }));
}

/** Showrooms the actor can put a new client / user in: their own (super: every active one). */
export function myShowrooms(ctx: Context): ShowroomDto[] {
  if (!ctx.principal) return [];
  const g = grantsOf(ctx)!;
  return listShowrooms(ctx.db)
    .filter((r) => r.active && (g.all || g.showroomIds.includes(r.id)))
    .map(({ id, name, address, active }) => ({ id, name, address, active }));
}

const showroomInput = z.object({
  name: z.string().trim().min(1).max(80),
  address: z
    .string()
    .trim()
    .max(200)
    .transform((s) => (s === "" ? null : s))
    .nullable()
    .default(null),
  active: z.boolean().default(true),
});

export function createShowroom(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "showroom.manage");
  const input = parse(showroomInput, raw);
  return ctx.db.transaction((tx) => {
    const now = nowIso();
    const s = insertShowroom(tx, { ...input, createdAt: now, updatedAt: now });
    recordAudit(tx, {
      userId: actor.userId,
      action: "showroom.created",
      entity: "showroom",
      entityId: s.id,
      changes: { name: s.name },
    });
    return s.id;
  });
}

export function updateShowroomDetails(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "showroom.manage");
  const input = parse(showroomInput.extend({ id: z.number().int().positive() }), raw);
  const before = findShowroom(ctx.db, input.id);
  if (!before) throw new NotFoundError();
  return ctx.db.transaction((tx) => {
    updateShowroom(tx, input.id, {
      name: input.name,
      address: input.address,
      active: input.active,
      updatedAt: nowIso(),
    });
    recordAudit(tx, {
      userId: actor.userId,
      action: "showroom.updated",
      entity: "showroom",
      entityId: input.id,
      changes: { name: input.name, active: input.active },
    });
  });
}

// ---- audit log --------------------------------------------------------------------------------

/** Audit entries in scope: all (incl. system events), users of my showrooms, or my own. */
export function listAuditLog(ctx: Context, raw: unknown = {}) {
  const s = scopeOf(ctx, "audit.view");
  const input = parse(
    z.object({
      action: z.string().trim().max(60).optional(),
      limit: z.number().int().min(1).max(500).default(200),
    }),
    raw,
  );
  const userIds =
    s.kind === "all"
      ? null
      : s.kind === "own"
        ? [s.userId]
        : userIdsInShowrooms(ctx.db, s.showroomIds);
  return listAuditRows(ctx.db, {
    userIds,
    includeSystem: s.kind === "all",
    action: input.action || null,
    limit: input.limit,
  }).map((r) => ({
    ...r,
    changes: r.changesJson ? (JSON.parse(r.changesJson) as AuditChanges) : null,
  }));
}

/** Names of every role and showroom, for display next to users (users.view). */
export function directory(ctx: Context) {
  authorize(ctx, "users.view");
  return {
    roles: Object.fromEntries(
      listRoles(ctx.db).map((r) => [r.key, { sq: r.nameSq, en: r.nameEn }]),
    ),
    showrooms: Object.fromEntries(listShowrooms(ctx.db).map((s) => [s.id, s.name])),
  };
}
