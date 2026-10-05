import { and, asc, desc, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { auditLog, rolePermissions, roles, showrooms, userShowrooms, users } from "../db/schema";

// Roles, permissions, showrooms, audit queries (ADR-031). Imported only by use cases.
type Tx = Pick<Db, "select" | "selectDistinct" | "insert" | "update" | "delete">;

export function listRoles(db: Tx) {
  return db.select().from(roles).orderBy(asc(roles.position)).all();
}

export function findRole(db: Tx, key: string) {
  return db.select().from(roles).where(eq(roles.key, key)).get();
}

export function insertRole(db: Tx, v: typeof roles.$inferInsert) {
  return db.insert(roles).values(v).returning().get();
}

export function listRolePermissions(db: Tx) {
  return db.select().from(rolePermissions).all();
}

export function replaceRolePermissions(
  db: Tx,
  roleKey: string,
  grants: { permission: string; scope: "all" | "showroom" | "own" }[],
) {
  db.delete(rolePermissions).where(eq(rolePermissions.roleKey, roleKey)).run();
  if (grants.length)
    db.insert(rolePermissions)
      .values(grants.map((g) => ({ roleKey, ...g })))
      .run();
}

export function listShowrooms(db: Tx) {
  return db.select().from(showrooms).orderBy(asc(showrooms.id)).all();
}

export function findShowroom(db: Tx, id: number) {
  return db.select().from(showrooms).where(eq(showrooms.id, id)).get();
}

export function insertShowroom(db: Tx, v: typeof showrooms.$inferInsert) {
  return db.insert(showrooms).values(v).returning().get();
}

export function updateShowroom(
  db: Tx,
  id: number,
  v: { name: string; address: string | null; active: boolean; updatedAt: string },
) {
  return db.update(showrooms).set(v).where(eq(showrooms.id, id)).returning().get();
}

/** Users assigned to any of these showrooms. */
export function userIdsInShowrooms(db: Tx, showroomIds: number[]): number[] {
  if (!showroomIds.length) return [];
  return db
    .selectDistinct({ id: userShowrooms.userId })
    .from(userShowrooms)
    .where(inArray(userShowrooms.showroomId, showroomIds))
    .all()
    .map((r) => r.id);
}

export type AuditFilter = {
  userIds: number[] | null; // null = all users
  includeSystem: boolean; // events no user triggered (migrations, backups)
  action: string | null; // prefix, e.g. "user."
  limit: number;
};

export function listAuditRows(db: Tx, f: AuditFilter) {
  const who: SQL[] = [];
  if (f.userIds === null) who.push(sql`1 = 1`);
  else {
    if (f.userIds.length) who.push(inArray(auditLog.userId, f.userIds));
    if (f.includeSystem) who.push(isNull(auditLog.userId));
  }
  const where = and(
    who.length ? or(...who) : sql`0 = 1`,
    f.action ? sql`${auditLog.action} LIKE ${`${f.action}%`}` : undefined,
  );
  return db
    .select({
      id: auditLog.id,
      userId: auditLog.userId,
      action: auditLog.action,
      entity: auditLog.entity,
      entityId: auditLog.entityId,
      changesJson: auditLog.changesJson,
      createdAt: auditLog.createdAt,
      userName: users.name,
    })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.userId))
    .where(where)
    .orderBy(desc(auditLog.id))
    .limit(f.limit)
    .all();
}
