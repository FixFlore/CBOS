# Decisions (ADR log)

Format: `ADR-NNN — Title` · Status (`proposed` | `accepted` | `superseded by ADR-x`) · Date.
Accepted ADRs override skills and other docs (see conflict order in `CLAUDE.md`).
Never edit an accepted ADR's decision text; supersede it with a new ADR. Status lines and
"extended by" notes may be updated.

---

### ADR-001 — Local-first, no cloud infrastructure · accepted · 2026-09-29
**Decision:** BertoOS runs on one company machine. No Supabase, Firebase, hosted DBs, cloud
storage, or SaaS backends. The Claude API is the only external service.
**Why:** Owner requirement; low cost; data stays in the company.
**Consequence:** We own backups and uptime; external client access needs ADR-006.

### ADR-002 — Next.js + TypeScript + SQLite (Drizzle) · accepted · 2026-09-29
**Decision:** Next.js App Router, TypeScript strict, SQLite via `better-sqlite3`, Drizzle ORM +
drizzle-kit migrations, Zod validation.
**Why:** One deployable process, typed end-to-end, SQLite is ample for a single company's
showroom load.
**Revisit if:** many concurrent writers or multiple sites → PostgreSQL (self-hosted).
**Confirmed 2026-09-29 (A0):** Drizzle ORM remains the ORM for BertoOS V1. Do not switch to Prisma.

### ADR-003 — Money as integer cents, EUR · superseded by ADR-010 · 2026-09-29
**Decision:** All amounts `INTEGER` cents; percentages in basis points; rounding only in
`lib/shared/money.ts`.

### ADR-004 — Immutable offers via revisions · accepted · extended by ADR-013 · 2026-09-29
**Decision:** A sent offer revision is frozen; edits create a new revision; prices are snapshotted.
**Why:** What the client saw must be reproducible.

### ADR-005 — Stock as an append-only ledger · accepted · extended by ADR-014 · 2026-09-29
**Decision:** Quantity = SUM of `stock_movements`; no mutable quantity column.

### ADR-006 — How clients reach their offer · accepted · 2026-09-29
**Decision:** V1: **PDF only** — sales deliver the final offer PDF themselves (email, print,
messaging). BertoOS is never reachable from the public internet in V1.
**Rejected:** exposing the main application through a tunnel / reverse proxy (server actions
and framework routes cannot be reliably limited to a public path).
**Future option:** a separate, minimal, read-only public server fed by exported offer documents
— requires its own ADR.
**Consequence:** no `client` principal and no share links in V1 (design notes kept in
`permissions.md` for the future).

### ADR-007 — Claude API for AI drafts · superseded by ADR-019 · 2026-09-29
**Decision:** Official `@anthropic-ai/sdk`, server-side only, default model `claude-opus-5`
(changing the model is an owner decision recorded here). Human review required before saving
or sending. Owner-only data (costs, margins) never sent to the API.

### ADR-008 — Auth: local accounts + DB sessions · proposed · 2026-09-29
**Decision:** Owner/sales accounts with argon2id password hashes; session token in a
`__Host-` prefixed, `Secure`, `HttpOnly`, `SameSite=Lax` cookie (requires ADR-011 HTTPS);
sessions table stores token hashes; idle and absolute timeouts from settings; login rate
limiting per account + IP; sessions revoked on deactivation, role change and password change.
Owner resets sales passwords; owner recovery via a local CLI script run on the server.
No third-party identity provider. Library choice decided in Phase 1.

### ADR-009 — Tooling baseline · accepted · 2026-09-29
**Decision:** Tailwind CSS (styling), Vitest (unit/integration), Playwright (e2e), ESLint +
Prettier. All run locally.
**Why:** Standard with Next.js, no services required. Any addition beyond these follows ADR-020.

### ADR-010 — Money, currency and quantities · accepted · extended by ADR-022 · 2026-09-29
**Decision:**
- Money is always a pair: `amount_minor INTEGER` + `currency TEXT` (ISO 4217). Minor-unit digits
  come from the `currencies` table (EUR = 2).
- **No silent conversion.** Arithmetic across currencies throws. V1 performs no conversions.
  Future conversion stores source amount, source currency, rate, rate date and rate source —
  never only the converted result.
- Supplier costs keep their source currency. Price lists and offers each have one currency.
  V1 allowed offer currencies: setting `offer_currencies` (initially `["EUR"]`).
- Percentages in basis points (`*_bp`, 10000 = 100%).
- Quantities: `qty_milli INTEGER` (thousandths). Each unit (`piece`, `m`, `m2`, `set`, `hour`,
  `km`, `lump_sum`, …) defines `max_decimals`.
- All rounding: half-up, only in `lib/shared/money.ts`, only at the points listed in
  `product-model.md § Totals`.
**Why:** Suppliers invoice in other currencies; kitchens/worktops/services are sold by metre, m², hour.

### ADR-011 — HTTPS on the LAN, no public exposure · accepted · 2026-09-29
**Decision:** Showroom Wi-Fi is untrusted. Next.js listens on `127.0.0.1` only. A local TLS
terminator (**Caddy** with its internal CA, installed on the server) is the only listener on the
LAN (443; 80 redirects to 443). Each staff device trusts the local root CA once. The server
firewall accepts 443 only from the LAN subnet; no router port forwarding.
HSTS is enabled for the LAN hostname. A separate staff network/VLAN is strongly recommended.
**Rejected:** plain HTTP on the LAN; Next.js custom HTTPS server (loses framework optimisations,
harder certificate handling).

