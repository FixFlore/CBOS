# Database

Engine: **SQLite** (`data/bertoos.db`) via **Drizzle ORM** (ADR-002; confirmed by A0 —
no Prisma). Status: **requirements, not a schema.** The final schema is designed
only after the Phase 2 blockers in `decisions.md` are closed (`product-validation.md` round 2).
Business meaning: `product-model.md`.

## Connection settings (every open)

```
PRAGMA journal_mode = WAL;      -- readers don't block the single writer
PRAGMA foreign_keys = ON;       -- SQLite ignores FKs unless enabled per connection
PRAGMA busy_timeout = 5000;     -- wait instead of failing on brief write contention
PRAGMA synchronous = NORMAL;    -- safe with WAL, faster than FULL
```

## Conventions (with reasons)

| Rule | Why |
|---|---|
| Internal IDs: `INTEGER PRIMARY KEY AUTOINCREMENT`, never reused, never a business code | Source codes are duplicated/missing (validation F1); historical references must stay unambiguous forever |
| Source codes: `source_code TEXT NULL`, exact text, **no UNIQUE**; `source_code_search` normalized copy with a non-unique index | `023`/`1100`/`050` name different products; `00049` ≠ `0049`; chairs have no codes |
| `source_ref` on imported catalog facts | Source documents contain errors (F12); every value must be traceable to document + page |
| Timestamps: UTC ISO-8601 text, one fixed format `YYYY-MM-DDTHH:MM:SS.sssZ` | SQLite compares text; mixed formats silently break `valid_from <= now` |
| Money: `<name>_minor INTEGER` + currency on the row or an immutable parent | Floats lose cents; supplier costs arrive in other currencies (ADR-010) |
| Percentages `*_bp INTEGER CHECK (0..10000)` | Exact integer math for discounts |
| Quantities `qty_milli INTEGER` + snapshotted `qty_step_milli`, `CHECK (qty_milli > 0 AND qty_milli % qty_step_milli = 0)` | Decimal units (m, m²) with exact sums; DB rejects precision the unit doesn't allow (ADR-022) |
| Enums: `TEXT` + `CHECK` | SQLite has no enum type; invalid states rejected at the DB |
| Foreign keys everywhere, `ON DELETE RESTRICT` | History (offers, movements, prices) must never lose its referents |
| Soft delete (`archived_at`) for catalog/client data | Old offers and movements keep pointing at real rows |
| `version INTEGER` on editable aggregates, updates `WHERE id=? AND version=?` | Two salespeople/tablets editing the same draft must not silently overwrite |
| Snapshot JSON columns validated by Zod with `schema_version` | JSON is unchecked by SQLite; versioning keeps old snapshots readable |
| Mutable tables: `created_at`, `updated_at`; append-only tables: `created_at` only | `updated_at` is meaningless where updates are forbidden |

## Required tables (requirements; columns final only after validation)

**Auth & system** — `users` (role owner|sales), `sessions` (token hash, CSRF secret hash, timeouts),
`login_attempts`, `settings` + `settings_history` (append-only), `document_texts` (versioned),
`audit_log` (append-only; personal-data fields logged as "changed"), `currencies` (minor digits),
`units` (code, `max_decimals` 0–3).

**Catalog**
- `categories` (+ translations), `brands`
- `products` (internal id, category, brand, name — not unique, status, `source_ref`, version)
- `product_translations` (locale sq|en|de, description, AI provenance, reviewer)
- `sellables` (internal id, kind variant|bundle|service, `source_code` NULL, `source_code_search`,
  `internal_code` NULL UNIQUE (future), unit_code, status, `source_ref`)
- `sellable_translations` (labels/names per locale)
- `variants` (sellable, product, fulfilment stocked|made_to_order, `dimensions_text`,
  width/depth/height_mm NULL — only when axes confirmed)
- `attribute_defs`, `variant_attribute_values` (category-specific facts)
- `bundles` (sellable, product NULL), `bundle_components` (variant, `qty_milli`) — repeats allowed via qty (3+3+1)
- `services` (sellable)
- `option_groups`, `option_values` (+ translations) — shape depends on **A1**
- Images: see **Media** below (assets are independent of products; links are optional).
- Possible additions pending **A1/A2**: corner/kitchen modules and configuration rules.

**Pricing** — `price_lists` (key, currency immutable, tax_mode, audience);
`price_list_items` (list, sellable, amount_minor, valid_from, created_by, `source_ref`)
UNIQUE(list, sellable, valid_from); `option_prices` (list, option value, scope sellable NULL,
delta_minor, valid_from) UNIQUE(list, option value, scope, valid_from).

