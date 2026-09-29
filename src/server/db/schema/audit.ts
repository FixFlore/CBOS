import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./auth";

// Append-only audit trail (UPDATE/DELETE rejected by triggers, see drizzle/*_invariants.sql).
// Personal-data fields are recorded as "changed", never with values.
export const auditLog = sqliteTable(
  "audit_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // NULL only for system events that no user triggered (e.g. pre-migration backup).
    userId: integer("user_id").references(() => users.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    changesJson: text("changes_json"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("audit_log_entity_idx").on(t.entity, t.entityId),
    index("audit_log_created_idx").on(t.createdAt),
  ],
);