### ADR-012 — Authorized use-case layer is the only path to data · accepted · 2026-09-29
**Decision:** All reads and writes go through `src/server/usecases/**` functions of the form
`(ctx, input) → DTO`. Each one authorizes (`authorize(ctx, permission, resource)`), applies row
scoping inside the query (e.g. sales → own offers), validates input, runs domain logic, and
maps to a role-safe DTO. Repositories are importable **only** from use cases (enforced by an
ESLint `no-restricted-imports` rule). Server actions, route handlers and server components are
thin callers; their own checks are defence in depth, not the control.

### ADR-013 — Offer documents are immutable snapshots; approval bound to content hash · accepted · 2026-09-29
**Decision:**
- Every offer line stores a full snapshot (code, name, description text, dimensions text, unit,
  option codes + labels + deltas, qty, prices, discounts, line totals, price-source ids).
  Every revision stores client, company, locale, currency, tax mode, VAT, validity, delivery
  terms, texts and totals.
- **Send** freezes the revision: writes `document_json` (the complete render input, versioned
  schema), renders the final PDF from it, stores the PDF file and its SHA-256. Historical
  documents are reproduced from `document_json`/stored PDF only — never from live catalog data.
- `content_hash` = SHA-256 of the canonical client-visible content. An approval is valid only
  while `approval.content_hash == revision.content_hash`. Any material change (anything that
  appears on the document) invalidates approval automatically.
- Approvals never carry over. A revision created from a revision that was approved always
  requires a fresh approval.
- Anything not sent (draft, pending approval) renders only as a **DRAFT-watermarked** PDF.
**Amendment 2026-10-05 (Phase 3 step 2):** send freezes the revision (`content_hash`,
`valid_until`, `sent_at/by`, `document_json` with the client, company and salesperson as sent;
trigger `offer_revisions_frozen`). Until a server-side PDF engine is chosen, the final document is
the print view rendered only from the frozen data (browser "Save as PDF"); storing the PDF file and
its SHA-256 follows with that engine.

### ADR-014 — Stock reservations on offer acceptance · accepted · 2026-09-29
**Decision:** The ledger has two buckets: `on_hand` and `reserved`; available = on_hand −
reserved. Accepting an offer inserts `reserve` movements for stock-tracked items (bundles
expanded into components) at the default reservation location, referencing the offer revision.
Cancelling an accepted offer (owner) inserts `release` movements. Acceptance is never blocked
by insufficient stock — shortfall is shown as backorder. Made-to-order, service and custom lines
create no movements. Future delivery/order workflows add `issue` movements (+ `release`) with
new `source_type` values; no schema change needed.

### ADR-015 — Custom lines require owner approval · superseded by ADR-023 · 2026-09-29
**Decision:** Sales may create custom lines (free text + free price). A revision authored or
changed by sales that contains any custom line requires owner approval (ADR-013 mechanism).
Catalog lines (variants, bundles, services) always use the resolved list price; sales can only
discount them — price overrides are custom lines.
**Rejected:** configurable price floors — needs a floor per service/unit, is gameable via
quantity/description, and adds a second control mechanism. Approval reuses one mechanism.

### ADR-016 — Single source of cost price · accepted · 2026-09-29
**Decision:** Authoritative cost = `supplier_item_costs` (dated, append-only, in the supplier's
currency) for the variant's **preferred** supplier item. There is no `cost` price list.
Purchase-order lines snapshot the unit cost at order time as a historical fact, not as the
authority. Margins are computed only when cost and sale currencies match; otherwise shown as
"not comparable" (ADR-010).

### ADR-017 — Unified sellables with dated price history · superseded by ADR-021 · 2026-09-29
**Decision:** Variants, bundles and services are all `sellables` (one code namespace). Sell
prices live in `price_list_items` per `(price_list, sellable, valid_from)`; option deltas in
`option_prices` per `(price_list, option_value, scope_sellable?, valid_from)`. Rows whose
`valid_from` has passed are immutable; only not-yet-effective rows may be deleted. A missing
option price for a price list means the option is **unavailable** on that list (explicit 0
required). Bundle lines use only bundle-scoped option prices.

### ADR-018 — Clients: individuals and companies · accepted · 2026-09-29
**Decision:** `clients.type` = `individual | company`. Companies carry company name, tax number,
address, country, contact person and default delivery terms (optional Incoterm code + text).
The revision snapshots the client and the delivery terms.

### ADR-019 — Claude API for AI drafts (v2) · accepted · 2026-09-29 · supersedes ADR-007
**Decision:** Official `@anthropic-ai/sdk`, server-side only. Default model `claude-opus-5`;
changing it requires a new ADR. Human review before any AI text is saved or used.
Never sent to the API: cost/margin/supplier data, client names or contact data (offer texts use
placeholders such as `{client_name}` substituted locally after review). Generated text must not
contain commitments (prices, dates, delivery times, discounts, warranties) unless supplied as
input facts. Spend is limited in estimated money per month (setting), reserved before each
call. The actual `response.model` and `stop_reason` are logged.

### ADR-020 — Dependency policy and local version control · accepted · 2026-09-29
**Decision:** Runtime dependencies beyond the ADR-002/ADR-009 baseline need one line in the
Dependencies table below. Dev-only tooling for the baseline needs none. The project uses a
**local git repository** (no hosted remote required); "change summary" replaces "PR" wording.

### ADR-021 — Product identity: internal IDs, source codes preserved · accepted · 2026-09-29 · supersedes ADR-017
**Context:** real catalogs reuse codes across different products and prices, use leading zeros and
words as codes, and have no codes at all for several categories (`product-validation.md` F1–F3).
**Decision:**
- Every product and sellable has an **immutable internal ID** (SQLite `INTEGER PRIMARY KEY
  AUTOINCREMENT`, never reused, never shown as a business code). This is the only identity.
- `source_code` is stored **exactly as printed** (text, leading zeros and spaces kept), is
  **nullable** and **not unique**. A normalized copy exists only for search.
