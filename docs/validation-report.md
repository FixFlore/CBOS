# BertoOS — Pre-Implementation Validation Report

Date: 2026-09-29 · Snapshot. If this report and a canonical doc disagree, the canonical doc wins
(`CLAUDE.md` conflict order). Status per section: **FINAL (V1)** = decided; **FINAL pending
validation** = structure decided, details depend on open blockers.

Inputs: all ADRs (001–024), audit findings, owner decisions of 2026-09-29, and validation round 1
against real Ciao Berto documents (`product-validation.md`).

---

## 1. Final architecture — FINAL (V1)

- One always-on company machine; Next.js (App Router, TypeScript strict) bound to `127.0.0.1`;
  Caddy with internal CA terminates HTTPS on the LAN; firewall allows 443 from the LAN only;
  never exposed to the internet (ADR-001/006/011).
- SQLite single file, WAL; **Drizzle ORM** (ADR-002; A0 resolved 2026-09-29 — no Prisma).
- Layers: UI → entry points → **use cases** (only path to data; authorize + scope + validate +
  domain + repository + audit + DTO) → pure domain + repositories (ADR-012).
- AI adapter and PDF renderer receive DTOs / `document_json` only.
- Only outbound service: Claude API, server-side (ADR-019).

## 2. Final business rules — FINAL (V1) unless marked

| Rule | Source |
|---|---|
| Local-first; no cloud; clients get PDFs, no client web access in V1 | ADR-001/006 |
| Money = integer minor units + currency; no silent conversion | ADR-010 |
| Catalog line prices come only from price lists; changes only via discount or custom line | ADR-023 |
| Custom lines (free text + price) allowed for sales; always require approval | ADR-023 |
| Approval required by content (discount > limit, custom line, export, based-on-approved), never implied by role | ADR-023 |
| **Export offers:** sales prepare, only owner approves, every export revision needs explicit approval — deliberate V1 business rule because export offers carry project volumes (~€2.56M real example), net pricing, payment/delivery/production commitments | ADR-023 |
| Accepted offers reserve stock immediately; delivery is out of V1 | ADR-014 |
| Sent revisions are immutable snapshots; changes create revisions | ADR-004/013 |
| Cost = preferred supplier's dated cost in supplier currency; owner-only | ADR-016 |
| Local and export prices are separate, hand-maintained lists (evidence: export ≈ local ÷ 1.18) | ADR-021, B3 |
| Discount limit, validity, locations, numbering format, legal texts | **pending C4–C12** |

## 3. Final product-model rules — FINAL pending validation

Decided:
- **Identity:** immutable internal IDs for products and sellables; `source_code` exact text,
  nullable, non-unique; duplicates allowed and never cleaned; optional future `internal_code`
  separate; offer lines snapshot `display_code` (ADR-021). *Evidence:* `023`, `1100`, `050`,
  `4661`, `9187` name different products; `00049`/`0049`/`049` differ; chairs, bedrooms,
  kitchens have no codes.
- Names are not unique (TOWER ×2; ADORE kitchen and chair).
- Sellables: variants, sets/bundles (optional code, repeated components via quantity), services.
- Dated price history per list; dated, scoped option prices; missing price ⇒ unavailable.
- Dimensions stored as printed text; structured mm only when axis order is confirmed.
- Quantities: see ADR-022 / `product-model.md § 5` (1 unit = 1000; per-unit precision; reject,
  never round; users never see scaled values; pieces stay integer-simple through the `Quantity` API).

Pending validation (blocks the catalog schema):
- Option vs variant per category; corner modules (A1) — evidence: stamp/no-stamp = separate codes.
- Kitchen pricing (A2) — evidence: catalog has palettes only; real kitchens are project types.
- Price source for sofas, beds, dining, coffee tables, armchairs (A3) — no prices in their catalogs.
- Stock behaviour per category (B5) — no source says anything.

## 4. Final database requirements — FINAL pending validation (catalog tables)

