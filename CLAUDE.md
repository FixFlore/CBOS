# BertoOS — Project Instructions

BertoOS is the internal operating system for **Ciao Berto** ("Italian Design with Balkan Heart"),
a furniture company selling doors, kitchens, sofas & corner sofas, bedrooms, kids bedrooms,
dining tables, chairs, coffee tables, armchairs, TV units and partner brands (e.g. Magniflex).

## What BertoOS does (scope V1)

1. **Catalog & pricing** — products, variants, bundles, services, options, dimensions, images;
   dated sell-price history per price list (local retail, export); owner-only supplier costs.
2. **Offers ("Oferta")** — sales build offers from catalog items, services and approved custom
   lines, with decimal quantities and discounts; owner approval where required; immutable sent
   revisions; final PDF (DRAFT watermark before that). Clients receive the PDF.
3. **Inventory & suppliers** — stock ledger per variant × location with reservations created on
   offer acceptance; suppliers, costs, purchase orders, receiving.
4. **AI assistance** — Claude API drafts product descriptions and offer cover texts; a human
   always reviews before use.
5. **Media library** — bulk ingestion of the existing image library before products exist;
   images independent of products, optional product links, duplicate detection, metadata,
   search, human review; optional AI operations as derived images (ADR-025/026).

6. **Finance** — payments on accepted offers (append-only, reversals), invoice *records* (the
   official invoice comes from the accounting program), balances and reports (ADR-032).

Out of scope for V1: delivery/installation scheduling, orders, issuing invoices, accounting, payroll,
e-commerce, any public/client-facing web access, currency conversion. Each needs a new ADR.

## Users

Roles are **data** (ADR-031): `roles` + `role_permissions` (scope all / showroom / own); users are
assigned showrooms (Prishtina, Vushtrri). Feature code checks permissions, never role names.

| Role | Who | Summary |
|---|---|---|
| `owner` | Owner (locked, all permissions) | Everything, incl. technical settings during the test phase |
| `showroom_manager` | Manages assigned showrooms | Their showrooms' customers, offers, sales users, audit |
| `sales` | Showroom sales staff | Catalog, prices, whole showroom's customers/offers; edits own |
| `finance` | Finance staff (all showrooms) | Payments, invoice records, reports; reads offers |
| `system_admin` | Technical administration | No business access (no permissions seeded yet) |
| client | External customer | **No app access in V1** — receives the final offer PDF |

Full matrix: `docs/permissions.md` (editable in Settings → Roles & permissions).

## Non-negotiable constraints

- **Local-first, no cloud infrastructure** (ADR-001). No Supabase, Firebase, hosted DBs, cloud
  storage, SaaS backends. Only external service: the Claude API, server-side (ADR-019).
- **Never exposed to the public internet; HTTPS on the LAN** via local TLS (ADR-006, ADR-011).
- **Stack:** Next.js App Router + TypeScript strict + SQLite (Drizzle, `better-sqlite3`) + Zod (ADR-002).
- **Money = integer minor units + currency.** No floats, no silent currency conversion.
  Quantities in thousandths with per-unit decimals (ADR-010).
- **All data access goes through the authorized use-case layer** (ADR-012).
- **Cost prices, margins and supplier data are owner-only** — never in sales DTOs, sales screens,
  PDFs, AI prompts, or application logs.
- **Sent offer revisions are immutable snapshots**; approvals are bound to content and never
  carry over; unapproved/draft documents are always watermarked DRAFT (ADR-013).
- **Price and cost history is never overwritten** (ADR-016, ADR-021).
- **Identity = immutable internal IDs.** Ciao Berto source codes are kept exactly as printed,
  may be missing and may repeat; they are never used as keys or "cleaned up" (ADR-021).
- **Approval is always an explicit owner command** bound to the content hash; no role, save or
  send implies it. Export offers always need owner approval (ADR-023).
- **No catalog/pricing schema before the product-model validation gate closes**
  (`docs/product-validation.md`, roadmap Phase 1.5). Model real Ciao Berto behaviour; write
  UNKNOWN instead of guessing.
- **Stock changes only via ledger movements** (ADR-005, ADR-014).
- **Image originals are immutable** — stored byte-for-byte, never re-encoded, cropped, stripped
  or overwritten; any change is a new derived asset needing human review (ADR-025).
- **AI output is a draft** — never auto-saved, auto-sent or auto-published (ADR-019).
- **Languages:** UI `sq` (default) + `en`; product content and documents `sq`, `en`, `de`.
  No hard-coded user-facing strings.
- No MCP servers, SaaS, telemetry or analytics without an accepted ADR. Runtime dependencies
  follow ADR-020.

## Where knowledge lives

| Topic | Source of truth | Skill that applies it |
|---|---|---|
| Topology, layers, HTTP security, operations | `docs/architecture.md` | `bertoos-architecture` |
| Tables, invariants, migrations, backups | `docs/database.md` | `bertoos-database` |
| Catalog, pricing, offers, approval, stock rules | `docs/product-model.md` | `bertoos-products` |
| Evidence from real products (validation) | `docs/product-validation.md` | `bertoos-products` |
| Business questionnaire for Ciao Berto (round 2) | `docs/business-data-interview.md` | — |
| Pre-implementation decision snapshot | `docs/validation-report.md` | — |
| Roles & access | `docs/permissions.md` | `bertoos-security` |
| Image library rules | `docs/media-library.md` | `bertoos-database`, `bertoos-security`, `bertoos-ui` |
| Screens, i18n, design | skill itself | `bertoos-ui` |
| Tests & quality gates | skill itself | `bertoos-testing` |
| Claude API features | ADR-019 + skill | `bertoos-ai` |
| Phases | `docs/roadmap.md` | — |
| Decisions, dependencies, open questions | `docs/decisions.md` | — |

### Conflict resolution order

If two instructions disagree, the higher one wins, and the lower one is fixed in the same change:

1. This `CLAUDE.md`
2. Accepted ADRs in `docs/decisions.md`
3. The other `docs/*.md` files (facts)
4. `.claude/skills/*/SKILL.md` (how-to)

Skills **reference** doc sections instead of restating facts, so they cannot drift.

## Commands and status

Current status: Phase 1 foundation + image library foundation (see `docs/roadmap.md`).
Setup, commands and quality gates: `README.md` (`npm run typecheck`, `lint`, `test`, `build`,
`test:e2e`). Server-only scripts run with `tsx --conditions=react-server` (already in package.json).

## Working agreement for Claude

- Read the relevant skills before touching an area; most changes touch several.
- Changing a fact (schema, role, price rule) → update the matching `docs/` file in the same change.
- Significant or irreversible choices → ADR first (`proposed`), owner agreement → `accepted`.
- Business rule unclear? Check the open questions in `docs/decisions.md`; use the stated default
  or **ask** — never invent.
- Follow `docs/roadmap.md` order; do not start a phase whose prerequisites are unanswered.
- Before saying "done": run the quality gates and report real results, including failures.