- Every imported catalog fact keeps its source reference (document, edition, page).
- A future human-readable internal code, if wanted, is a **separate** nullable unique field
  (`internal_code`); it never replaces or rewrites `source_code`.
- Product names are not unique; display always pairs name with category, image and code.
- Offer lines snapshot the exact `display_code` shown at that time (may be empty).
- Kept from ADR-017: variants, bundles/sets and services are sellables; dated, append-only price
  history per price list; dated option prices per list with optional sellable scope; missing
  price ⇒ unavailable; bundle lines use only bundle-scoped option prices.

### ADR-022 — Quantity representation · accepted · 2026-09-29 · extends ADR-010
**Decision:** quantities are stored as `qty_milli INTEGER` (1 unit = 1000). Each unit defines
`max_decimals` (0–3); stored values must be multiples of `10^(3 − max_decimals)`. Users never see
scaled integers. Invalid precision is **rejected, never rounded**. Full rules:
`product-model.md § Quantities`.
**Why one fixed scale:** one integer type for every unit keeps SQL sums, comparisons and stock
arithmetic exact and simple; per-row scales or decimal text would need conversions everywhere.
Piece quantities stay simple because the domain API is `Quantity.of(2, "piece")` and the UI shows `2`.

### ADR-023 — Explicit approval; export offers owner-approved · accepted · 2026-09-29 · supersedes ADR-015
**Decision:**
- Approval is always an **explicit, separate command** (`approve`) by an owner, recorded with
  approver, timestamp, revision and content hash. It is never a side effect of saving, sending,
  or of the owner's role. Owners may edit any offer, but their edits invalidate approval exactly
  like anyone else's; the owner then approves explicitly.
- Approval requirement does **not** depend on who edited. Reasons: effective discount above the
  limit, any custom line, export offer, revision based on an approved revision.
- The audit trail records distinct events: `edited`, `submitted_for_approval`, `approved`,
  `approval_rejected`, `approval_invalidated`, `sent`, `accepted`, `rejected` (client declined),
  `cancelled`, plus `created`, `revised`, `superseded`, `discarded`.
- **V1 business rule — export offers:** sales may prepare export offers; only the owner may
  approve them; every export revision requires explicit owner approval regardless of discount.
  **Why (business, not security):** export offers carry project-level volumes and amounts (the
  2026-06-25 export offer totals ~€2.56M), net pricing without VAT, delivery/payment terms and
  production-time commitments that bind the company; the owner decides these in V1.
- Custom lines (free text + free price) are allowed for sales and always require approval
  (price floors rejected, as in ADR-015).

### ADR-024 — Offer sections and commercial terms · proposed · 2026-09-29
**Context:** the real export offer (`product-validation.md` F9) groups lines into sections with a
section quantity, shows per-section unit totals, subtotals per line category, total quantity,
payment method, delivery date, production-time text and signature blocks.
**Proposal:** offers have optional **sections** (title, section quantity, position); a line's
effective quantity = line qty × section qty; lines carry an optional `subtotal_group` label for
category subtotals; revisions carry payment terms, delivery date/lead-time text and signature
block data, all snapshotted. Needs owner confirmation that this format is used for V1 offers.

### ADR-025 — Media library independent of products; immutable originals · accepted · 2026-09-29
**Context:** owner requirement to bulk-ingest the existing image library before products exist.
Sample scan: exact duplicates across product folders, reused file names, EXIF incl. GPS, originals
up to ~33 MP (`media-library.md § Evidence`).
**Decision:**
- Images are **assets** with their own internal IDs, independent of products. Product/variant/set/
  option links are optional, many-to-many, and can be added any time.
- Originals are stored **byte-for-byte**, content-addressed by SHA-256, write-once, read-only;
  nothing ever alters them. Display uses separate, regenerable, metadata-stripped renditions.
- Post-ready images are never auto-altered; every change is a new derived asset needing review.
- Exact duplicates are stored once with every source location recorded; near duplicates are only
  flagged for human review — never merged or deleted automatically.
- Metadata (technical + EXIF/IPTC/XMP) is extracted and kept; location data is owner-only and
  never propagated.
- Bulk ingestion runs as an idempotent, resumable admin job with a batch report; folder names are
  suggestions, not links. Human review queue with append-only decisions. No hard delete in V1.
- Media ingestion does **not** depend on the product-model gate (Phase 1.5); it can be built right
  after Phase 1.
**Supersedes:** the upload rule "re-encode uploads" in the security skill — re-encoding now applies
to renditions only; originals are validated but kept intact.

### ADR-026 — AI image operations (tagging, enhancement) · proposed · 2026-09-29
**Context:** AI enhancement is an optional, secondary operation. ADR-019 limits AI features to two
text features and the Claude API as the only external service. The Claude API can analyse images
(tags, descriptions, quality notes) but does not edit or generate images.
**Proposal:**
- *Tagging/description* via Claude vision: suggestions only, human-accepted; opt-in per ADR;
  client photos and images with location data excluded by default; originals never sent if a
  metadata-free rendition suffices.
- *Enhancement* always produces a derived asset (`proposed` → human accept/reject), never touches
  the original, records tool/operation/parameters. The tool is **undecided (M4)**: a local
  non-AI image tool (allowed today) or a different AI provider/local model (would require
  superseding ADR-001/019).

### ADR-027 — Index existing images in place (referenced originals) · accepted · 2026-09-29 · extends ADR-025
**Context:** owner instruction for Phase 1: the system must support a large existing library and
should index existing files before requiring a full duplicate copy.
**Decision:** each asset has `storage_mode`:
- `referenced` (default for bulk ingestion): the original stays where it is; BertoOS opens it
  **read-only**, records path, size, mtime and SHA-256, and never writes to it. Re-scans detect
  `missing` or `changed` sources; changed content becomes a new asset, the old record stays.
