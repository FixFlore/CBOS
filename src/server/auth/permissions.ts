import type { Role } from "../db/schema";
import { ForbiddenError, UnauthenticatedError } from "../errors";
import type { Context } from "../context";

// Deny-by-default permission matrix (docs/permissions.md). Only permissions of features that
// exist in the code are listed; each new feature adds its rows from permissions.md — never
// invented here.
export const PERMISSIONS = {
  // Catalog & prices (permissions.md § Catalog, Prices) — sofas first (ADR-028)
  "catalog.read": ["owner", "sales"],
  "catalog.write": ["owner"],
  "price.read.local": ["owner", "sales"],
  "price.write": ["owner"],
  // Clients & offers (permissions.md § Clients, Offers) — Phase 3 step 1 (ADR-029).
  // Sales read all offers (C5) but edit only their own drafts: checked in the use case.
  "client.read": ["owner", "sales"],
  "client.create": ["owner", "sales"],
  "client.edit": ["owner", "sales"],
  "offer.read": ["owner", "sales"],
  "offer.create": ["owner", "sales"],
  "offer.edit_draft": ["owner", "sales"],
  "offer.discard_draft": ["owner", "sales"],
  // Media library (permissions.md § Media)
  "media.read": ["owner", "sales"],
  "media.ingest": ["owner"],
  "media.review": ["owner"],
  "media.link": ["owner"],
  "media.original.download": ["owner"],
  "media.location.read": ["owner"],
  "media.archive": ["owner"],
  // Administration
  "user.manage": ["owner"],
  "audit.read": ["owner"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/**
 * The authorization gate used at the start of every use case (ADR-012). Returns the
 * authenticated principal so callers cannot forget to check it.
 */
export function authorize(ctx: Context, permission: Permission) {
  if (!ctx.principal) throw new UnauthenticatedError();
  if (!can(ctx.principal.role, permission)) throw new ForbiddenError();
  return ctx.principal;
}
