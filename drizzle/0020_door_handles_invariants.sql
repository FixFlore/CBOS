-- Door handles as products (ADR-030 amendment 2026-10-30; docs/database.md § Invariants).
-- IMPORTANT: listed in src/server/db/invariants.ts — table rebuilds drop triggers.

-- 0019 rebuilt `products` (kind 'handle'); the rebuild dropped this trigger: restore it.
CREATE TRIGGER `products_no_delete` BEFORE DELETE ON `products`
BEGIN SELECT RAISE(ABORT, 'products are never deleted; archive instead'); END;
