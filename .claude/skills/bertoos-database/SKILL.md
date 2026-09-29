---
name: bertoos-database
description: Use when changing the SQLite/Drizzle schema, writing migrations, triggers, repositories or queries, handling money/currency/quantity columns, price or cost history, offer snapshots, stock movements, backups/restore, or import scripts in BertoOS.
---

# BertoOS Database

Facts live in `docs/database.md` (conventions, tables, invariants, migrations, backups).
Business meaning lives in `docs/product-model.md`.

## Responsibilities
- Drizzle schema, migrations, triggers, repositories, import/backup/restore scripts.
- Enforcing invariants in the database wherever SQLite allows it.

## Rules
1. Follow `database.md § Conventions` exactly: fixed UTC timestamp format, `*_minor` + currency,
   `*_bp`, `qty_milli`, enums with `CHECK`, FKs with `RESTRICT`, `version` for optimistic locking.
2. Repositories are query-only and are imported only by use cases. They take explicit filters
   (e.g. `salespersonId`) — scoping decisions are made by the use case, not guessed here.
3. Multi-row writes run in **one transaction** (offer creation + number allocation; send/freeze;
   accept + reservations; PO receipt + movements; transfers as paired movements).
4. Parameterised queries only (Drizzle builder / `sql` tag). No string-built SQL.
5. Repositories used by sales-facing use cases never join cost, supplier or export-list tables.
6. Snapshot JSON (`options_json`, `components_json`, `client_snapshot_json`, `document_json`)
   is written through a Zod schema carrying `schema_version`; never read it back unvalidated.
7. Updates of editable aggregates use `WHERE id = ? AND version = ?` and fail loudly on conflict.

## Media (ADR-025, `docs/media-library.md`)
- Asset identity = internal ID + unique SHA-256 of the original; never file name or folder.
- Original files are written once through a single storage module that refuses overwrites and
  verifies the hash; no code path may modify, re-encode or delete an original.
- Ingestion is idempotent (existing hash → add a `media_sources` row only) and records a batch.
- Near duplicates go to `media_duplicate_candidates`; never merge or archive automatically.
- Links to products are optional rows in `media_links`; folder hints never create links.

## Invariants — implement as triggers/CHECKs and test
Listed in `database.md § Invariants`: frozen revisions with allowed status transitions only,
append-only tables, price-history delete rules, stock as sums, immutable parent currencies.

## Constraints
- SQLite only (ADR-002). No hosted databases.
- Destructive migrations need an ADR, a data-migration test, and the automatic pre-migration backup.

## Workflows

### Schema change
1. Update `docs/database.md` first (and `product-model.md` if meaning changes).
2. Edit schema → `drizzle-kit generate` → read the SQL. If SQLite rebuilds a table, re-create its
   triggers in the same migration.
3. Integration test on a fresh temp DB: migrate from zero, assert expected triggers/indexes exist,
   `PRAGMA foreign_key_check` clean, invariant tests pass.

### Import existing products
Only after the Phase 1.5 gate. `scripts/import-*.ts` load CSV prepared from current price lists
into a **staging** area reviewed by a human: every row keeps `source_ref` (document, edition, page);
matching to existing sellables is by reviewed mapping to internal IDs — **never by source code**
(codes repeat); duplicate codes are reported, kept exactly, and never renamed or merged; export rows
deviating from round(local ÷ 1.18) are flagged; prices are inserted as new dated rows; costs are
never written from sell-price files.

### Backup / restore
SQLite online backup API, encrypted output, automatic before migrations; restore is tested in the
local quality gates.

## Done checklist
- [ ] Migration committed; runs from empty DB; triggers survive
- [ ] Money/currency/qty types correct; FKs and CHECKs present
- [ ] Invariant tests pass; `docs/database.md` updated
