import { and, asc, count, desc, eq, ne } from "drizzle-orm";
import type { Db } from "../db/client";
import { sessions, users, type Role } from "../db/schema";

// Query-only data access (bertoos-database rule 2). Imported only by use cases.
type Tx = Pick<Db, "select" | "insert" | "update" | "delete">;

export function findUserByEmail(db: Tx, email: string) {
  return db.select().from(users).where(eq(users.email, email)).get();
}

export function findUserById(db: Tx, id: number) {
  return db.select().from(users).where(eq(users.id, id)).get();
}

export function countOwners(db: Tx): number {
  return db.select({ n: count() }).from(users).where(eq(users.role, "owner")).get()?.n ?? 0;
}

export function countActiveOwnersExcept(db: Tx, exceptId: number): number {
  return (
    db
      .select({ n: count() })
      .from(users)
      .where(and(eq(users.role, "owner"), eq(users.active, true), ne(users.id, exceptId)))
      .get()?.n ?? 0
  );
}

export function insertUser(
  db: Tx,
  values: { name: string; email: string; passwordHash: string; role: Role; now: string },
) {
  return db
    .insert(users)
    .values({
      name: values.name,
      email: values.email,
      passwordHash: values.passwordHash,
      role: values.role,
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
  values: Partial<{ role: Role; active: boolean; passwordHash: string; name: string }>,
  now: string,
) {
  return db
    .update(users)
    .set({ ...values, updatedAt: now, version: expectedVersion + 1 })
    .where(and(eq(users.id, id), eq(users.version, expectedVersion)))
    .returning()
    .get();
}

export function deleteSessionsForUser(db: Tx, userId: number): number {
  return db.delete(sessions).where(eq(sessions.userId, userId)).run().changes;
}

/** All users, active first, then by name. The table is small (showroom staff). */
export function listAllUsers(db: Tx) {
  return db.select().from(users).orderBy(desc(users.active), asc(users.name)).all();
}
