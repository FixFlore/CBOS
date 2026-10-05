import { and, asc, count, eq, inArray, ne, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { roles, sessions, userShowrooms, users, type Role, type UserStatus } from "../db/schema";

// Query-only data access (bertoos-database rule 2). Imported only by use cases.
type Tx = Pick<Db, "select" | "insert" | "update" | "delete">;

export function findUserByEmail(db: Tx, email: string) {
  return db.select().from(users).where(eq(users.email, email)).get();
}

export function findUserById(db: Tx, id: number) {
  return db.select().from(users).where(eq(users.id, id)).get();
}

/** Users whose role has every permission (the locked Owner role) — the business authority. */
const superUser = sql`${users.role} IN (SELECT ${roles.key} FROM ${roles} WHERE ${roles.allPermissions} = 1)`;

export function countSuperUsers(db: Tx): number {
  return db.select({ n: count() }).from(users).where(superUser).get()?.n ?? 0;
}

export function countActiveSuperUsersExcept(db: Tx, exceptId: number): number {
  return (
    db
      .select({ n: count() })
      .from(users)
      .where(and(superUser, eq(users.status, "active"), ne(users.id, exceptId)))
      .get()?.n ?? 0
  );
}

export function insertUser(
  db: Tx,
  values: {
    name: string;
    email: string;
    passwordHash: string;
    role: Role;
    phone?: string | null;
    createdBy?: number | null;
    now: string;
  },
) {
  return db
    .insert(users)
    .values({
      name: values.name,
      email: values.email,
      passwordHash: values.passwordHash,
      role: values.role,
      phone: values.phone ?? null,
      createdBy: values.createdBy ?? null,
      createdAt: values.now,
      updatedAt: values.now,
    })
    .returning()
    .get();
}

/** Optimistic-locking update; returns the updated row or undefined if the version changed. */
export function updateUser(
  db: Tx,
  id: number,
  expectedVersion: number,
  values: Partial<{
    role: Role;
    status: UserStatus;
    passwordHash: string;
    name: string;
    phone: string | null;
  }>,
  now: string,
) {
  return db
    .update(users)
    .set({ ...values, updatedAt: now, version: expectedVersion + 1 })
    .where(and(eq(users.id, id), eq(users.version, expectedVersion)))
    .returning()
    .get();
}

export function setLastLogin(db: Tx, id: number, now: string) {
  db.update(users).set({ lastLoginAt: now }).where(eq(users.id, id)).run();
}

export function deleteSessionsForUser(db: Tx, userId: number): number {
  return db.delete(sessions).where(eq(sessions.userId, userId)).run().changes;
}

/** All users, active first, then by name. The table is small (showroom staff). */
export function listAllUsers(db: Tx) {
  return db
    .select()
    .from(users)
    .orderBy(sql`${users.status} <> 'active'`, asc(users.name))
    .all();
}

export function listUserShowrooms(db: Tx, userIds: number[]) {
  if (!userIds.length) return [];
  return db.select().from(userShowrooms).where(inArray(userShowrooms.userId, userIds)).all();
}

export function replaceUserShowrooms(db: Tx, userId: number, showroomIds: number[]) {
  db.delete(userShowrooms).where(eq(userShowrooms.userId, userId)).run();
  if (showroomIds.length)
    db.insert(userShowrooms)
      .values(showroomIds.map((showroomId) => ({ userId, showroomId })))
      .run();
}