- `managed`: the original is copied into the write-once content-addressed store (read-only file,
  hash-verified). Referenced assets can be promoted to managed later.
**Consequence:** BertoOS cannot guarantee the immutability or backup of referenced originals —
it can only detect changes. Their protection remains with the existing library's storage and
backups until they are promoted to `managed` (M10).

---

### ADR-028 — Phase 2 starts with sofas; real catalog tables · accepted · 2026-09-30
**Context:** the owner asked for a full build of the sofa section and supplied the data
(`BertoOS - Divanet edited.xlsx`, 2026-09-30) plus the rules: every sofa in every fabric; fabric
does not change the price; **leather = 2 × fabric price**; prices include VAT; pieces are sold
separately and a set price equals the sum of its pieces (all filled rows); every set has
3 pieces — 3+3+1 (2 × 3-seater + 1 armchair) or 4+3+1 (owner, 2026-09-30); column order
length × depth × height confirmed. Other categories stay a prototype until their questions close.
**Decision:**
- Tables `products`, `sellables` (variants and sets; variant columns folded in until a category
  needs more), `bundle_components` (qty in thousandths), `price_lists` (`retail_local`, EUR, gross),
  `price_list_items` (dated, append-only; future rows deletable). Triggers: `0004_catalog_invariants`.
- Only the fabric price is stored; leather is derived in `domain/catalog/pricing.ts`.
- Owner changes prices in the app (new dated row, audited); sales read. Data import runs once per
  model (`npm run catalog:import`, same name + kind is skipped, never overwritten).
- Options (legs, firmness), export list, stock and offers are **not** built yet.
**Consequence:** the sofa pages read from the database; the prototype facts for sofas were removed
(presentation only: drawing outline and 360° frames stay in `prototype/catalog-data.ts`).
**Amendment 2026-09-30 (owner):** (1) a model can be **leather only** (`products.leather_only`,
migration 0005): its list price IS the leather price, no × 2, only leather is offered (Hudson L).
(2) The owner's approved sofa list is applied with `npm run catalog:sync` (`syncSofaCatalog`):
new models created, codes/dimensions updated, changed prices added as new dated rows, sofas not in
the list **archived** (never deleted; corners untouched). The owner reviews a change list first.

### ADR-029 — Offers V1: Ciao Berto's offer format, showroom pieces, no warehouse · accepted · 2026-09-30
**Context:** owner answers (offer sheet + a real offer PDF, 2026-09-30; open questions A4, B3,
B5, B7, C3–C14) and the owner's OK on the Phase 3 plan.
**Decision:**
- **No warehouse stock.** Products stand in the showroom as display pieces. A client buys the
  display piece as it is, or orders a new one (also with changes) that the factory produces.
  Accepting an offer marks a bought display piece as sold/reserved; everything else is a factory
  order. The general stock ledger (ADR-005/014) is not built in V1 unless this changes.
- **Export price** = local price ÷ 1.18 (VAT removed), rounded half-up to the cent, derived when
  the line is added (owner, B3). Export offers are zero-rated and always need owner approval (ADR-023).
- **Discounts:** a % per line plus one optional fixed-€ **extra discount** on the total (as on the
  real offer). The effective discount counts both; above **5 %** the owner approves.
- **Groups:** lines carry an optional group label with subtotals (ADR-024 accepted for groups;
  section quantities are not used).
- **Terms on every offer:** VAT 18 %; valid 7 days (an expired offer may still be accepted);
  70 % advance when contracted, 30 % when the product is ready for delivery (or 100 % up front);
  salesperson = the user who made the offer; free designer, delivery-time and notes fields.
- **Numbering:** `OF-YYYY-NNNN`, one counter per year, given when the offer is **sent** (so
  discarded drafts leave no gaps). Old numbers are not continued.
- **Visibility:** sales see all offers; they edit only their own drafts (owner: all).
- The rule values (18 %, 5 %, 7 days, 70 %) are constants in `domain/offers/rules.ts` until the
  owner needs a settings screen; each revision snapshots them.
**Build order:** step 1 clients + draft offers with totals; step 2 approval, send, numbering,
revisions; step 3 the PDF in the current layout and acceptance (display pieces).

### ADR-030 — Doors with handle and hinge options · accepted · 2026-10-01
**Context:** owner door sheet (`BertoOS - Dyert v4.xlsx`, 2026-10-01: 58 doors, sizes, frame
included; PASSION and VENTURA no longer sold), the catalog's handle (001–010) and hinge (H11, H12)
pages, and the owner's rules (A1 for doors).
**Decision:**
- Doors are catalog products (`category = 'door'`), one variant each with its standard size
  (width × height) and list price. `products` was rebuilt for the new category (0008); the
  migration runner switches foreign keys off around migrations and re-verifies them after.
- Handles and hinges are **option values** shared by all doors (`option_values`), with dated,
  append-only `option_prices`; each door's standard handle/hinges are in
  `product_option_defaults`. The standard is included in the door price; another value adds its
  **full** price. A value without a price can only be used when it is the door's standard.
- Size (owner, 2026-10-05): the door price covers a free size — single doors (standard width
  ≤ 100 cm) up to 100 cm wide, 1.5- and 2-leaf doors up to their own width, the height up to the
  door's own height. Above it, every started 10 cm in width or height adds 10 € (ABSTRACT 90×200:
  100×200 = 560 €, 101×200 = 570 €). Smaller than standard = standard price (assumption). The rule lives in
  `lib/shared/door-pricing.ts` so the page and the server price identically.
- Offer lines snapshot the chosen size and options with their prices (`offer_lines.options_json`).
  Export = the whole line ÷ 1.18 (ADR-029).
