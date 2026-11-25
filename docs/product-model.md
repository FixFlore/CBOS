# Product Model

Business rules for catalog, pricing, offers and inventory. Status: **draft** — question IDs
(A1, B3, C4 …) refer to `decisions.md § Open questions`; until answered, use the stated default.
Evidence from real products: `product-validation.md`. Storage: `database.md`. Access: `permissions.md`.

## 1. Catalog and identity

| Concept | Meaning | Real example |
|---|---|---|
| Category | Product family, defines attribute set | Door, Kitchen, Sofa, Bedroom |
| Brand | Maker / line | Ciao Berto, Magniflex |
| Product | A named design (name never translated, **not unique**) | Sofa ASTANA; two different beds named TOWER |
| **Sellable** | Anything that can be an offer line with a list price | variant, set/bundle, service |
| Variant | Physical configuration with its own identity | ASTANA 3 SEAT (`30289`); DENVER 3 SEAT WITH STAMP (`9224`) |
| Set / bundle | Priced composition of variants, possibly repeating one | ASTANA 4+3+1; NOAH 3+3+1 (two identical 3-seats) |
| Service | Priced service from the owner-maintained service catalog | transport, measuring, installation, assembly |
| Option group / value | A choice that changes price but **not** the item's identity/stock | pending A1 (legs? foam?). Sofas: fabric = choice **without** price change, all sofas × all fabrics; leather = 2 × fabric price (owner, 2026-09-30) |
| Unit | How quantity is measured | piece, set, m, m², hour, km, lump sum |

### Identity rules (ADR-021)
- Every product and sellable has an **immutable internal ID**. It is the only identity; it is never
  reused and never reinterpreted.
- `source_code` = the code **exactly as printed** in Ciao Berto material (`00049`, `0049`, `049` are
  different strings; `Modeli A` is a valid code). Nullable (chairs, bedrooms, kitchens have none) and
  **not unique** (`023`, `1100`, `050`, `4661`, `9187` each name different products).
- Duplicate source codes are allowed and are **not** cleaned up. Search by code may return several
  items; the UI disambiguates with name, category, image and price.
- `source_ref` records where a fact came from (document, edition, page).
- An optional future `internal_code` (unique) is a separate field; it never replaces `source_code`.
- Offer lines snapshot `display_code` — the exact code shown at that moment (may be empty).

### Other catalog rules
- **Variant vs option (A1):** a choice that has its own printed code, its own stock, or produces a
  physically different item is a **variant** (evidence: DENVER with/without stamp have different
  codes). Otherwise it is an option. Per-category classification is decided in validation round 2.
- **Dimensions:** `dimensions_text` stores the printed value exactly (`W330 H100`, `325x295x90`,
  `90x250`). Structured `width_mm/depth_mm/height_mm` are filled only when the axis order is
  confirmed (B4); never inferred. Category attributes cover extras (mattress size, door size…).
- Fulfilment per variant: `stocked` or `made_to_order` (B5). Sets derive from components.
  Services and custom lines are never stocked.
- Status: `active | discontinued | archived`. Discontinued items are hidden from new offers
  (C8 default) but remain intact in historical offers.
- Names/descriptions/labels translated per locale (`sq`, `en`, `de`) except product names.

## 2. Price lists and prices

- A price list has: `key`, one **currency**, `tax_mode` (`gross` = VAT-inclusive, `net`), audience.
  V1 lists: `retail_local` (showroom, "Qmimet Vendore"), `export`. **No cost list** (ADR-016).
- Export price = local price ÷ 1.18, rounded half-up to the cent, derived when an offer line is
  added (owner 2026-09-30, B3; ADR-029). No separate export list is stored in V1.
- Price of a sellable = latest `price_list_items` row with `valid_from <= at`. Missing row ⇒ the
  sellable cannot be added on that list (never treated as 0).
- Option delta = latest `option_prices` row for `(list, option value)`; a row scoped to the line's
  sellable beats an unscoped row. Missing ⇒ option unavailable on that list (explicit 0 needed).
  Set lines use **only** set-scoped option prices.
- History: effective rows are never changed or deleted; a correction is a new row. Future rows may
  be deleted before they take effect.
- Prices may have cents (real export offer: 2,360.40 €) even if catalog prices are whole euros.

## 3. Cost (owner-only)

- Authoritative cost = latest `supplier_item_costs` row of the variant's **preferred** supplier item,
  in the supplier's currency (ADR-016).
- Margin shown only if cost currency = sale currency; else "not comparable". No silent conversion.

## 4. Clients

- `individual`: first/last name, phone, email, city, country.
- `company`: company name, tax number, registration number, address, country, contact person,
  phone, email, default delivery terms (optional Incoterm + text), default payment terms.
- Preferred document locale. Anonymisation (owner) blanks personal fields on the client record;
  issued offer documents are retained per legal retention (C14).

## 5. Quantities (ADR-022)

