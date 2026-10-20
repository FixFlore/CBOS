# Roadmap

Each phase ends with passing quality gates (`bertoos-testing`), a security review
(`bertoos-security`), and updated docs. Question IDs refer to `decisions.md § Open questions`.

## Phase 0 — Project intelligence ✅
- `CLAUDE.md`, `.claude/skills/*`, `docs/*`; audit applied (ADR-010 … ADR-024);
  validation round 1 (`product-validation.md`). No application code.

## Phase 1 — Foundation ✅ (2026-09-29, local development; not deployed)
Done: project structure, config/env, Drizzle + SQLite, safe migrations with trigger verification,
use-case layer with ESLint layer rules, auth (argon2id, sessions, rate limiting, revocation, CLI
owner bootstrap/recovery), permissions, errors, logging with redaction, audit, encrypted
backup/restore, security headers + nonce CSP, app shell (sq/en), money/quantity libraries,
Vitest + Playwright suites. Open from this phase: Caddy/HTTPS on the real server and Windows Task
Scheduler for backups (deployment, not started).
Follow-up ✅ (2026-09-29): user management UI (create, role, reset password, activate/deactivate)
and own password change.
Prerequisites were: C1, C2. (A0 resolved: Drizzle.)
Not blocked by product validation — it builds nothing product-specific.
- Local git repository (ADR-020); `.gitignore` for `data/`, `.env.local`.
- Choose PDF engine, image library, argon2 library, backup encryption (Dependencies table).
- Scaffold Next.js + TS strict, ESLint (incl. layer import rules), Prettier, Vitest, Playwright.
- Server setup: Caddy with internal CA, Next bound to 127.0.0.1, firewall, services (ADR-011).
- SQLite + Drizzle: users, sessions, login_attempts, audit_log. Trigger-survival migration test.
  `settings`, `currencies`, `units`, `document_texts` are deferred to the phase that first uses
  them (no Phase 1 consumer; unit precision is still a business question).
- Auth (ADR-008), `getRequestContext()`, `authorize()`, use-case skeleton, CSRF for route handlers,
  security headers, i18n (UI sq/en, documents sq/en/de), app shell, `/api/health`.
- `lib/shared/money.ts` and `quantity.ts` (ADR-010/022) with full unit tests.
- Backup/restore scripts (encrypted), owner-reset CLI.

## Phase 1.6 — Media library (before product creation) — foundation ✅ (2026-09-29)
Done: in-place indexing (ADR-027) + optional managed copies, fingerprints, exact/near duplicates,
metadata extraction, renditions, source tracking, review queue, empty link-target registry.
Step 2 ✅ (2026-09-29): "Import folder" in the UI (background, one at a time), tags with
search/filter, owner-only original download, rejected files reported once.
Remaining: M1/M3 answers for the full library; FTS5 search only if LIKE search becomes slow.
Prerequisites: Phase 1, M1, M3 (M2, M6, M7, M8 use their defaults). Not blocked by Phase 1.5,
because images do not depend on products (ADR-025).
- Media tables, content-addressed original store, renditions, metadata extraction, fingerprints.
- Bulk ingestion job with batch reports and rejections; exact-duplicate handling.
- Review queue: usage status, tags, titles, near-duplicate decisions, sensitive-metadata flags.
- Library search (text, filters, find similar).
- Product linking UI arrives with Phase 2 (links are optional and can be added later).

## Catalog design prototype ✅ (2026-09-29) — not Phase 2
Staff showroom catalog in the CB2 style (category grid → product page with gallery, variant picker,
options, details, related products). Read-only, built from photo folders plus a small hand-checked
fact list (`src/server/prototype/catalog-data.ts`); unknown data shows "awaiting data"; every page
carries a PROTOTYPE banner; "Add to offer" is disabled. **No catalog tables.** It is replaced by
real Phase 2 data once the Phase 1.5 gate closes.
Extended 2026-09-29: CB2-style configurator (size, material with fabric/leather swatches, summary,
sticky "add to offer"), dimension sketches, 360° views from showroom photos (owner cut-outs allow a
colour preview), set price from showroom price tags. Swatches marked TEST are placeholders until the
real fabric photos arrive.
Extended 2026-10-20: category tiles use the owner's cover from the library folder `Kategori`, file
named after the category key (`sofa`, `door`, `kitchen`, `bedroom`, `kids`, `dining`, `coffee`,
`armchair`, `tv`); otherwise the first product's cover. Tiles are a fixed 4:3 crop.
Catalog document (owner, 2026-10-20): staff pick products → printable A4 catalog (cover + one page
per product: photos, details, dimensions, staff notes; optionally current prices, fabric + leather).
Internal only, nothing stored; Ctrl+P → PDF like the offer printout.

