# Permissions

V1 principals: authenticated **users** with a role (ADR-031). Clients have **no access to the
application** in V1 — they receive the final offer PDF (ADR-006).

## Implemented model (ADR-031, 2026-10-05)

- Permission catalogue: `src/server/auth/permissions.ts` (code). Role → permission → scope:
  `role_permissions` (data, editable by the owner in Settings → Roles & permissions; the `owner`
  role is locked with `all_permissions`). Scope `all` | `showroom` (rows of the user's assigned
  showrooms) | `own` (rows the user created / is salesperson of).
- `authorize(ctx, permission)` + `scopeOf` / `inScope` in every use case; rows outside scope answer
  "not found". Grants are read once per request, so changes apply immediately.
- Users: status `active | suspended | disabled` (never deleted); showrooms via `user_showrooms`.
  Non-owner managers manage only users of their showrooms whose role is within their own grants.
- Seeded matrix (2026-10-05):

| Permission | Owner | Showroom manager | Sales | System admin |
|---|---|---|---|---|
| products.view, products.prices.view, media.view | all | ✓ | ✓ | — |
| products.edit, products.prices.edit, media.* (ingest, review, link, originals, location, archive, hidden) | all | — | — | — |
| customers.view / create | all | showroom | showroom | — |
| customers.edit | all | showroom | own | — |
| offers.view / create | all | showroom | showroom | — |
| offers.edit / discard | all | showroom | own | — |
| offers.approve | all | — | — | — |
| offers.send / offers.decide (client's answer) | all | showroom | own | — |
| users.view / create / edit / disable | all | showroom | — | — |
| roles.view / roles.manage, showroom.manage | all | — | — | — |
| showroom.view | all | showroom | showroom | — |
| audit.view | all (+ system) | showroom | own | — |
| finance.view, finance.payments.record (ADR-032) | all | showroom | showroom | — |
| finance.payments.reverse, finance.reports.view | all | showroom | — | — |
| finance.invoices.record (record / void invoice records) | all | — | — | — |

Finance role (`finance`, migration 0017, no showrooms): products.view, products.prices.view,
customers.view, offers.view and every finance.* permission, all with scope `all`. Finance scope
follows the offer (its showroom / salesperson).

`company.manage` (ADR-035, Settings → Company: brand, legal details, banks, logos) — owner only
(no role has it by default; scope `all`).

Reserved names (no feature yet): dashboard.view, sales.view, orders.*, system.settings.*,
system.logs.view. The historical design matrix below predates
ADR-031 and is kept for reference.

Deny by default. Every check happens in the **use-case layer** (ADR-012):
`authorize(ctx, permission, resource)` plus row scoping inside the query. UI hiding and
entry-point checks are defence in depth only.

## Matrix

"own" = offers where `offers.salesperson_id = ctx.user.id`.

| Area | Permission | owner | sales |
|---|---|---|---|
| Catalog | `catalog.read` (products, variants, bundles, services, images) | ✅ | ✅ |
| | `catalog.write` (incl. service catalog, options, bundles, media) | ✅ | ❌ |
| Prices | `price.read.local` (`retail_local` list) | ✅ | ✅ |
| | `price.read.export` (`export` list) | ✅ | ✅ only inside **own export offers** (no export price-list browsing) |
| | `price.write` (list items, option prices, bundle prices) | ✅ | ❌ |
| Cost | `cost.read`, `margin.read`, `supplier.*`, `purchase_order.*` | ✅ | ❌ |
| Clients | `client.read`, `client.create`, `client.edit` | ✅ | ✅ |
| | `client.anonymize` | ✅ | ❌ |
| Offers | `offer.read` | ✅ all | ✅ **all** (C5 answered 2026-09-30) |
| | `offer.create`, `offer.edit_draft`, `offer.revise`, `offer.discard_draft` | ✅ all | ✅ own |
| | `offer.line.catalog` (variant / bundle / service at list price) | ✅ | ✅ own drafts |
| | `offer.line.custom` — create/edit custom lines | ✅ → **requires approval** | ✅ own drafts → **requires approval** |
| | `offer.discount` (line + offer %) | ✅ any, above limit → approval | ✅ any, above limit → approval |
| | `offer.export.prepare` (create/edit export offers) | ✅ | ✅ own |
| | `offer.submit_for_approval` | ✅ | ✅ own |
| | `offer.refresh_prices` | ✅ | ✅ own drafts |
| | `offer.approve` / `offer.reject_approval` — explicit command, incl. export offers and own edits | ✅ | ❌ |
| | `offer.send` (freeze + final PDF) | ✅ | ✅ own, only if approval not required or valid |
| | `offer.pdf.draft` (watermarked) | ✅ | ✅ own |
| | `offer.pdf.final` (download stored PDF) | ✅ | ✅ own |
| | `offer.mark_accepted`, `offer.mark_rejected` | ✅ | ✅ own |
| | `offer.cancel_accepted` (releases reservations) | ✅ | ❌ |
| Catalog | `catalog.read` (design prototype: photo folders + verified facts, no prices beyond printed list prices) | ✅ | ✅ photos not `do_not_use` |
| Catalog | Implemented 2026-09-30 for sofas (ADR-028): `catalog.read`, `catalog.write` (import), `price.read.local`, `price.write` (owner price changes) | ✅ | read only |
| Media | `media.read` (library search, renditions) | ✅ | ✅ assets not `do_not_use`/archived |
| | `media.ingest` (bulk and single) | ✅ | ❌ (M6) |
| | `media.review` (usage status, tags, titles, duplicate decisions) | ✅ | ❌ (M6) |
| | `media.link` (associate with products) | ✅ | ❌ (M6) |
| | `media.original.download`, `media.location.read` (GPS etc.) | ✅ | ❌ |
| | `media.archive` (hide; no hard delete in V1) | ✅ | ❌ |
| | `media.ai.request` / `media.ai.accept` (ADR-026, when accepted) | ✅ | ❌ |
| Stock | `stock.read` (on hand, reserved, available) | ✅ | ✅ |
| | `stock.adjust`, `stock.transfer` | ✅ | ❌ |
| AI | `ai.generate` | ✅ | ✅ |
| | `ai.accept.product_content` | ✅ | ❌ |
| | `ai.accept.offer_text` (into own draft) | ✅ | ✅ own |
| Admin | `user.manage`, `settings.write`, `document_texts.write`, `audit.read` | ✅ | ❌ |
| Account | view own account, change own password (current password required; all own sessions end) | ✅ | ✅ |

Question IDs (C5 …) refer to `decisions.md`; the stated default applies until answered.

Implemented 2026-09-30 (Phase 3 step 1): `client.read/create/edit`, `offer.read`, `offer.create`,
`offer.edit_draft` and `offer.discard_draft` (sales: own drafts only, checked in the use case;
custom lines, discounts and export drafts are part of `offer.edit_draft` until approval exists).

## Approval rules (summary — authoritative text in `product-model.md § Approval`)

- Approval is required by **content**, not by author: effective discount above limit, any custom
  line, any export offer, or a revision based on an approved revision.
- Approval is always an **explicit owner command** recording approver, time, revision and content
  hash. The owner role never implies approval; owner edits invalidate approval like any other edit.
- **Export offers (V1 business rule):** sales may prepare them; only the owner approves them;
  every export revision requires approval.
- Any material change invalidates approval; send requires `not_required` or a valid approval.

## Field-level rules

- Role-safe DTOs per audience (`OwnerOfferDto`, `SalesOfferDto`, …). Sales DTO types do not
  contain cost, margin, supplier or export-list fields at all (export prices appear only as
  snapshotted line prices inside own export offers).
- Queries for sales never select cost tables.

## Future: client access (not V1)

If a later ADR adds a separate public read-only server (ADR-006 future option), client access uses
share tokens with: 32 random bytes, stored hashed, bound to one sent revision, expiring, revocable;
token exchanged on first request for a short-lived `HttpOnly` cookie and redirected to a clean URL;
`Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `X-Robots-Tag: noindex`; no third-party
resources; token paths redacted in all logs; invalid tokens return 404.

## User management rules (implemented 2026-09-29)

- Owners create users (owner or sales) with an initial password (≥ 12 characters), change roles,
  reset passwords, and activate/deactivate. Users are never deleted.
- Every role, password or active change ends all of that user's sessions.
- At least one active owner must always remain; an owner cannot deactivate their own account.
- Own password change requires the current password; wrong attempts count toward the login lockout.