| Requirement | Why it exists |
|---|---|
| `INTEGER PRIMARY KEY AUTOINCREMENT` internal IDs, never reused | Source codes cannot identify products; history must reference one row forever |
| `source_code TEXT NULL`, no UNIQUE, exact text; separate normalized search column | Real codes repeat, have leading zeros, contain words, or are missing |
| `source_ref` on imported facts | Source catalogs contain copy errors; every value must be traceable |
| Fixed-format UTC ISO text timestamps | SQLite compares text; mixed formats break date logic silently |
| `*_minor INTEGER` + currency (row or immutable parent) | Exact money; costs arrive in other currencies; prevents re-denomination |
| `*_bp INTEGER` 0–10000 | Exact discount math |
| `qty_milli INTEGER` + `qty_step_milli` snapshot + CHECK divisibility | Decimal units exact; DB itself rejects precision the unit forbids |
| Enums as TEXT + CHECK | Invalid states rejected by the database |
| FKs on, `ON DELETE RESTRICT`, soft delete for catalog/clients | History (offers, movements, prices) never loses referents |
| `version` optimistic locking on editable aggregates | Concurrent tablet edits must not overwrite each other silently |
| Snapshot JSON validated by Zod with `schema_version` | SQLite doesn't validate JSON; old snapshots must stay readable |
| Frozen revisions: only status stamps change, along allowed transitions (trigger) | What the client received must be reproducible; status must still progress |
| `document_json`, `pdf_sha256` write-once | Proves the stored PDF is the original |
| Append-only: movements, audit, approvals, events, supplier costs, settings history | They are evidence; corrections are new rows |
| Price rows: no UPDATE; DELETE only if not yet effective | Historical prices never change; unused future prices may be withdrawn |
| Stock = SUM of movements per variant × location × bucket | Counters drift; a ledger explains every unit |
| One draft revision per offer (partial unique index) | No competing drafts |
| Custom line ⇔ no sellable (CHECK) | Custom is the only free-price path |
| Approval stored only as `offer_approvals` rows with content hash; approval state derived | Approval must be explicit and exactly bound to what was approved; a derived state cannot contradict evidence |
| Backup before every migration; trigger-survival test after every migration | SQLite table rebuilds drop triggers; invariants must not vanish silently |

Not yet designable: options/modules/configuration tables (A1, A2), price attachment for sets and
categories without prices (A3), offer sections (A4).

## 5. Final offer/revision lifecycle — FINAL (V1); sections pending A4

```
draft ──send──▶ sent ──▶ accepted ──(owner)──▶ cancelled
  │               ├────▶ rejected      (client declined)
  │               └────▶ superseded    (newer revision sent)
  └──discard──▶ discarded
expired = derived (sent AND valid_until < today)
```
Approval sub-states: `not_required → required → pending → approved | rejected`; any content change
→ `approval_invalidated` → `required`. Approve/reject = explicit owner command recording approver,
time, revision, content hash. Send only when `not_required` or valid `approved`.
Events: `created, edited, prices_refreshed, submitted_for_approval, approved, approval_rejected,
approval_invalidated, sent, accepted, rejected, cancelled, revised, superseded, discarded,
draft_pdf_generated` — append-only, each with user, time, revision, hash.
*Why:* the audit trail must distinguish who changed, who asked, who approved what, and what the
client received.

## 6. Final inventory lifecycle — FINAL (V1); per-category behaviour pending B5

- Ledger buckets `on_hand` / `reserved`; `available = on_hand − reserved` (negative = backorder).
- `receipt` (PO receiving), `adjustment` (owner, reason), `transfer_out`/`transfer_in` (paired),
  `reserve` on accept (stocked variants + set components from the snapshot), `release` on cancel;
  `issue` reserved for the future delivery workflow.
- Acceptance never blocked by shortfall; made-to-order, service and custom lines create no movements.
*Why:* delivery is out of V1 but committed goods must be visible immediately; the ledger model lets
delivery be added later without schema change.

## 7. Final permission matrix — FINAL (V1)

| Capability | Owner | Sales |
|---|---|---|
| Catalog read / write | ✅ / ✅ | ✅ / ❌ |
| Local prices | ✅ | ✅ |
| Export prices | ✅ | only inside own export offers |
| Price edits, cost, margin, suppliers, POs | ✅ | ❌ |
| Clients read/create/edit / anonymize | ✅ / ✅ | ✅ / ❌ |
| Offers read | all | own (C5 default) |
| Create/edit drafts, catalog lines, services, discounts | ✅ | own |
| Custom lines | ✅ (requires approval) | own (requires approval) |
| Prepare export offers | ✅ | own |
| Submit for approval | ✅ | own |
| **Approve / reject approval** (explicit; incl. export, incl. own edits) | ✅ | ❌ |
| Send (freeze + final PDF) | ✅ | own, only if approval allows |
| Draft PDF (watermarked) / final PDF download | ✅ | own |
| Mark accepted / rejected | ✅ | own |
| Cancel accepted | ✅ | ❌ |
| Stock read / adjust, transfer | ✅ / ✅ | ✅ / ❌ |
| AI generate / accept product content / accept offer text | ✅ / ✅ / ✅ | ✅ / ❌ / own |
| Users, settings, document texts, audit | ✅ | ❌ |

## 8. Final security requirements — FINAL (V1)

- HTTPS on LAN via local CA; HSTS; no public exposure; staff network separation recommended (C1).
- Auth: argon2id, hashed session tokens, `__Host-` Secure HttpOnly SameSite=Lax cookies, idle +
  absolute timeouts, login rate limiting, session revocation on role/password/deactivation, owner
  recovery via local CLI (ADR-008 library choice in Phase 1).
- Authorization inside use cases with row scoping; role-safe DTO types; approval as a control
  (no client-supplied catalog prices; send gated by hash-bound approval).
