-- Payments and invoice records (ADR-032; database.md § Finance).
-- IMPORTANT: triggers are listed in src/server/db/invariants.ts — table rebuilds drop triggers.

-- Payments are evidence: append-only; corrections are reversal rows.
CREATE TRIGGER `payments_no_update` BEFORE UPDATE ON `payments`
BEGIN SELECT RAISE(ABORT, 'payments are append-only; record a reversal instead'); END;
--> statement-breakpoint
CREATE TRIGGER `payments_no_delete` BEFORE DELETE ON `payments`
BEGIN SELECT RAISE(ABORT, 'payments are append-only; record a reversal instead'); END;
--> statement-breakpoint
-- Money is received only on accepted offers; a reversal exactly cancels a payment of that offer.
CREATE TRIGGER `payments_valid` BEFORE INSERT ON `payments`
WHEN (SELECT status FROM offer_revisions WHERE offer_id = NEW.offer_id
      ORDER BY revision_no DESC LIMIT 1) IS NOT 'accepted'
  OR (NEW.reverses_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM payments p WHERE p.id = NEW.reverses_id AND p.offer_id = NEW.offer_id
        AND p.reverses_id IS NULL AND p.amount_minor = -NEW.amount_minor
        AND p.currency = NEW.currency))
BEGIN SELECT RAISE(ABORT, 'payments only on accepted offers; reversals cancel one payment'); END;
--> statement-breakpoint

-- Invoice records: never deleted; the only change is voiding, once.
CREATE TRIGGER `invoices_no_delete` BEFORE DELETE ON `invoices`
BEGIN SELECT RAISE(ABORT, 'invoices are never deleted; void instead'); END;
--> statement-breakpoint
CREATE TRIGGER `invoices_void_only` BEFORE UPDATE ON `invoices`
WHEN OLD.voided_at IS NOT NULL OR NEW.voided_at IS NULL
  OR NEW.offer_id IS NOT OLD.offer_id OR NEW.number IS NOT OLD.number
  OR NEW.issued_on IS NOT OLD.issued_on OR NEW.amount_minor IS NOT OLD.amount_minor
  OR NEW.currency IS NOT OLD.currency OR NEW.note IS NOT OLD.note
  OR NEW.recorded_by IS NOT OLD.recorded_by OR NEW.created_at IS NOT OLD.created_at
BEGIN SELECT RAISE(ABORT, 'invoice records only change by voiding them once'); END;
--> statement-breakpoint
CREATE TRIGGER `invoices_accepted_only` BEFORE INSERT ON `invoices`
WHEN (SELECT status FROM offer_revisions WHERE offer_id = NEW.offer_id
      ORDER BY revision_no DESC LIMIT 1) IS NOT 'accepted'
BEGIN SELECT RAISE(ABORT, 'invoices only on accepted offers'); END;
--> statement-breakpoint

-- Finance role (owner, 2026-10-05): every showroom, read-only on sales data.
INSERT OR IGNORE INTO `roles` (`key`, `name_sq`, `name_en`, `all_permissions`, `scoped`, `locked`, `position`, `created_at`) VALUES
  ('finance', 'Financa', 'Finance', 0, 0, 0, 4, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
--> statement-breakpoint
UPDATE `roles` SET `position` = 5 WHERE `key` = 'system_admin';
--> statement-breakpoint
INSERT OR IGNORE INTO `role_permissions` (`role_key`, `permission`, `scope`) VALUES
  ('finance', 'products.view', 'all'),
  ('finance', 'products.prices.view', 'all'),
  ('finance', 'customers.view', 'all'),
  ('finance', 'offers.view', 'all'),
  ('finance', 'finance.view', 'all'),
  ('finance', 'finance.payments.record', 'all'),
  ('finance', 'finance.payments.reverse', 'all'),
  ('finance', 'finance.invoices.record', 'all'),
  ('finance', 'finance.reports.view', 'all'),
  ('showroom_manager', 'finance.view', 'showroom'),
  ('showroom_manager', 'finance.payments.record', 'showroom'),
  ('showroom_manager', 'finance.payments.reverse', 'showroom'),
  ('showroom_manager', 'finance.reports.view', 'showroom'),
  ('sales', 'finance.view', 'showroom'),
  ('sales', 'finance.payments.record', 'showroom');