**Suppliers** — `suppliers`, `supplier_items` (supplier code exact text, `is_preferred`, partial
unique per variant), `supplier_item_costs` (authoritative cost, append-only, own currency),
`purchase_orders`, `purchase_order_lines` (unit cost snapshot).

**Clients & offers**
- `clients` (type individual|company; company fields incl. tax and registration numbers, contact
  person, country, default delivery and payment terms; `anonymized_at`, version)
- `offer_number_counters`, `offers` (number, client, salesperson, kind, price list, currency)
- `offer_revisions` — content columns (locale, currency, tax mode, VAT treatment + rate, validity,
  discounts, delivery/payment terms, lead-time text, cover/terms text, client + company snapshots,
  totals), `content_hash`, approval reasons, `version`, status + status change stamps, frozen
  document columns (`document_json`, schema/template versions, `pdf_path`, `pdf_sha256`)
- `offer_sections` (revision, title, section_qty, position) — **pending A4 / ADR-024**
- `offer_lines` (revision, section NULL, position, kind, sellable NULL, `display_code`, name,
  description, dimensions text, unit_code, unit_max_decimals, qty_step_milli, qty_milli,
  unit_price_minor, options_json, components_json, line_discount_bp, gross/discount/net minor,
  subtotal_group NULL, price-source ids) CHECK(custom ⇔ sellable NULL)
- `offer_approvals` (revision, content_hash, decision approved|rejected, decided_by, note,
  created_at) — append-only; **the only place an approval exists**
- `offer_events` (offer, revision, event, user, content_hash, data_json, created_at) — append-only

**Inventory** — `locations`; `stock_movements` (variant, location, bucket on_hand|reserved, type,
`qty_delta_milli`, source_type/source_id, reversal_of, reason, user) — append-only.

**Media** (ADR-025, `media-library.md`) — not blocked by the product-model gate

| Table (requirement) | Content | Why |
|---|---|---|
| `media_assets` | internal id, `sha256` UNIQUE, byte size, mime/format, width, height, colour mode, storage path (content-addressed), `metadata_json` (validated), `has_location`, visual fingerprint, `usage_status`, `review_status`, title/description, `derived_from_asset_id` NULL + `derivation_json`, `derivation_status` NULL (proposed/accepted/rejected), `archived_at` | One row per unique content; hash = identity because file names repeat; derived assets never overwrite parents |
| `media_sources` | asset, source path, original file name, folder hints, batch, found_at — append-only | Exact duplicates are stored once but every location is kept; folder hints feed link suggestions |
| `media_ingest_batches` | started/finished, root path, requested by, counts (new, exact duplicate, rejected), report | Bulk ingestion must be resumable and auditable |
| `media_ingest_rejections` | batch, path, reason | Invalid files are reported, never silently dropped or altered |
| `media_renditions` | asset, kind (thumb/preview/pdf), path, size — regenerable | Display never touches originals; excluded from backup |
| `media_links` | asset, target type (product/variant/bundle/option value) + id, role, position, linked_by, created_at | Optional many-to-many; same image shown for several products |
| `media_tags`, `media_asset_tags` | tag (+ translations), source human/ai_suggested, accepted_by | Search; AI suggestions distinguishable from human tags |
| `media_duplicate_candidates` | asset a, asset b, method (fingerprint), distance, decision pending/same/keep_both/prefer_a/prefer_b, decided_by | Near duplicates need a human decision, never automatic |
| `media_review_events` | asset, event, user, data, created_at — append-only | Review is evidence (who marked post-ready, who linked, who hid) |
| FTS5 index | file names, hints, titles, descriptions, tags | Fast text search inside SQLite, no external search service |

**AI** — `ai_generations` (feature, prompt version, requested/actual model, tokens, estimated cost,
stop reason, status, output, requester, reviewer).

## Invariants (triggers/CHECKs where SQLite allows, else use cases + tests)