**Open:** handle prices, each door's standard handle, lock types (WC / without lock), filling,
wall thickness above 30 cm, frame widening — owner to give prices.
**Open:** handle prices, each door's standard handle — owner to give prices.

**Amendment 2026-10-07 (door configurator):** the owner adopted the layout and rules of the
ciaoberto.hu door configurator, keeping BertoOS's own catalogue prices. Seven steps (model with
type filters and price range, colour incl. any RAL and frame colour, size and opening direction,
installation: wall thickness, frame widening and pattern, fanlight; core; hinges; handle and
lock). Each door's kind (single / 1.5 / double / sliding, glass, veneer, entrance, flush, built-in
fanlight) is `products.door_spec_json` (migration 0018). Rules in `lib/shared/door-pricing.ts`,
replacing the +10 € / 10 cm rule and the H11/H12 hinge prices: width over 100 cm per leaf +40 €;
height above the free height +40 €, above 240 cm another +40 € (× 2 for 1.5 / double doors);
concealed hinges included, visible −20 € per hinge (3 per leaf); tubular core +30 €; fanlight =
(catalogue price + size surcharges) × fanlight height ÷ door height; colour, frame, wall, opening,
lock free. **Assumption to confirm:** the free height is 200 cm or the door's own standard height
when taller (e.g. 250 cm models). "Your door" is the catalogue photo redrawn in the browser
(colour, size, side, frame, fanlight) — nothing stored, originals untouched (ADR-025).

**Amendment 2026-10-30 (handles sold separately):** owner list `Dorezat e Dyerve 2222.xlsx`
(17 handles, own photos and prices) replaces the handle option values 001–010, and the owner
decided a handle is **sold separately**: it is a product of its own (`category = 'door'`,
`kind = 'handle'`, migration 0019/0020) with one sellable and dated prices in the normal price
list, applied with `npm run catalog:sync-handles` (handles not in the list are archived). A door
line no longer includes a handle; the configurator adds the picked handle as a second offer line
with the same quantity, both or neither (`addDoorWithHandle`). The old 001–010 option values stay
in the database (history) but are no longer offered. **Open:** the sheet's headers mention 21
black + 13 chrome handles, only 17 rows are listed.

### ADR-031 — Roles, permissions and showroom scope · accepted · 2026-10-05
**Context:** the owner asked for a simple, expandable user hierarchy (Owner, Showroom Manager,
Sales Team, System Admin; Finance later) with showroom scoping, and decided (2026-10-05):
showrooms Prishtina and Vushtrri; sales and managers see all offers of their showroom; only the
owner approves; Manager/Sales roles editable in the UI, Owner locked with every permission; no
"invited" status — users are created in the admin panel and disabled when they leave; during the
test phase the owner (furkan.gjyshinca.b@gmail.com) also holds the technical permissions.
Supersedes the two fixed roles of CLAUDE.md / ADR-008 and C5 (sales: own showroom, not all).
**Decision:**
- `roles` (key, names, `all_permissions` for the locked super role, `scoped`, `locked`) and
  `role_permissions` (role, permission, scope `all | showroom | own`) are data: a new role
  (e.g. Finance Staff) is rows, not a rebuild. The permission **catalogue** stays in code
  (`auth/permissions.ts`), because a permission only exists where the code checks it.
- Users: `role` → roles.key, `status` active | suspended | disabled (never deleted), phone,
  `last_login_at`, `created_by`; showrooms via `user_showrooms`.
- `showrooms` + `clients.showroom_id`, `offers.showroom_id` (an offer belongs to its client's
  showroom). Every query filters through `scopeOf(ctx, permission)`: all / my showrooms / my own.
  Out-of-scope rows answer "not found". Existing data was assigned to Prishtina.
- `authorize(ctx, permission)` stays the only gate; grants are read from the database once per
  request, so permission changes apply immediately. No role names in feature code.
- Privilege escalation guard: a user without `all_permissions` can only manage users of their own
  showrooms whose role grants are a subset of their own, never a super-role user.
- Orders, dashboards, reports and finance permissions are reserved names, built with their ADRs.
**Consequence:** Settings → Users, Roles & Permissions, Showrooms, Audit Log.

### ADR-032 — Payments tracking and invoice records (not accounting) · accepted · 2026-10-05
**Context:** the owner wants to see what each accepted offer has been paid and invoiced, and
decided (2026-10-05): track payments — yes; invoices are **recorded only** (the official invoice
is issued in the accounting program on the PC); costs / margins — not now; reports — yes;
payments are recorded by Sales and Finance with no confirmation step; methods cash, bank
transfer, card (POS). Narrows CLAUDE.md's "invoicing / accounting out of scope".
**Decision:**
- `payments` (offer, amount, method, bank/account for transfers, paid-on date, note, recorded by):
  append-only; a mistake is a **reversal row** (negative amount, `reverses_id`, one per payment).
  Only on offers whose latest revision is accepted; never above the open balance; no future
  dates. Enforced in the use case and by triggers.
- `invoices` (offer, number exactly as in the accounting program, date, amount, note): no
  delete; the only change is **voiding** once with a reason. A number is unique among valid
  records; the invoiced amount never exceeds the offer total.
- Status per accepted offer is derived: unpaid → partly paid → advance paid (≥ the revision's
  advance %) → fully paid. Balance = accepted total − payments.
