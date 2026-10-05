import type Database from "better-sqlite3";

// Every trigger created by drizzle/*_invariants.sql. SQLite table rebuilds silently drop
// triggers, so migrations are verified against this list (docs/database.md § Migrations).
export const EXPECTED_TRIGGERS = [
  "users_no_delete",
  "audit_log_no_update",
  "audit_log_no_delete",
  "media_assets_no_delete",
  "media_assets_immutable_facts",
  "media_assets_storage_promotion_only",
  "media_sources_no_delete",
  "media_sources_provenance_immutable",
  "media_rejections_no_update",
  "media_rejections_no_delete",
  "media_review_events_no_update",
  "media_review_events_no_delete",
  "media_dup_no_delete",
  "media_dup_pair_immutable",
  "products_no_delete",
  "sellables_no_delete",
  "price_lists_currency_immutable",
  "price_list_items_no_update",
  "price_list_items_delete_future_only",
  "clients_no_delete",
  "offers_no_delete",
  "offer_revisions_no_delete",
  "offers_identity_immutable",
  "offer_revisions_frozen",
  "offer_lines_insert_draft_only",
  "offer_lines_update_draft_only",
  "offer_lines_delete_draft_only",
  "offer_events_no_update",
  "offer_events_no_delete",
  "option_values_no_delete",
  "option_prices_no_update",
  "option_prices_delete_future_only",
  "showrooms_no_delete",
  "roles_no_delete",
  "offer_approvals_no_update",
  "offer_approvals_no_delete",
  "payments_no_update",
  "payments_no_delete",
  "payments_valid",
  "invoices_no_delete",
  "invoices_void_only",
  "invoices_accepted_only",
] as const;

export type InvariantReport = {
  missingTriggers: string[];
  foreignKeyViolations: number;
  integrity: string;
};

export function checkInvariants(sqlite: Database.Database): InvariantReport {
  const present = new Set(
    (
      sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger'").all() as {
        name: string;
      }[]
    ).map((r) => r.name),
  );
  const missingTriggers = EXPECTED_TRIGGERS.filter((t) => !present.has(t));
  const foreignKeyViolations = sqlite.prepare("PRAGMA foreign_key_check").all().length;
  const integrity = (sqlite.prepare("PRAGMA quick_check").get() as { quick_check: string })
    .quick_check;
  return { missingTriggers, foreignKeyViolations, integrity };
}

export function assertInvariants(sqlite: Database.Database): void {
  const r = checkInvariants(sqlite);
  const problems: string[] = [];
  if (r.missingTriggers.length) problems.push(`missing triggers: ${r.missingTriggers.join(", ")}`);
  if (r.foreignKeyViolations) problems.push(`${r.foreignKeyViolations} foreign key violations`);
  if (r.integrity !== "ok") problems.push(`integrity: ${r.integrity}`);
  if (problems.length) throw new Error(`Database invariants violated — ${problems.join("; ")}`);
}
