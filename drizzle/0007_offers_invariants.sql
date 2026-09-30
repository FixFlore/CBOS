-- Clients & offers invariants (docs/database.md § Invariants #1, #2, #5; ADR-013, ADR-029).
-- IMPORTANT: listed in src/server/db/invariants.ts — table rebuilds drop triggers.

-- Clients, offers and revisions are never deleted (documents reference them).
CREATE TRIGGER `clients_no_delete` BEFORE DELETE ON `clients`
BEGIN SELECT RAISE(ABORT, 'clients are never deleted; anonymize instead'); END;
--> statement-breakpoint
CREATE TRIGGER `offers_no_delete` BEFORE DELETE ON `offers`
BEGIN SELECT RAISE(ABORT, 'offers are never deleted'); END;
--> statement-breakpoint
CREATE TRIGGER `offer_revisions_no_delete` BEFORE DELETE ON `offer_revisions`
BEGIN SELECT RAISE(ABORT, 'offer revisions are never deleted; discard instead'); END;
--> statement-breakpoint

-- An offer's client, salesperson, kind and currency never change; the number is write-once.
CREATE TRIGGER `offers_identity_immutable` BEFORE UPDATE ON `offers`
WHEN NEW.client_id IS NOT OLD.client_id OR NEW.salesperson_id IS NOT OLD.salesperson_id
  OR NEW.kind IS NOT OLD.kind OR NEW.currency IS NOT OLD.currency
  OR (OLD.number IS NOT NULL AND NEW.number IS NOT OLD.number)
BEGIN SELECT RAISE(ABORT, 'offer identity is immutable'); END;
--> statement-breakpoint

-- Only draft revisions change; a discarded revision is final.
CREATE TRIGGER `offer_revisions_draft_only` BEFORE UPDATE ON `offer_revisions`
WHEN OLD.status <> 'draft'
BEGIN SELECT RAISE(ABORT, 'only draft revisions can change'); END;
--> statement-breakpoint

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

-- The offer history is evidence: append-only.
CREATE TRIGGER `offer_events_no_update` BEFORE UPDATE ON `offer_events`
BEGIN SELECT RAISE(ABORT, 'offer_events are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `offer_events_no_delete` BEFORE DELETE ON `offer_events`
BEGIN SELECT RAISE(ABORT, 'offer_events are append-only'); END;