| # | Invariant | Why |
|---|---|---|
| 1 | Revisions with status ≠ `draft`: only status + status stamps may change, only along allowed transitions; `document_json`/`pdf_sha256` write-once; their `offer_lines`/`offer_sections` immutable | What the client received must be reproducible (ADR-004/013) |
| 2 | Append-only: `stock_movements`, `audit_log`, `offer_approvals`, `offer_events`, `supplier_item_costs`, `settings_history` | Audit trail and ledgers are evidence; corrections are new rows |
| 3 | `price_list_items`, `option_prices`: no UPDATE; DELETE only when `valid_from > now` | Historical prices must never change; unused future prices may be withdrawn |
| 4 | Stock = `SUM(qty_delta_milli)` per variant × location × bucket; no stored quantity | A stored counter drifts; a ledger explains every unit (ADR-005/014) |
| 5 | Parent currency columns immutable; money rows inherit or carry currency | Prevents silently re-denominating history (ADR-010) |
| 6 | Approval validity = latest `offer_approvals` row for the revision with `decision = approved` and `content_hash` = revision's current hash | Approval must be explicit and bound to exactly what was approved (ADR-023) |
| 7 | At most one draft revision per offer (partial unique index) | Avoids competing drafts |
| 8 | `offer_lines`: custom ⇔ no sellable; `qty_milli % qty_step_milli = 0` | Custom lines are the only free-price path; precision enforced (ADR-022/023) |
| 9 | `media_assets.sha256`, storage path, size, format immutable; original file write-once and hash-verified; no hard delete | Originals must never change (ADR-025) |
| 10 | `media_review_events`, `media_ingest_rejections` append-only; `media_sources` never deleted and provenance columns immutable (only `status` and `last_verified_at` change on re-scans) | Provenance and review decisions are evidence; re-scans must be able to flag `missing`/`changed` files (ADR-027) |

## Implemented (Phase 2 — sofas, 2026-09-30, ADR-028)
## Implemented (door configurator, 2026-10-07, ADR-030 amendment)

Migration `0018_door_spec.sql`: `products.door_spec_json` (nullable; what kind of door: leaf,
glass, veneer, entry, flush, top, origOnly, nat) filled for the 60 catalogue door names. Door
offer lines snapshot every choice in `offer_lines.options_json` (groups size, color, frame,
side, wall, frame_ext, transom, core, hinge, handle, lock) with signed prices.

## Implemented (company settings, 2026-11-17, ADR-035)

Migration `0021_company_settings.sql`: `company_settings` — one row (`id = 1`, CHECK), `data_json`
validated by `src/server/domain/company.ts` (brand, legal details, banks, accent colour, logos as
`data:image/...` URLs, sniffed by content), `version`, `updated_at`. No row = defaults ("BertoOS").
Sent offers freeze the document part in their revision snapshot (ADR-013); revisions sent before
0021 have no `signatureName` and use the current one. Ciao Berto's values:
`scripts/seed/ciao-berto/company.json` (`npm run company:set`).

## Implemented (door handles sold separately, 2026-10-30, ADR-030 amendment)