- Permissions `finance.view`, `finance.payments.record`, `finance.payments.reverse`,
  `finance.invoices.record`, `finance.reports.view` (scope = the offer's showroom / salesperson);
  new data role **Finance** (all showrooms). Every command is audited.
- Reports: sales (accepted offers by acceptance date) per month × showroom and per salesperson,
  payments per month × method, open balances; CSV (UTF-8 BOM, `;`, decimal comma) for Excel.
- Not built (later ADRs): costs / margins, the invoice PDF file, accounting export, refunds as
  money out, reconciliation with bank statements.
**Consequence:** "Financat" menu (list + reports), payments and invoices box on accepted offers.

### ADR-033 — Catalog document and server-side PDFs (headless browser) · accepted · 2026-10-20
**Context:** the owner wants staff to pick products and get a catalog document (photos, details,
dimensions, optionally prices), with a direct "Download PDF" next to "Print" (owner, 2026-10-20).
The PDF engine was still open (Dependencies table).
**Decision:**
- Catalog document: staff only (staff notes included), nothing stored; the selection travels in
  the URL as category/slug. Editorial A4 layout: cover, contents, a two-page divider per category,
  a two-page spread per product. Prices = current local list, VAT included; sofas fabric + leather.
- **PDF engine = the HTML print page rendered by a headless browser** via `playwright-core`
  (no bundled browser): on Windows the installed Microsoft Edge (`PDF_BROWSER_CHANNEL=msedge`),
  on a Linux server Chromium. The server opens only its own local address (`PDF_RENDER_URL`) with
  the requesting user's session cookie, so the page authorizes exactly as for the user. One render
  at a time. Fonts are the app's own (ë/ç render as on screen).
- The same engine can later produce offer PDFs (today: browser print).
**Rejected:** a PDF drawing library (second layout to maintain, font embedding by hand); print
dialog only (owner wants a direct download).

### ADR-034 — Public demo instance for prospective customers · proposed · 2026-10-26
**Context:** the owner wants to present BertoOS to other businesses (to sell it as a service) on
a link that works while the Ciao Berto PC is off (owner, 2026-10-26). ADR-001/006 keep Ciao
Berto's own instance local and never public; they stay unchanged.
**Decision:**
- A **separate demo instance** on a cloud VM (Oracle Cloud Always Free, Ubuntu, ARM) at
  `demo.boldetik.com` (owner's domain, DNS at Spaceship). Caddy with a public Let's Encrypt
  certificate; Next.js on 127.0.0.1 only; firewall 80/443 + SSH (key only).
- **No Ciao Berto business data**: no real clients, offers, payments, users, supplier costs or
  backups of the live database ever go there. Demo data are generated by a script; demo accounts
  with published demo passwords; the database is **reset every night**.
- Catalog content (products, sell prices, photos) only as far as the owner allows (open question).
- AI features off in the demo (no Claude API key on the demo server).
- Same code as the showroom; no fork.
**Open:** whether Ciao Berto's photos and products may appear; selling to other businesses
needs branding from settings (name, logo, company data, banks) and a tenancy decision — own ADR.
**Rejected:** exposing the Ciao Berto instance (ADR-006); free PaaS without persistent disk
(Render/Railway/Vercel: database and photos lost on restart); a hosted database (rewrite).
**Tenancy and branding:** see ADR-035.

### ADR-035 — BOLD OS: one install per company (white-label for furniture businesses) · accepted · 2026-11-16 · answers ADR-034 "tenancy"
**Context:** the owner wants other furniture/interiors companies to run BertoOS with the same
structure (owner, 2026-11-16: "own copy each", "furniture/interiors"). Today Ciao Berto's identity
is code: `src/server/domain/offers/company.ts` (legal data, banks), logo/wordmark SVG paths,
print pages, i18n strings, `layout.tsx` metadata (16 files, 39 places on 2026-11-16).
**Decision:**
- **One codebase, one install per company**: its own PC/server on its own LAN, own SQLite
  database, media, backups and Claude API key. No multi-tenancy; ADR-001/006/011 apply to every
  install unchanged. No fork per company: all installs run the same tagged release.
- **Company identity is data, not code**: name, legal name, NUI/VAT no., addresses, phone, e-mail,
  web, banks and export banks (IBAN/SWIFT), logo (SVG/PNG upload), accent colour, offer remark
  and signature labels. One `company_settings` record, edited by the owner in Settings, seeded
  for Ciao Berto from today's `COMPANY` constants. Every sent offer snapshots it (ADR-013), so a
  settings change never alters a sent offer.
- Showrooms, roles, price lists, currency, VAT and languages are already per-install data
  (ADR-010, ADR-031); they stay as they are.
- **Product modules** (sofas, doors + handles/hinges, dining tables + chairs, bedrooms) stay in
  the core and are switched on per install by which categories exist. Ciao Berto's product data
  (seed JSON, imports, photos, price-tag figures) never ships to another company's install.
- Ciao Berto remains the reference install: owner answers and validation evidence in `docs/`
  stay as they are until a second company starts; then its facts get their own file.
- **Names (owner, 2026-11-16):** the product sold to other companies is **BOLD OS**; Ciao Berto's
  install keeps the name **BertoOS**. The product name is a per-install setting, not code.
- **Login screen and app shell show the buying company's brand** (its logo and name), because the
  system becomes part of that business (owner, 2026-11-16).
- **We install it and train their staff** (owner, 2026-11-16): installation on the company's PC,
  LAN HTTPS, branding, catalog import and staff training are done by us.
- **A BOLD OS sample install** with a fictional furniture company and generated data, identical
  in features to BertoOS, is used to show the product (owner, 2026-11-16; runs as ADR-034's demo).
**Open:** price/licence — recommendation given to the owner 2026-11-16 (one-time setup + monthly
fee per install), not decided.
**Rejected:** one shared multi-company server (breaks ADR-001/006; tenant scoping in every
query); a fork per company (fixes diverge).
**Implemented 2026-11-17:** `company_settings` (migration 0021), Settings → Company
(`company.manage`), login/app shell/page title/accent/offer and catalog PDFs from settings; Ciao
Berto's values and logos in `scripts/seed/ciao-berto/` (`npm run company:set`); BOLD OS sample in
`scripts/sample/` (`npm run sample:setup`, `sample:dev` on port 3200). Tests: integration
(defaults, owner-only, logo sniffing, sent offer keeps its company).
**Still Ciao Berto-specific (follow-ups before a second company goes live):** dining tables,
bedrooms and the other prototype categories are code (`src/server/prototype/catalog-data.ts`,
matched to Ciao Berto photo folders), so other installs show only sofas and doors; the sofa and
catalog info banners quote Ciao Berto's sources; leather = 2 × fabric (ADR-028) is Ciao Berto's
rule, applied to every install.

## Dependencies (runtime, beyond baseline)

| Dependency | Why | Alternative rejected |
|---|---|---|
| Caddy (system service) | LAN HTTPS with internal CA (ADR-011) | Next custom HTTPS server |
| `@anthropic-ai/sdk` | Claude API (ADR-019) | raw fetch |
| `playwright-core` + installed Edge/Chromium | server-side PDFs from the print pages (ADR-033) | PDF drawing library (pdfkit/react-pdf) |
| `sharp` | decode/validate images, renditions, fingerprints; never writes originals | jimp (slow, fewer formats) |
| `exifr` | EXIF/IPTC/XMP/GPS extraction (read-only) | sharp raw EXIF buffer (no parser) |
| `@node-rs/argon2` | argon2id password hashing, prebuilt binaries (ADR-008) | `argon2` (needs node-gyp), bcrypt |
| Backup encryption — Node `crypto` (AES-256-GCM), no dependency | encrypted backups | external tools |
| `server-only` | build-time guard that server modules never reach the browser | convention only |

---

## Open questions (owner must answer — do not guess)

Answered 2026-09-29: stock on acceptance (ADR-014), custom lines (ADR-015 → ADR-023), network
(ADR-011), service lines, decimal quantities (ADR-010/022), company clients (ADR-018), approvals
(ADR-013/023), cost source (ADR-016), option/bundle pricing and identity (ADR-021), currency
(ADR-010), client access (ADR-006), duplicate codes (ADR-021 — allowed, not cleaned up).

`(was Qn)` = number in the previous list. **Blocks** = earliest phase that cannot start without it.

### A. BLOCKERS — must be resolved before database schema design

| ID | Question | Blocks | Evidence |
|---|---|---|---|
| ~~A0~~ | **RESOLVED 2026-09-29:** Drizzle ORM remains the ORM for BertoOS V1. Do not switch to Prisma. (ADR-002 confirmed) | — | ADR-002 |
| A1 | Per category: which choices are **options** (price delta, same item) vs **variants** (own code/SKU/stock)? Are corner **modules** priced and combinable individually? (was Q7) **Doors answered 2026-10-01 (owner):** every door has a standard handle and standard hinges included in its price; handles and hinges each have their own price; choosing a different one = door price + the **full** price of the new handle/hinge (the standard is not deducted). Data: `BertoOS - Dyert v2.xlsx`. | **Phase 2** | validation F4, F5 |
| A2 | How are kitchens priced — showroom kitchens and project kitchens (per configuration, per metre, per module, per project type)? (was Q2) | **Phase 2** | F8 |
| A3 | Where do prices come from for categories whose catalogs print none (sofas, beds/bedrooms, dining, coffee tables, armchairs)? Per piece, per set, or both? What changes the price (fabric group, size, top material, legs)? **Partly answered 2026-09-29 (owner):** sofa prices come from the showroom price tags; every sofa can be ordered in every fabric; fabric does **not** change the price, **leather does**. **2026-09-30 (owner):** leather price = **2 × the fabric price** (e.g. Astana set €3,180 → €6,360; replaces the +50% stated earlier the same day). Still open: per piece vs per set, other categories. **Bedrooms answered 2026-12-08 (owner, `1)Katallogu i Dhomave.xlsx`, 35 bedrooms):** prices are VAT-inclusive; sold as sets and as pieces; the bed price includes the Almero mattress (Magniflex is extra); Casone with Magniflex = +€946 over Almero; Twin is sold only as a set (€1,272); pieces at €0 or without a price are not part of that set. **Coffee tables answered 2026-12-17 (owner, `Tavolina Mesi Qmime Vendore.pdf`, 20 tables):** one local price and code per table; no dimensions printed; Era Walnut and Era Oak share code 9909. | **Phase 2** | F6 |
| A4 | Offer structure for V1: sections with section quantity, subtotal groups, payment/delivery/lead-time fields, signature blocks (ADR-024)? **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** groups with subtotals yes; payment terms, delivery date/lead time (e.g. "4-5 javë") and two signature blocks (Berto Sh.p.k / Blerësi) yes. The real offer also has: client, phone, address, building (Objekti), floor/lift (Kati), client VAT no., e-mail, salesperson, designer, payment method, per-line % discount, extra discount, advance (Avansi), remaining to pay, free notes (Sqarime) and a fixed remark (Vërejtje). | Phase 3 | F9  |

### B. DATA VALIDATION — answered by inspecting real Ciao Berto products/catalogs (round 2)

| ID | Question | Needed by |
|---|---|---|
| B1 | Fill every UNKNOWN in `product-validation.md` for the 15 dataset products | **Phase 2** |
| B2 | Meaning of colliding / near-identical codes: `023`, `1100`, `050`, `4661`, `9187`, `9227`; are `0049` / `00049` / `049` the same door? (was Q8, reframed) | **Phase 2** (import) |
| B3 | Confirm local prices are VAT-inclusive at 18% and export prices are net (observed export = local ÷ 1.18); when the two lists disagree, which one is right? (was Q1, part) **Partly answered 2026-09-29 (owner):** showroom price tags are **VAT-inclusive**. Still open: rate 18%, export = net, which list wins. | **Phase 2** (import) |
| B4 | Dimension conventions per category (axis order of `76x90x175`, sofa W/H only, corner `290x290`) | **Phase 2** |
| B5 | Stock behaviour per category: stocked, made to order, display pieces (was Q6, part) **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** Ciao Berto keeps **no warehouse stock**. Products stand in the showroom as display pieces; a client either buys the display piece as it is, or orders a new one (or one with changes) that the factory produces. | Phase 3  |
| B6 | Sources not yet inspected: Magniflex, TV units, kids bedrooms, `Katallogu.pdf`, bedroom price source | **Phase 2** |
| B7 | What does the existing offer number `REG - 7515 - 4` encode (sequence, revision)? **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** not needed — the owner starts a new numbering (see C12). | Phase 3  |
| M1 | Where is the full image library, how many files, how large? Which folders count as "the library"? | **Phase 1.6** |
| M3 | Which file formats exist (JPEG/PNG only, or also WebP, TIFF, HEIC, RAW, PSD, video)? | **Phase 1.6** |

### C. V1 BUSINESS DECISIONS — resolve before the relevant phase

| ID | Question | Before |
|---|---|---|
| C1 | Staff Wi-Fi/VLAN separate from guest Wi-Fi? (was Q15) | Phase 1 |
| C2 | Off-site backup: who rotates the drive, how often? (was Q13) | Phase 1 |
| C3 | VAT rate(s) setting and export VAT wording on documents (was Q1, part) **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** VAT 18%. Export offer prints "Ofertë exporti" with a "Çmimi për export" column. | Phase 3  |
| C4 | Sales discount limit value (was Q3) **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** 5% — above it (all discounts together, incl. the extra € discount) needs owner approval. | Phase 3  |
| C5 | Can sales see other salespeople's offers? Default: own only (was Q4) **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** yes, sales see all offers (changes the default; permissions.md changes when Phase 3 is built). | Phase 3  |
| C6 | Default validity days; may an expired offer be accepted? Default: no (was Q5) **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** 7 days; an expired offer may still be accepted. | Phase 3  |
| C7 | Stock locations and default reservation location (was Q6, part) **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** only the showroom (display pieces); accepting an offer for a display piece reserves that piece, everything else is a factory order. | Phase 3  |
| C8 | Discontinued items with stock in new offers? Default: no (was Q9) **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** yes. | Phase 3  |
| C9 | Fixed-amount discounts, or percentages only? Default: percentages (was Q10) **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** percent per line, plus one optional fixed-€ "Extra zbritje" on the total (as on the real offer). | Phase 3  |
| C10 | Company legal details, bank accounts, standard terms text (was Q14) **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** Berto SH.P.K; phones and 7 bank accounts (IBAN, 2 with SWIFT for export) and the standard terms text (70% advance / 30% before delivery or 100%; validity 7 days; Vërejtje) as on the real offer. Printed (owner 2026-09-30, from the owner's document design): NUI 810690372 / Nr. TVSH 330040543, tel. 045 196 196 / 049 999 908, info@ciaoberto.com, www.ciaoberto.com, Fshati Begaj, 42000, Vushtrri; head quarter Km 2, Prishtinë - Mitrovicë. Advance: 70% when the offer is contracted, 30% when the product is ready for delivery to the client's address (or 100% up front). Salesperson on the offer = the name of the user who made it. | Phase 3  |
| C11 | Export offers: currencies other than EUR? Incoterms required? (was Q16) **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** EUR only; no Incoterms. | Phase 3  |
| C12 | Continue the existing offer numbering or start `OF-YYYY-NNNN`? **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** start new, simple `OF-YYYY-NNNN` (one counter per year). | Phase 3  |
| C13 | Offer attachments (e.g. material specification annex) in V1? **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** yes, attachments needed. | Phase 3  |
| C14 | Retention period for offers and client data; anonymisation scope (was Q11) **Answered 2026-09-30 (owner, offer sheet + real offer PDF):** 2 years. | Phase 3  |
| C15 | Monthly AI budget in EUR; confirm `claude-opus-5` (was Q12) | Phase 5 |
| M2 | How is "post-ready" recognised today (folder, file name, person)? Default: every ingested image `unknown` until a person marks it | Phase 1.6 |
| M4 | AI enhancement: which operations, and which tool — local non-AI tool, or another AI provider (requires superseding ADR-001/019)? | Phase 5 |
| M5 | May images be sent to the Claude API for tagging/descriptions? Which categories are excluded? | Phase 5 |
| M6 | Who may ingest, review and link images — owner only, or a new "content" role? Default: owner only | Phase 1.6 |
| M7 | Rights and consent: client photos (`Foto nga Klienti`), photographer/renders copyright — may they be used in offers/catalogs? Default: ingest, but `do_not_use` for client photos until confirmed | Phase 1.6 |
| M8 | Near-duplicate handling: which version is preferred by default (largest, newest, post-ready)? Default: none — person decides | Phase 1.6 |
| M9 | Server disk capacity for originals + renditions + backups | Phase 1 |
| M10 | Referenced originals (ADR-027): who backs up the existing library? Should post-ready images be promoted to the managed store? | Phase 2 |

### D. FUTURE — intentionally deferred (each needs its own ADR)

D1 client online access (ADR-006 future option) · D2 currency conversion · D3 delivery/order
workflow with `issue` movements · D4 internal human-readable codes (ADR-021) · D5 kitchen/corner
configurator engine (only if A1/A2 require it) · D6 owner dashboards and accounting export.

**Phase 2 is blocked by: A1, A2, A3, B1, B2, B3, B4, B6.** Answers are collected with
`business-data-interview.md`.
**Phase 1.6 (media library) is blocked by: M1, M3** (M2, M6, M7, M8 have safe defaults).
