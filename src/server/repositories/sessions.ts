import { and, count, eq, gt } from "drizzle-orm";
import type { Db } from "../db/client";
import { loginAttempts, sessions, users } from "../db/schema";

type Tx = Pick<Db, "select" | "insert" | "update" | "delete">;

export function insertSession(
  db: Tx,
  v: { tokenHash: string; userId: number; now: string; expiresAt: string },
) {
  return db
    .insert(sessions)
    .values({
      tokenHash: v.tokenHash,
      userId: v.userId,
      createdAt: v.now,
      lastSeenAt: v.now,
      expiresAt: v.expiresAt,
    })
    .returning()
    .get();
}

export function findSessionWithUser(db: Tx, tokenHash: string) {
  return db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, tokenHash))
    .get();
}

export function touchSession(db: Tx, id: number, now: string) {
  db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, id)).run();
}

export function deleteSessionByHash(db: Tx, tokenHash: string): number {
  return db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run().changes;
}

export function deleteSessionById(db: Tx, id: number) {
  db.delete(sessions).where(eq(sessions.id, id)).run();
}

export function insertLoginAttempt(
  db: Tx,
  v: { email: string; ip: string; succeeded: boolean; now: string },
) {
  db.insert(loginAttempts)
    .values({ email: v.email, ip: v.ip, succeeded: v.succeeded, createdAt: v.now })
    .run();
}

export function countRecentFailures(
  db: Tx,
  by: { email?: string; ip?: string },
  since: string,
): number {
  const conds = [eq(loginAttempts.succeeded, false), gt(loginAttempts.createdAt, since)];
  if (by.email) conds.push(eq(loginAttempts.email, by.email));
  if (by.ip) conds.push(eq(loginAttempts.ip, by.ip));
  return (
    db
      .select({ n: count() })
      .from(loginAttempts)
      .where(and(...conds))
      .get()?.n ?? 0
  );
}