| Aspect | Rule |
|---|---|
| **Database** | `qty_milli INTEGER`, 1 unit = 1000 (`1 piece = 1000`, `1.5 m = 1500`, `2.25 m² = 2250`). Each offer line also snapshots `unit_code`, `unit_max_decimals` and `qty_step_milli = 10^(3 − max_decimals)`; `CHECK (qty_milli > 0 AND qty_milli % qty_step_milli = 0)`. Bounds: 1 ≤ `qty_milli` ≤ 1 000 000 000. |
| **Precision by unit** (V1 proposal, confirm in round 2) | `piece` 0 · `set` 0 · `lump_sum` 0 (quantity must be 1) · `km` 0 · `m` 2 · `m2` 2 · `hour` 2. Max supported: 3. |
| **UI input** | User types a normal number in the UI locale: `1,5` (sq), `1.5` (en). Only the locale decimal separator is accepted; thousands separators are rejected in quantity fields (avoids `1.500` ambiguity). Piece/set inputs are integer steppers. |
| **UI display** | Formatted by `lib/shared/quantity.ts`: trailing zeros trimmed, never more than the unit's decimals, always with unit label: `2`, `1,5 m`, `2,25 m²` (en: `1.5 m`). Scaled integers are never shown. |
| **PDF** | Same formatter in the document locale (`sq`/`en`/`de`); the formatted quantity string and unit label are stored in `document_json`. |
| **Validation** | `> 0`; decimals ≤ unit's `max_decimals` → otherwise **rejected with a message, never rounded**; within bounds; `lump_sum` = 1. Validated in the shared Zod schema (UI) and again in the use case. |
| **Rounding** | Quantities are never rounded. Money is rounded half-up only at the points in § 6 Totals. |
| **Calculation** | Integer arithmetic only (BigInt for products): `line_gross_minor = roundHalfUp(unit_price_minor × qty_milli / 1000)`. With sections (ADR-024): `effective_qty_milli = qty_milli × section_qty`. Stock movements use the same scale; set components: `component_qty_milli × effective_qty_milli / 1000` must be exact, otherwise an error. |
| **Developer API** | Code never handles the scale directly: `Quantity.of(2, "piece")`, `Quantity.parse("1,5", "m", "sq")`, `q.format(locale)`. Piece quantities stay as simple as integers for callers. |

## 6. Offers ("Oferta")

### Structure
- Offer: number `OF-YYYY-NNNN` (sequential per calendar year in local time, allocated when the
  offer is **sent**; ADR-029), client, responsible salesperson (the user who made it), kind
  `domestic | export`.
- Both kinds price from `retail_local` (EUR); export lines use local ÷ 1.18 (ADR-029).
- Revisions `1..n`; at most one `draft` revision per offer at a time.
- **Sections (ADR-024, proposed, A4):** optional titled sections with a section quantity; lines may
  carry a `subtotal_group` label; revision carries payment terms, delivery date / lead-time text and
  signature block data. Real evidence: export offer with kitchen types A–F × quantity.

### Lines
| Kind | Price source | Stock | Approval reason |
|---|---|---|---|
| `variant` | list price + option deltas | reserved on accept if stocked | via effective discount |
| `bundle` (set) | set list price + set option deltas | components reserved on accept | via effective discount |
| `service` | service list price | none | via effective discount |
| `custom` | free price, free text, chosen unit | none | **always** |

- Catalog line unit prices always come from the price list; nobody overrides them — use a discount
  or a custom line.
- Each line snapshots: `display_code`, name, description text, dimensions text, unit + precision,
  quantity, unit price, options (codes, labels, deltas), set components, discount, line totals,
  price-source row ids.
- Prices are resolved and snapshotted **when the line is added**. If a list price changes while the
  offer is a draft, the line keeps its snapshot; the UI shows "price changed" and an explicit
  **Refresh prices** action (re-snapshots; changes the content hash).

### Totals (offer currency; rounding half-up only here; all amounts ≥ 0)
```
line_gross     = round(unit_price_minor × effective_qty_milli / 1000)   (unit price incl. option deltas)
line_discount  = round(line_gross × line_discount_bp / 10000)
line_net       = line_gross − line_discount
subtotal       = Σ line_net                                            (exact)
extra_discount = fixed amount typed by the user (ADR-029), ≤ subtotal
total          = subtotal − extra_discount
advance        = round(total × advance_bp / 10000)  (70 %);  remaining = total − advance
VAT (one rate per revision, snapshotted):
  gross list: vat = total − round(total × 10000 / (10000 + vat_rate_bp))
  net list:   vat = round(total × vat_rate_bp / 10000); grand_total = total + vat
  export:     vat_treatment = zero_rated → vat = 0 (reason text printed)
subtotal_group totals and section totals are display sums of line_net (exact, no extra rounding).
```
Invariants: `subtotal = Σ line_net`; `total = subtotal − extra_discount`.

### Effective discount
`list_value = Σ line_gross over non-custom lines`;
`effective_discount_bp = round((list_value − (total − Σ custom line_net)) × 10000 / list_value)`;
0 if `list_value = 0`. Stacked line + offer discounts count together.

