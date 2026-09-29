---
name: bertoos-testing
description: Use when writing or running tests, adding a feature, fixing a bug, or deciding whether a BertoOS change is done. Defines the test layers (Vitest unit/integration, Playwright e2e), required cases for money, quantities, approvals, snapshots, permissions, stock and invariants, and the local quality gates.
---

# BertoOS Testing & Quality Gates

## Responsibilities
- Tests for domain modules, use cases (incl. authorization), invariants and main user flows.
- Running the gates and reporting real results.

## Tools
Vitest (unit + integration), Playwright (e2e over HTTPS against a locally started app with a
seeded test DB), ESLint (incl. layer import rules), `tsc --noEmit`, Prettier. All local.

## Rules
1. **Unit tests** cover pure domain code (`src/server/domain`).
2. **Integration tests** call **use cases directly** with a constructed `ctx` for each principal,
   on a real SQLite file per run (temp dir, migrated from zero). Don't mock the DB.
3. Mock only the Claude API (recorded fixtures). No network in tests.
4. Bug fix = failing test first.
5. Deterministic: fixed clock and time zone, seeded randomness, no sleeps.
6. Factories in `tests/factories`; no production data.

## Required cases (per touched area)
- **Money/quantity:** half-up rounding at each defined point; decimal quantities per unit
  (`2.5 m`, `12.75 m²`); rejection of too many decimals; currency mismatch throws;
  `subtotal = Σ line_net`, `total = subtotal − offer_discount`; gross/net/zero-rated VAT.
- **Pricing:** dated resolution incl. future rows; missing price/option price ⇒ unavailable;
  scoped option price beats unscoped; bundle uses bundle-scoped options only; effective price rows
  cannot be updated/deleted.
- **Approval:** each reason (limit, custom line, export, based-on-approved); stacked discounts;
  any material change invalidates (by sales **and** by owner); owner edits never auto-approve;
  approval requires the explicit command and records approver/time/revision/hash; export revision
  always requires approval and sales cannot approve it; send refused unless `not_required`/valid
  `approved`; event sequence in `offer_events` is exactly as expected; client-supplied unit price on
  catalog line rejected.
- **Identity:** two sellables with the same `source_code` coexist; `00049`, `0049`, `049` stay
  distinct; null codes allowed; offer snapshot keeps the code shown even after the source code is edited.
- **Quantity:** `Quantity.parse` for sq/en/de; `1,5` m → 1500; `2` piece → 2000; `1,5` piece
  rejected; `1.500` rejected in sq quantity inputs; formatting never shows scaled integers;
  DB CHECK rejects `qty_milli` not divisible by the snapshotted step.
- **Snapshots:** after send, rename product / change price / change option label / change a
  dictionary string / change settings → `document_json` unchanged, stored PDF's `pdf_sha256` still
  matches, and re-rendering with the same `template_version` yields the same text content.
- **Reservations** use the bundle snapshot: changing a bundle's components after send does not
  change what acceptance reserves.
- **Lifecycle:** every allowed and forbidden transition (use case and DB trigger); derived expiry.
- **Stock:** accept creates reservations (bundles expanded, made-to-order skipped); cancel releases;
  shortfall allowed; ledger append-only.
- **Permissions:** for every use case, each forbidden role rejected; sales cannot access another
  salesperson's offer; DTO leak test (no cost/margin/supplier/export-list keys for sales).
- **HTTP:** route handlers reject missing/foreign Origin and missing CSRF token; security headers present.
- **Media:** original bytes and hash unchanged after ingest, rendition generation, review, linking
  and (if any) enhancement; re-ingesting the same file creates no new asset but a new source row;
  same file name with different content → two assets; near duplicates only flagged; GPS absent from
  renditions and sales DTOs; invalid/oversize files reported, not altered; images with no product
  links are valid; interrupted batch resumes without duplicates.
- **Migrations:** from zero; triggers/indexes present after every migration; FK check clean.
- **i18n:** key parity across `ui/{sq,en}` and `documents/{sq,en,de}`.
- **E2E main paths:** login → find by code → build offer with service + decimal line → above-limit
  discount → pending → owner approves → send → final PDF; edit after approval invalidates; draft
  PDF is watermarked; accept → stock reserved.

## Quality gates (all must pass)
```
npm run typecheck
npm run lint
npm run test        # vitest unit + integration
npm run test:e2e    # playwright, before a feature is called done
npm run backup:test # backup + restore round trip
```
Coverage target: `src/server/domain` and `src/server/usecases` ≥ 90% lines.

## Workflows
- **New feature:** domain unit tests with concrete euro examples → use case + permission tests →
  e2e happy path.
- **Before saying "done":** run the gates; report actual output; state anything skipped or failing.
  Summarise in the change summary (git commit message).

## Done checklist
- [ ] Gates pass locally (summary included)
- [ ] Required cases covered for the touched area
- [ ] No real network/API calls in tests