## Phase 1.5 — Product model validation (gate before any catalog schema) ⏳
Required before Phase 2. Can run in parallel with Phase 1. **No catalog/pricing schema, migration
or import code may be written until this gate closes.**
- Round 1 ✅ desk analysis of real catalogs, price tags and a real offer (`product-validation.md`).
- Round 2: owner interview for the dataset (2–3 sofas, beds, kitchens, doors, other furniture):
  fill every UNKNOWN; answer A1, A2, A3, B1–B4, B6.
- Inspect remaining sources (Magniflex, TV units, kids bedrooms, bedroom prices).
- Model walkthrough: express each dataset product in the proposed model on paper (identity,
  sellables, options/variants, prices, units, stock). Any product that does not fit → model change
  + ADR before schema.
- Gate output: updated `product-model.md` and `database.md`, accepted ADRs, closed Phase 2 blockers.

## Phase 2 — Catalog & pricing
Prerequisites: Phase 1.5 gate closed (A1–A3, B1–B4, B6), answered via `business-data-interview.md`.
- Categories, brands, attributes, products, sellables (variants, sets, services), options.
- Linking existing media assets to products (suggestions from folder hints, human-confirmed).
- Internal IDs + exact source codes (duplicates allowed), source references.
- Price lists with dated history; option prices (scoped); set prices; service catalog.
- Import via human-reviewed staging (dry run, source refs, local/export ratio check, collision report).

**Sofas ✅ (2026-09-30, ADR-028):** 21 active sofa models + 4 corners in the database (owner's
approved list applied with `catalog:sync`), leather = 2 × fabric, owner price changes with history,
catalog pages from the database, photos from the showroom folders. Open for sofas: photos for most
models, Denver/Rain/Nordic corrections, corner prices, real fabric swatches (TEST placeholders),
options (legs, firmness).

**Doors ✅ (2026-10-01, ADR-030):** 58 doors from the owner's sheet with standard size and price,
handles 001–010 and hinges H11/H12 as options, size surcharge above the free size (single doors up to 100 cm wide), door pages with live price, doors in
offers, the cart and the PDF. Open: handle prices, standard handle per door, locks and other extras.

**Step 2 ✅ (2026-10-05):** owner approval bound to the content hash (submit, approve / reject
with note, invalidated by any change), send with `OF-YYYY-NNNN` and a frozen document, client
accepted / rejected, new versions superseding the sent one, expiry derived; final print without
DRAFT.

**Door configurator ✅ (2026-10-07, ADR-030 amendment):** seven steps like ciaoberto.hu, door
kinds, colours / RAL, opening, frame widening, fanlight, core, hinges, lock; "your door" preview.

**Finance ✅ (2026-10-05, ADR-032):** payments (cash / transfer / card, reversals), invoice
records with void, status unpaid / partly / advance / fully paid, Finance role, "Financat" list
and reports with CSV export.

**Roles & showrooms ✅ (2026-10-05, ADR-031):** Owner / Showroom manager / Sales / System admin
as data, editable permissions with scope, showrooms Prishtina and Vushtrri, Settings → Users,
Roles & permissions, Showrooms, Audit log.

## Phase 3 — Clients, offers & reservations
**Step 1 ✅ (2026-09-30, ADR-029):** clients; draft offers (domestic/export) with sofa pieces and
sets in fabric or leather, custom lines, % per line + extra € discount, groups with subtotals,
VAT, 70 % advance and remaining, approval reasons shown. Next: step 2 approval, send, `OF-YYYY-NNNN`,
revisions; step 3 PDF in the current layout, acceptance and display pieces.
Prerequisites: A4, B5, B7, C3–C14 (as relevant).
- Clients (individual/company).
- Offer builder: catalog/service/custom lines, decimal quantities, discounts, price refresh,
  sections if ADR-024 accepted.
- Explicit approval workflow (submit, approve, reject, invalidation), export rule, revisions,
  numbering, lifecycle, derived expiry, audit events.
- Document snapshot (`document_json`), final PDF storage + hash, DRAFT watermark rendering.
- Locations + stock ledger core; reservations on accept, release on cancel (ADR-014).

## Phase 4 — Inventory & suppliers
- Stock views (on hand / reserved / available / backorder), adjustments, transfers.
- Suppliers, supplier items, supplier costs (authoritative cost), purchase orders, receiving.
- Owner margin view (same-currency only).

## Phase 5 — AI features
Prerequisite: C15 (budget).
- Product description drafts (sq/en/de) with review workflow and source-fact panel.
- Offer cover-text drafts with placeholders; commitment checks; spend guard; eval set.
- If ADR-026 accepted: image tagging suggestions; enhancement as derived assets (tool per M4).

## Later (not scheduled, each needs an ADR) — see D1–D6
- Delivery/order workflow (`issue` movements), public read-only offer server, currency conversion,
  internal codes, configurator engine, owner dashboards, accounting export.