Migration `0019_door_handles.sql` rebuilds `products` so `kind` allows `handle`;
`0020_door_handles_invariants.sql` restores the `products_no_delete` trigger the rebuild dropped.
A handle = product (`category door`, `kind handle`, name `Doreza <code>`) + one variant sellable
(`source_code` = the owner's number) + dated `price_list_items`.

## Implemented (payments and invoice records, 2026-10-05, ADR-032)

Migrations `0016_finance.sql` (generated: `payments`, `invoices`) and
`0017_finance_invariants.sql` (payments append-only and only on accepted offers, a reversal
cancels exactly one payment of the same offer; invoices never deleted, only voided once, only on
accepted offers; Finance role and finance.* grants). Balances and payment status are derived,
never stored.

## Implemented (offer approval / send / accept, 2026-10-05, Phase 3 step 2)

Migrations `0014_offer_send.sql` (generated + hand-corrected copy; `offer_revisions` rebuilt with
statuses draft | discarded | sent | accepted | rejected | superseded and the frozen columns
`content_hash`, `valid_until`, `sent_at`, `sent_by`, `document_json`, `decided_at`, `decided_by`;
new `offer_approvals` (append-only) and `offer_number_counters`; the offer_lines triggers are
dropped before the rebuild) and `0015_offer_send_invariants.sql` (restores them and
`offer_revisions_no_delete`; `offer_revisions_frozen` replaces the draft-only rule; approvals
append-only; permissions `offers.send` / `offers.decide` for sales (own) and managers (showroom)).
Approval state is derived (reasons + hash + approvals + submission events), never stored.

## Implemented (roles, permissions, showrooms, 2026-10-05, ADR-031)

Migrations `0011_roles_showrooms.sql` (generated + hand-corrected data copy: `active` → `status`
active/disabled; `users` rebuilt with `role` → `roles.key`, `status`, `phone`, `last_login_at`,
`created_by`; new `roles`, `role_permissions`, `showrooms`, `user_showrooms`;
`clients.showroom_id`, `offers.showroom_id`), `0012_drop_user_active.sql`, and
`0013_roles_seed.sql` (restores `users_no_delete`; `showrooms_no_delete`, `roles_no_delete`;
seeds Prishtina + Vushtrri, the four roles and their grants; existing users, clients and offers
assigned to Prishtina).

## Implemented (doors & options, 2026-10-01, ADR-030)

Migrations `0008_doors.sql` (generated: `option_values`, `option_prices`,
`product_option_defaults`, `products` rebuilt for category/kind `door`, `offer_lines.options_json`)
and `0009_doors_invariants.sql` (restores `products_no_delete`; option values never deleted; option
prices append-only, future rows deletable). Migrations run with foreign keys off and are verified
afterwards (`PRAGMA foreign_key_check`), because SQLite rebuilds tables to change a CHECK.
Migration `0010_product_cover.sql`: `products.cover_asset_id` — the owner's chosen cover (catalog
tile and first photo; must be one of the product's photos; NULL = automatic; audited `catalog.cover_set`).

## Implemented (Phase 3 step 1 — clients & draft offers, 2026-09-30, ADR-029)

Migrations `0006_offers.sql` (generated) and `0007_offers_invariants.sql` (10 triggers). Tables:
`clients` (fields of the real offer: name, phone, email, address, building, floor, VAT no.),
`offers` (number NULL until sent — step 2; client, salesperson, kind, currency immutable),
`offer_revisions` (draft|discarded; designer, delivery text, notes, extra € discount, snapshotted
VAT/advance/validity; one draft per offer), `offer_lines` (variant|bundle|custom with full snapshot:
code, name, material, dimensions, set components, unit price, % discount, gross/discount/net;
custom ⇔ no sellable; whole quantities), `offer_events` (append-only). Lines change only in drafts;
clients, offers and revisions are never deleted. Not yet: `offer_approvals`, number counters,
`document_json`/PDF columns (step 2/3). No stock tables (ADR-029: no warehouse).


Migrations `0003_catalog.sql` (generated) and `0004_catalog_invariants.sql` (5 triggers + the
`retail_local` price list). Tables: `products` (category `sofa`, kind `sofa|corner`, photo folder,
details/notes JSON, source ref), `sellables` (kind `variant|bundle`, exact `source_code`, labels
sq/en, `width_mm/depth_mm/height_mm` for sofas — axes confirmed by the owner — or printed
`dimensions_text` for corners), `bundle_components`, `price_lists`, `price_list_items`.
Deviations from the requirements above (documented simplifications): `variants` are folded into
`sellables`; labels are two columns instead of `sellable_translations`. Split when a category needs it.
Migration `0005_leather_only.sql`: `products.leather_only` (price is the leather price). Sofa
updates after the first import go through `syncSofaCatalog` (codes/dimensions updated in place,
prices appended, missing sofas archived).

## Implemented (Phase 1, 2026-09-29)

Migrations `drizzle/0000_foundation.sql` (generated) and `drizzle/0001_invariants.sql` (14 triggers,
listed in `src/server/db/invariants.ts`). Tables: `users`, `sessions`, `login_attempts`,
`audit_log`, and the media tables `media_ingest_batches`, `media_assets`, `media_sources`,
`media_ingest_rejections`, `media_renditions`, `media_links` (target types not fixed — registry in
code, empty until Phase 2), `media_duplicate_candidates`, `media_review_events`, `media_asset_tags` (migration 0002: free-form lower-case tags, one row per image × tag).
Not yet created (deferred to the phase that uses them): settings, currencies, units, document_texts,
FTS index — and all catalog/pricing/offer/inventory tables (blocked by A1–A3).

Approval state (`not_required | required | pending | approved | rejected`) is **derived** from
reasons, `offer_events` (`submitted_for_approval` with hash) and `offer_approvals`; not stored as a
mutable column, so it cannot disagree with the evidence.

## Migrations

- Generated migrations committed; never edit an applied migration.
- Automatic backup **before** applying migrations.
- SQLite table rebuilds drop triggers — every migration test asserts all expected triggers and
  indexes exist and `PRAGMA foreign_key_check` is clean.
- Destructive changes require an ADR and a data-migration test.

## Backups

Online backup API, daily + before migrations, encrypted, 30 days in `data/backups/`, copied to an
external drive rotated off-site (C2). Stored offer PDFs and media **originals** are included
(content-addressed and immutable, so copies are incremental and verifiable by hash); renditions
are excluded (regenerable). Restore tested in
the local quality gates. Details: validation report § 11.
