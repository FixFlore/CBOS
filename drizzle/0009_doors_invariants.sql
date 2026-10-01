-- Doors & options invariants (ADR-030; docs/database.md § Invariants #3).
-- IMPORTANT: listed in src/server/db/invariants.ts — table rebuilds drop triggers.

-- 0008 rebuilt `products` (category 'door'); the rebuild dropped this trigger: restore it.
CREATE TRIGGER `products_no_delete` BEFORE DELETE ON `products`
BEGIN SELECT RAISE(ABORT, 'products are never deleted; archive instead'); END;
--> statement-breakpoint

-- Option values are referenced by offers and prices: archive, never delete.
CREATE TRIGGER `option_values_no_delete` BEFORE DELETE ON `option_values`
BEGIN SELECT RAISE(ABORT, 'option values are never deleted; archive instead'); END;
--> statement-breakpoint

-- Option price history is never overwritten: no UPDATE; DELETE only of rows not yet in effect.
CREATE TRIGGER `option_prices_no_update` BEFORE UPDATE ON `option_prices`
BEGIN SELECT RAISE(ABORT, 'option_prices are append-only; add a new row'); END;
--> statement-breakpoint
CREATE TRIGGER `option_prices_delete_future_only` BEFORE DELETE ON `option_prices`
WHEN OLD.valid_from <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
BEGIN SELECT RAISE(ABORT, 'prices already in effect are never deleted'); END;
