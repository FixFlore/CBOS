-- Catalog & pricing invariants (docs/database.md § Invariants #3; ADR-021, ADR-028).
-- IMPORTANT: listed in src/server/db/invariants.ts — table rebuilds drop triggers.

-- Products and sellables are never deleted (offers and prices reference them); archive instead.
CREATE TRIGGER `products_no_delete` BEFORE DELETE ON `products`
BEGIN SELECT RAISE(ABORT, 'products are never deleted; archive instead'); END;
--> statement-breakpoint
CREATE TRIGGER `sellables_no_delete` BEFORE DELETE ON `sellables`
BEGIN SELECT RAISE(ABORT, 'sellables are never deleted; archive instead'); END;
--> statement-breakpoint

-- A price list's currency never changes (ADR-010).
CREATE TRIGGER `price_lists_currency_immutable` BEFORE UPDATE ON `price_lists`
WHEN NEW.currency IS NOT OLD.currency OR NEW.key IS NOT OLD.key
BEGIN SELECT RAISE(ABORT, 'price list key and currency are immutable'); END;
--> statement-breakpoint

-- Price history is never overwritten: no UPDATE; DELETE only of rows not yet in effect.
CREATE TRIGGER `price_list_items_no_update` BEFORE UPDATE ON `price_list_items`
BEGIN SELECT RAISE(ABORT, 'price_list_items are append-only; add a new row'); END;
--> statement-breakpoint
CREATE TRIGGER `price_list_items_delete_future_only` BEFORE DELETE ON `price_list_items`
WHEN OLD.valid_from <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
BEGIN SELECT RAISE(ABORT, 'prices already in effect are never deleted'); END;
--> statement-breakpoint

-- The showroom price list: EUR, prices include VAT (owner, 2026-09-29; question B3).
INSERT INTO `price_lists` (`key`, `currency`, `tax_mode`, `created_at`)
VALUES ('retail_local', 'EUR', 'gross', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
