import { sql } from "drizzle-orm";
import {
  check,
  integer,
  primaryKey,
  sqliteTable,
  text,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import { users } from "./auth";

// Roles, permissions and showrooms (ADR-031). Roles and their grants are data; the permission
// catalogue (what a permission means) is code: src/server/auth/permissions.ts.

export const SCOPES = ["all", "showroom", "own"] as const;
export type Scope = (typeof SCOPES)[number];

export const roles = sqliteTable("roles", {
  key: text("key").primaryKey(), // e.g. "owner", "showroom_manager", "sales", "system_admin"
  nameSq: text("name_sq").notNull(),
  nameEn: text("name_en").notNull(),
  // The locked super role (Owner): every permission, everywhere — no rows needed.
  allPermissions: integer("all_permissions", { mode: "boolean" }).notNull().default(false),
  // Users of this role work in assigned showrooms.
  scoped: integer("scoped", { mode: "boolean" }).notNull().default(false),
  // Locked roles cannot be edited in the UI.
  locked: integer("locked", { mode: "boolean" }).notNull().default(false),
  position: integer("position").notNull(),
  createdAt: text("created_at").notNull(),
});

export const rolePermissions = sqliteTable(
  "role_permissions",
  {
    roleKey: text("role_key")
      .notNull()
      .references((): AnySQLiteColumn => roles.key, { onDelete: "restrict" }),
    permission: text("permission").notNull(),
    scope: text("scope", { enum: SCOPES }).notNull().default("all"),
  },
  (t) => [
    primaryKey({ columns: [t.roleKey, t.permission] }),
    check("role_permissions_scope_check", sql`${t.scope} IN ('all','showroom','own')`),
  ],
);

export const showrooms = sqliteTable("showrooms", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  address: text("address"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const userShowrooms = sqliteTable(
  "user_showrooms",
  {
    userId: integer("user_id")
      .notNull()
      .references((): AnySQLiteColumn => users.id, { onDelete: "restrict" }),
    showroomId: integer("showroom_id")
      .notNull()
      .references(() => showrooms.id, { onDelete: "restrict" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.showroomId] })],
);