### Approval (ADR-013, ADR-023)
A revision **requires approval** if any reason applies — regardless of who edited it:
1. effective discount > `SALES_DISCOUNT_LIMIT_BP` (5 %, C4; line % and extra € together),
2. any `custom` line,
3. offer kind `export` (**V1 business rule**: sales prepare export offers, only the owner approves
   them, every export revision needs explicit owner approval),
4. the revision was created from a revision that had been approved (approvals never carry over).

Approval states: `not_required` · `required` (reasons exist, not submitted) · `pending` (submitted)
· `approved` · `rejected`.
- **Submit for approval** (sales or owner) → `pending`.
- **Approve / reject** is an explicit owner command, allowed from `required` or `pending`; it records
  approver, timestamp, revision id and the approved `content_hash`. It is never a side effect of
  saving or sending, and owner role does not skip it.
- Any content change → new `content_hash` → an existing approval or pending submission is
  invalidated (event `approval_invalidated`) → state `required`.
- **Send** is allowed only in `not_required` or `approved` (hash match).

### Lifecycle (stored statuses)
```
draft ──send──▶ sent ──▶ accepted ──(owner)──▶ cancelled
  │               ├────▶ rejected      (client declined)
  │               └────▶ superseded    (a newer revision of the same offer was sent)
  └──discard──▶ discarded              (never-sent drafts only)
```
- `expired` is **derived**: `status = sent AND valid_until < today` (local date). Expired offers
  may still be accepted (owner, C6).
- **Send** requires: draft, approval state allows it, complete client data for the kind, every line
  priced. Send freezes the revision (ADR-013): `document_json`, final PDF + SHA-256.
- **Accept / reject** (owner or own salesperson): latest `sent` revision only. Accept creates
  reservations (§ 8).
- **Revise**: copy lines of the latest revision into a new draft (snapshots kept, approval reset).
- **Cancel** (owner, accepted only): releases reservations; document stays.

### Audit events (`offer_events`, append-only)
`created`, `edited`, `prices_refreshed`, `submitted_for_approval`, `approved`, `approval_rejected`,
`approval_invalidated`, `sent`, `accepted`, `rejected`, `cancelled`, `revised`, `superseded`,
`discarded`, `draft_pdf_generated`. Each records user, time, revision and content hash.

### Documents (PDF)
- Final PDF exists only for `sent` and later revisions, rendered once from `document_json` and stored.
- `document_json` contains **every string printed** (headings, codes, unit labels, formatted
  quantities, option labels, VAT and terms texts, company details, approval record), so later
  dictionary, settings or catalog changes never alter a historical document. `template_version` is
  stored; the stored PDF is the legal original.
- Any other render (draft; approval `required`/`pending`/`rejected`) carries a diagonal **DRAFT**
  watermark on every page, a localized "not a valid offer" note, and no signature/acceptance block.
- Document locales: `sq`, `en`, `de`. Company legal details and terms from settings/`document_texts` (C10).

## 7. Suppliers and purchasing (owner-only)

- Supplier (name, country, default currency, lead time days, contact).
- Supplier item: supplier × variant, supplier code (exact text), `is_preferred` (one per variant).
- Supplier item costs: dated, append-only, supplier currency.
- Purchase order `draft → ordered → partially_received → received | cancelled`, one currency;
  lines snapshot unit cost; receiving creates `receipt` movements; over-receipt rejected.

## 8. Inventory

- Stock tracked per **variant × location**, in `qty_milli`, two buckets: `on_hand`, `reserved`.
  `available = on_hand − reserved` (may be negative = backorder).
- Movement types: `receipt`, `adjustment` (owner, reason required), `transfer_out`/`transfer_in`
  (paired, same transaction), `reserve`, `release`; reserved for future: `issue`.
- On **accept**: for every stocked variant line and every stocked component of set lines (from the
  line's `components_json` snapshot, not the live set definition), insert `reserve` at setting
  `default_reservation_location` (C7), source = offer revision. Never blocked by shortfall.
- On **cancel**: insert matching `release` movements.
- Future delivery: `issue` (on_hand −) + `release` (reserved −) referencing an order/delivery.

## Kitchen 3D configurator (catalogue only, owner 2026-11-25)

Kitchens are shown, not sold, in BertoOS: the kitchen product page (e.g. `/catalog/kitchen/nero`,
button "Kuzhinat 3D" in the catalogue) shows its 3D configurator above the photos, so staff show it and
adjust it roughly (front colour, wall units, worktop, handles; views front / with island / side).
No prices, no offer lines, no catalog schema — the real kitchen is designed by the designers.
Each option is a transparent render layer in the image library
(`Kuzhina 3D/<design>/3D/<view>/<group>_<id>.png` over `bg.png`), produced in Blender
(`Desktop\3D Test\Kitchen\configurator.py`). Options: `lib/shared/kitchen-options.ts`; designs:
`KITCHEN_DESIGNS` in `server/usecases/kitchens.ts`.
