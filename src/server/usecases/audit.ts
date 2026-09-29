import type { Db } from "../db/client";
import { nowIso } from "../db/client";
import { authorize } from "../auth/permissions";
import type { Context } from "../context";
import { insertAudit, listRecentAudit } from "../repositories/audit";

// Audit infrastructure. Every command records who did what, in the same transaction as the change.
// Personal-data fields are recorded as "changed" — never with values (bertoos-security rule 15).
const PERSONAL_FIELDS = new Set([
  "email",
  "phone",
  "name",
  "firstName",
  "lastName",
  "address",
  "password",
  "passwordHash",
]);

export type AuditChanges = Record<string, unknown>;

export function maskPersonal(changes: AuditChanges): AuditChanges {
  const out: AuditChanges = {};
  for (const [k, v] of Object.entries(changes)) out[k] = PERSONAL_FIELDS.has(k) ? "[changed]" : v;
  return out;
}

export function recordAudit(
  tx: Pick<Db, "select" | "insert">,
  entry: {
    userId: number | null;
    action: string;
    entity: string;
    entityId?: string | number | null;
    changes?: AuditChanges;
  },
): void {
  insertAudit(tx, {
    userId: entry.userId,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId == null ? null : String(entry.entityId),
    changesJson: entry.changes ? JSON.stringify(maskPersonal(entry.changes)) : null,
    now: nowIso(),
  });
}

/** Owner-only read of the most recent audit entries. */
export function listAudit(ctx: Context, input: { limit?: number } = {}) {
  authorize(ctx, "audit.read");
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 500);
  return listRecentAudit(ctx.db, limit).map((r) => ({
    id: r.id,
    userId: r.userId,
    action: r.action,
    entity: r.entity,
    entityId: r.entityId,
    changes: r.changesJson ? (JSON.parse(r.changesJson) as AuditChanges) : null,
    createdAt: r.createdAt,
  }));
}
