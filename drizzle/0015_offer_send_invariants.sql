-- Offer send/approve/accept invariants (ADR-013, ADR-023; database.md § Invariants #1, #2, #6).
-- IMPORTANT: listed in src/server/db/invariants.ts — 0014 rebuilt offer_revisions, which dropped
-- its triggers; they are restored (and the draft-only rule replaced) here.

CREATE TRIGGER `offer_revisions_no_delete` BEFORE DELETE ON `offer_revisions`
BEGIN SELECT RAISE(ABORT, 'offer revisions are never deleted; discard instead'); END;
--> statement-breakpoint

-- A sent revision is a frozen document: only its status may move sent → accepted | rejected |
-- superseded (with who/when decided). Accepted, rejected, superseded and discarded are final.
CREATE TRIGGER `offer_revisions_frozen` BEFORE UPDATE ON `offer_revisions`
WHEN OLD.status <> 'draft' AND (
  NOT (OLD.status = 'sent' AND NEW.status IN ('sent', 'accepted', 'rejected', 'superseded'))
  OR NEW.offer_id IS NOT OLD.offer_id OR NEW.revision_no IS NOT OLD.revision_no
  OR NEW.locale IS NOT OLD.locale OR NEW.designer IS NOT OLD.designer
  OR NEW.delivery_text IS NOT OLD.delivery_text OR NEW.notes IS NOT OLD.notes
  OR NEW.extra_discount_minor IS NOT OLD.extra_discount_minor
  OR NEW.vat_rate_bp IS NOT OLD.vat_rate_bp OR NEW.advance_bp IS NOT OLD.advance_bp
  OR NEW.valid_days IS NOT OLD.valid_days OR NEW.content_hash IS NOT OLD.content_hash
  OR NEW.valid_until IS NOT OLD.valid_until OR NEW.sent_at IS NOT OLD.sent_at
  OR NEW.sent_by IS NOT OLD.sent_by OR NEW.document_json IS NOT OLD.document_json
  OR NEW.created_by IS NOT OLD.created_by OR NEW.created_at IS NOT OLD.created_at
)
BEGIN SELECT RAISE(ABORT, 'sent offer revisions are frozen'); END;
--> statement-breakpoint

-- Recreated after the rebuild (identical to 0007).
-- Lines change only while their revision is a draft.
CREATE TRIGGER `offer_lines_insert_draft_only` BEFORE INSERT ON `offer_lines`
WHEN (SELECT status FROM offer_revisions WHERE id = NEW.revision_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'lines change only in draft revisions'); END;
--> statement-breakpoint
CREATE TRIGGER `offer_lines_update_draft_only` BEFORE UPDATE ON `offer_lines`
WHEN (SELECT status FROM offer_revisions WHERE id = OLD.revision_id) <> 'draft'
  OR NEW.revision_id IS NOT OLD.revision_id
BEGIN SELECT RAISE(ABORT, 'lines change only in draft revisions'); END;
--> statement-breakpoint
CREATE TRIGGER `offer_lines_delete_draft_only` BEFORE DELETE ON `offer_lines`
WHEN (SELECT status FROM offer_revisions WHERE id = OLD.revision_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'lines change only in draft revisions'); END;
--> statement-breakpoint

-- Approvals are evidence: append-only.
CREATE TRIGGER `offer_approvals_no_update` BEFORE UPDATE ON `offer_approvals`
BEGIN SELECT RAISE(ABORT, 'offer_approvals are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `offer_approvals_no_delete` BEFORE DELETE ON `offer_approvals`
BEGIN SELECT RAISE(ABORT, 'offer_approvals are append-only'); END;
--> statement-breakpoint

-- New permissions (ADR-031 roles stay editable): send the offer, record the client's answer.
INSERT OR IGNORE INTO `role_permissions` (`role_key`, `permission`, `scope`) VALUES
  ('showroom_manager', 'offers.send', 'showroom'),
  ('showroom_manager', 'offers.decide', 'showroom'),
  ('sales', 'offers.send', 'own'),
  ('sales', 'offers.decide', 'own');
