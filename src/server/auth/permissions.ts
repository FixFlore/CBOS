import { eq } from "drizzle-orm";
import type { Context, Principal } from "../context";
import { rolePermissions, roles, userShowrooms, type Scope } from "../db/schema";
import { ForbiddenError, NotFoundError, UnauthenticatedError } from "../errors";

// Authorization (ADR-012, ADR-031). Deny by default.
// - The permission CATALOGUE is code: a permission exists only where a use case checks it.
// - Which ROLE has which permission (and with which scope) is data: roles / role_permissions.
//   A role with `all_permissions` (Owner) has every permission everywhere.
// - Scope: "all" (everything), "showroom" (rows of the user's showrooms), "own" (rows the user
//   created / is the salesperson of). Unscoped permissions only use "all".
// Feature code never names roles.

type Def = { group: string; scoped: boolean };

export const PERMISSIONS = {
  "products.view": { group: "products", scoped: false },
  "products.edit": { group: "products", scoped: false },
  "products.prices.view": { group: "products", scoped: false },
  "products.prices.edit": { group: "products", scoped: false },
  "media.view": { group: "media", scoped: false },
  "media.hidden.view": { group: "media", scoped: false }, // photos marked "do not use"
  "media.ingest": { group: "media", scoped: false },
  "media.review": { group: "media", scoped: false },
  "media.link": { group: "media", scoped: false },
  "media.originals": { group: "media", scoped: false },
  "media.location": { group: "media", scoped: false }, // GPS in photo metadata
  "media.archive": { group: "media", scoped: false },
  "customers.view": { group: "customers", scoped: true },
  "customers.create": { group: "customers", scoped: true },
  "customers.edit": { group: "customers", scoped: true },
  "offers.view": { group: "offers", scoped: true },
  "offers.create": { group: "offers", scoped: true },
  "offers.edit": { group: "offers", scoped: true },
  "offers.discard": { group: "offers", scoped: true },
  "offers.approve": { group: "offers", scoped: true }, // owner decision (ADR-023)
  "offers.send": { group: "offers", scoped: true },
  "offers.decide": { group: "offers", scoped: true }, // client accepted / rejected
  "users.view": { group: "users", scoped: true },
  "users.create": { group: "users", scoped: true },
  "users.edit": { group: "users", scoped: true },
  "users.disable": { group: "users", scoped: true },
  "roles.view": { group: "users", scoped: false },
  "roles.manage": { group: "users", scoped: false },
  "showroom.view": { group: "showrooms", scoped: true },
  "showroom.manage": { group: "showrooms", scoped: false },
  "audit.view": { group: "audit", scoped: true },
  // ADR-035: the company's brand, legal details and banks (Settings → Company).
  "company.manage": { group: "company", scoped: false },
  // ADR-032: payments and invoice records on accepted offers (scope = the offer's showroom).
  "finance.view": { group: "finance", scoped: true },
  "finance.payments.record": { group: "finance", scoped: true },
  "finance.payments.reverse": { group: "finance", scoped: true },
  "finance.invoices.record": { group: "finance", scoped: true },
  "finance.reports.view": { group: "finance", scoped: true },
} as const satisfies Record<string, Def>;
// Reserved for later ADRs (not in the catalogue until a feature checks them): dashboard.view,
// sales.view, orders.*, system.settings.*, system.logs.view.

export type Permission = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as Permission[];

export type Grants = {
  role: string;
  all: boolean; // super role
  perms: Map<string, Scope>;
  showroomIds: number[];
};

const cache = new WeakMap<Context, Grants>();

/** The signed-in user's grants, read once per request (changes apply on the next request). */
export function grantsOf(ctx: Context): Grants | null {
  const p = ctx.principal;
  if (!p) return null;
  const hit = cache.get(ctx);
  if (hit) return hit;
  const role = ctx.db.select().from(roles).where(eq(roles.key, p.role)).get();
  const g: Grants = {
    role: p.role,
    all: !!role?.allPermissions,
    perms: new Map(
      ctx.db
        .select()
        .from(rolePermissions)
        .where(eq(rolePermissions.roleKey, p.role))
        .all()
        .filter((r) => r.permission in PERMISSIONS)
        .map((r) => [r.permission, r.scope]),
    ),
    showroomIds: ctx.db
      .select({ id: userShowrooms.showroomId })
      .from(userShowrooms)
      .where(eq(userShowrooms.userId, p.userId))
      .all()
      .map((r) => r.id),
  };
  cache.set(ctx, g);
  return g;
}

/** UI convenience (menus, buttons). Never a substitute for authorize() in the use case. */
export function can(ctx: Context, permission: Permission): boolean {
  const g = grantsOf(ctx);
  return !!g && (g.all || g.perms.has(permission));
}

/**
 * The authorization gate used at the start of every use case (ADR-012). Returns the
 * authenticated principal so callers cannot forget to check it.
 */
export function authorize(ctx: Context, permission: Permission): Principal {
  if (!ctx.principal) throw new UnauthenticatedError();
  if (!can(ctx, permission)) throw new ForbiddenError();
  return ctx.principal;
}

export type ScopeFilter =
  | { kind: "all" }
  | { kind: "showroom"; showroomIds: number[] }
  | { kind: "own"; userId: number; showroomIds: number[] };

/** Which rows a permission covers for this user; use it in every query of that permission. */
export function scopeOf(ctx: Context, permission: Permission): ScopeFilter {
  const p = authorize(ctx, permission);
  const g = grantsOf(ctx)!;
  const scope: Scope = g.all ? "all" : (g.perms.get(permission) ?? "all");
  if (scope === "all" || !PERMISSIONS[permission].scoped) return { kind: "all" };
  if (scope === "showroom") return { kind: "showroom", showroomIds: g.showroomIds };
  return { kind: "own", userId: p.userId, showroomIds: g.showroomIds };
}

/** True when a row (its showroom and the user who owns it) is inside the permission's scope. */
export function inScope(
  ctx: Context,
  permission: Permission,
  row: { showroomId: number | null; ownerId: number | null },
): boolean {
  const s = scopeOf(ctx, permission);
  if (s.kind === "all") return true;
  if (s.kind === "own") return row.ownerId === s.userId;
  return row.showroomId !== null && s.showroomIds.includes(row.showroomId);
}

/** Throws "not found" for rows outside scope, so other showrooms' data is not even revealed. */
export function assertInScope(
  ctx: Context,
  permission: Permission,
  row: { showroomId: number | null; ownerId: number | null },
): void {
  if (!inScope(ctx, permission, row)) throw new NotFoundError();
}
