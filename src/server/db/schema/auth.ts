import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import { roles } from "./access";

// Foundation tables only (Phase 1). No product/pricing/inventory tables — see docs/roadmap.md.

// Roles are data (ADR-031): `users.role` references `roles.key`. Feature code never names roles.
export type Role = string;
export const USER_STATUSES = ["active", "suspended", "disabled"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const users = sqliteTable(
  "users",
  {
    // Internal IDs are never reused (ADR-021 conventions apply to all tables).
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    // Stored lower-cased; login is case-insensitive.
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    role: text("role")
      .notNull()
      .references(() => roles.key, { onDelete: "restrict" }),
    // Only `active` users can sign in; users are never deleted (history stays linked).
    status: text("status", { enum: USER_STATUSES }).notNull().default("active"),
    phone: text("phone"),
    lastLoginAt: text("last_login_at"),
    createdBy: integer("created_by").references((): AnySQLiteColumn => users.id, {
      onDelete: "restrict",
    }),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    check("users_status_check", sql`${t.status} IN ('active','suspended','disabled')`),
    check("users_email_lower_check", sql`${t.email} = lower(${t.email})`),
  ],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // SHA-256 of the random session token; the token itself is never stored.
    tokenHash: text("token_hash").notNull().unique(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: text("created_at").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
    expiresAt: text("expires_at").notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const loginAttempts = sqliteTable(
  "login_attempts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    email: text("email").notNull(),
    ip: text("ip").notNull(),
    succeeded: integer("succeeded", { mode: "boolean" }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("login_attempts_email_idx").on(t.email, t.createdAt),
    index("login_attempts_ip_idx").on(t.ip, t.createdAt),
  ],
);
