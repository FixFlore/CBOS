---
name: bertoos-products
description: Use for BertoOS business logic about the catalog (products, variants, bundles, services, options, units), price lists and price history, supplier cost, clients, offers ("Oferta") including lines, decimal quantities, discounts, totals, VAT, approvals, revisions, lifecycle, snapshots and PDFs, and inventory reservations/stock movements.
---

# BertoOS Products, Pricing, Offers & Inventory

All rules live in `docs/product-model.md`. This skill says how to implement them.
**Never invent a business rule** — if it is not in the doc, check the open questions in
`docs/decisions.md`, use the stated default, or ask the owner.

## Responsibilities
- Domain modules in `src/server/domain/`: `money`, `quantity`, `pricing`, `totals`, `approval`,
  `offer-lifecycle`, `snapshot`, `stock`.
- Use cases in `src/server/usecases/` that orchestrate them (catalog, pricing, clients, offers,
  inventory, suppliers).

## How to implement
1. **Money & quantity:** only via `lib/shared/money.ts` / `quantity.ts` (ADR-010). Every amount
   carries its currency; mixing currencies throws. Rounding only at the points in
   `product-model.md § Totals`.
2. **Price resolution** (`§ 2`): pure function `resolvePrice(list, sellable, options, at)` returning
   amounts **and** the source row ids (stored on the line). Missing price or option price = error
   "not available on this list", never 0.
3. **Lines** (`§ 6 Lines`): catalog lines never accept a client-supplied unit price. Custom lines
   are the only free-price path.
4. **Totals** (`§ 6 Totals`): one pure `computeTotals(revision)`; the stored totals are its output;
   the UI never recomputes.
5. **Approval** (`§ 6 Approval`, ADR-023): pure `evaluateApproval(revision, basedOn, settings)` →
   reasons[] — **independent of who edited**. `content_hash` = SHA-256 of the canonical (sorted keys)
   client-visible content. Recompute hash and reasons on every content change; write
   `approval_invalidated` when a pending/approved hash no longer matches. Approve/reject are
   separate owner commands writing `offer_approvals` + `offer_events`; never approve implicitly
   (not on save, not on send, not because the actor is owner).
5a. **Identity** (ADR-021): look up and reference sellables by internal ID only; `source_code` is
   display/search text, may be null or duplicated; snapshot it as `display_code`.
5b. **Quantities** (ADR-022): only through `Quantity` (`lib/shared/quantity.ts`); reject — never
   round — precision beyond the unit's `max_decimals`.
6. **Lifecycle** (`§ 6 Lifecycle`): one state-machine module; use cases may only call its
   transitions. Expiry is derived on read, never written by a job.
7. **Send / freeze** (ADR-013): in one use case — validate, build `document_json` from the revision
   snapshot + company profile + texts, render PDF from `document_json` only, store file + SHA-256,
   set status, supersede the previously sent revision, write `offer_events`.
8. **Draft PDFs**: same renderer with `watermark: "draft"`; never cached as final.
9. **Stock** (`§ 8`): accept → reservations (bundles expanded); cancel → releases; everything via
   `stock_movements` with `source_type`/`source_id`.
10. **Cost & margin** (`§ 3`): owner-only use cases; margin only for matching currencies.
11. Every command writes `audit_log` (personal data as "changed", not values).

## Constraints
- No kitchen price formula until A2 is answered — kitchens use custom lines (which require approval).
- No catalog/pricing schema work until the Phase 1.5 validation gate closes; check
  `product-validation.md` for real behaviour and never replace an UNKNOWN with an assumption.
- Historical revisions are read from their snapshot only — never join live catalog data to render them.

## Workflows

### New or changed business rule
1. Get owner confirmation; update `docs/product-model.md` (and ADR if it changes a decision).
2. Unit tests with concrete euro examples first (rounding edges, decimals, currencies).
3. Implement in domain → use case with permission → UI.

### Lifecycle change
Update the diagram in `product-model.md § Lifecycle` and the trigger in `database.md`; test every
allowed and forbidden transition.

## Done checklist
- [ ] Amounts carry currency; rounding only at defined points; decimals respected
- [ ] Price source ids stored; historical revisions untouched by catalog changes
- [ ] Approval reasons + content hash recomputed on every change
- [ ] Stock movements for accept/cancel; audit written; docs updated