- Server actions: exact allowed origins. Route handlers: authorize, side-effect-free GET, Origin +
  CSRF token on state changes. Headers: `Referrer-Policy: no-referrer`, strict CSP, nosniff,
  `frame-ancestors 'none'`.
- Uploads: images only, magic bytes, size/pixel limits, re-encode, random names, outside `public/`.
- Secrets only in `.env.local`; logs free of passwords, tokens, keys, costs, client contact data.
- Disk and backup encryption. Future share tokens: rules in `permissions.md`.

## 9. Final file/PDF requirements — FINAL (V1); attachments pending C13

- Storage on local disk only: `data/media/` (images), `data/documents/` (final PDFs), both served
  only through authorized route handlers; PDFs `Cache-Control: private, no-store`.
- Final PDF: rendered once at send from `document_json` (contains every printed string, formatted
  quantities, codes as displayed, approval record), stored with SHA-256 and `template_version`;
  never regenerated or overwritten; it is the legal original.
- Draft/unapproved renders: diagonal DRAFT watermark on every page, localized "not a valid offer",
  no signature block, file name suffix `-DRAFT`, never stored as final.
- Document locales sq/en/de; embedded fonts covering ë ç ä ö ü ß; company legal details and terms
  from versioned settings/`document_texts` (C10).
- Real-offer features to support if A4 accepted: sections with section quantity, category
  subtotals, total quantity, payment method, delivery date/lead-time text, two signature blocks.
- Catalog editions (with prices / without prices / export) generated from the database.
- Material specification annex / attachments: C13.

## 10. Final AI requirements — FINAL (V1); budget pending C15

- Claude API via official SDK, server-side; model `claude-opus-5` (change = new ADR); refusal
  fallbacks per `claude-api` skill; log requested and actual model, tokens, estimated cost, stop reason.
- Features: product descriptions (sq/en/de) and offer cover texts only.
- Never sent: cost, margin, supplier, export-list, client names/contact, user data; offer texts use
  `{client_name}` placeholders substituted locally.
- Facts-only prompts; commitment check flags numbers, prices, dates, warranties, delivery promises.
- Draft → human review (source facts shown) → explicit accept by permission; nothing auto-saved/sent.
- Monthly spend guard in money, reserved before each call; provider-side spend limit recommended.
- Tests use fixtures only; evals cost money and need approval.

## 11. Final backup/recovery requirements — FINAL (V1); rotation owner pending C2

| Item | Requirement |
|---|---|
| Scope | `bertoos.db` (SQLite online backup API, WAL-safe) + `data/media/` + `data/documents/` + config (without secrets) |
| Frequency | Hourly during opening hours (kept 48 h) + daily full (kept 30 days) + before every migration/deploy |
| Targets (proposal) | RPO ≤ 1 hour; RTO ≤ 4 hours onto the same or a replacement machine |
| Integrity | `PRAGMA integrity_check` on each backup copy; checksum manifest for media/documents |
| Encryption | All backups encrypted; key held by the owner offline (loss = backups unusable) |
| Off-site | External drive rotated off-site weekly (C2 names who) |
| Restore | Documented runbook; automated restore test in local quality gates; restore drill quarterly |
| Documents | Final PDFs are write-once — restored files are verified against `pdf_sha256` |

*Why:* single-machine, local-first operation means the company carries all durability risk.

## 12. Phase 2 prerequisites

1. ~~A0 ORM decision~~ — resolved: Drizzle (update 2026-09-29).
2. **Phase 1.5 gate closed:** validation round 2 completed for the dataset (≥ 2–3 sofas, beds,
   kitchens, doors, other furniture) with every UNKNOWN answered or explicitly accepted as unknown.
3. **A1** option vs variant per category; module rules.
4. **A2** kitchen pricing model.
5. **A3** price sources for categories without printed prices.
6. **B1–B4, B6** data validation (codes, VAT/export relation, dimension conventions, missing sources).
7. Paper walkthrough: every dataset product expressed in the model without exceptions; updated
   `product-model.md` / `database.md` and accepted ADRs.
8. Phase 1 foundation complete (auth, use-case layer, money/quantity libraries, migrations harness).

## 13. Remaining blockers

| ID | Blocker | Blocks |
|---|---|---|
| ~~A0~~ | Resolved: Drizzle stays (update 2026-09-29) | — |
| A1 | Option vs variant; corner modules | Phase 2 |
| A2 | Kitchen pricing | Phase 2 |
| A3 | Price source for sofas, beds, dining, coffee tables, armchairs | Phase 2 |
| B1–B4, B6 | Dataset UNKNOWNs, code meanings, VAT/export confirmation, dimension conventions, uninspected sources | Phase 2 |
| A4 | Offer sections / commercial terms (ADR-024) | Phase 3 |
| B5, B7, C3–C14 | Stock behaviour, numbering, V1 business settings | Phase 3 |
| C1, C2 | Staff network, backup rotation | Phase 1 |
| C15 | AI budget | Phase 5 |

Nothing in this report authorizes starting Phase 1 or writing schema, migrations or application code.
