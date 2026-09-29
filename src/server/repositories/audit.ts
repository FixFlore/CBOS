import { desc } from "drizzle-orm";
import type { Db } from "../db/client";
import { auditLog } from "../db/schema";

type Tx = Pick<Db, "select" | "insert">;

export function insertAudit(
  db: Tx,
  v: {
    userId: number | null;
    action: string;
    entity: string;
    entityId: string | null;
    changesJson: string | null;
    now: string;
  },
) {
  db.insert(auditLog)
    .values({
      userId: v.userId,
      action: v.action,
      entity: v.entity,
      entityId: v.entityId,
      changesJson: v.changesJson,
      createdAt: v.now,
    })
    .run();
}

export function listRecentAudit(db: Tx, limit: number) {
  return db.select().from(auditLog).orderBy(desc(auditLog.id)).limit(limit).all();
}
