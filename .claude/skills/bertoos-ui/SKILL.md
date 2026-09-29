---
name: bertoos-ui
description: Use when building or changing BertoOS screens, React components, forms, tables, navigation, offer builder, approval screens, quantity/money inputs, i18n (UI sq/en, documents sq/en/de), or the look of offer/catalog PDFs including the DRAFT watermark.
---

# BertoOS UI

## Responsibilities
- Pages `src/app/[locale]/**`, components `src/components/**`, i18n dictionaries, PDF templates' look.

## Rules
1. **Server Components by default**; `"use client"` only for interactivity. Server components get
   data only from **query use cases** with the request `ctx`; client components receive DTOs as props.
2. Never import repositories, domain internals or anything secret into UI files.
3. **No hard-coded user-facing text.** UI strings in `src/i18n/ui/{sq,en}.json` (`sq` default,
   complete); document strings in `src/i18n/documents/{sq,en,de}.json`. Unit labels via i18n.
4. Money displayed via `formatMoney({amount_minor, currency}, locale)` — e.g. `1.250,00 €`.
   Never compute totals in the browser; show server totals.
5. Quantity inputs accept the locale decimal separator (`2,5`), respect the unit's `max_decimals`,
   and are parsed with `lib/shared/quantity.ts`. Display unit next to every quantity.
6. Dimensions from snapshot/`dimensions_text`; dates `dd.MM.yyyy` in the Kosovo time zone.
7. Forms use the shared Zod schema client-side; the server re-validates in the use case.
   Stale `version` → show "changed by someone else, reload".
8. Hide actions without permission — UX only; the use case still enforces.
9. Owner-only data (cost, margin, supplier, export list browsing) appears only in owner-only
   routes/components; never passed down "just in case".
10. Tailwind + primitives in `src/components/ui`. No second UI framework, no external fonts/CDNs
    (CSP self-only).

## Offer builder specifics
- Show line kind (catalog / service / custom), unit, price source, and "price changed" badge with
  **Refresh prices**.
- Show approval state (`not_required | required | pending | approved | rejected`), its reasons,
  and who approved/rejected which revision when; **Approve** is a separate owner button with
  confirmation, never combined with Save or Send; disable **Send** unless allowed; explain why.
- Code search can return several items with the same `source_code`: always show name, category,
  image and price to disambiguate; never assume a code is unique. Show codes exactly as printed.
- Client form switches fields by type (individual / company incl. tax number, contact person,
  delivery terms).
- Historical revisions are read-only views of the snapshot.

## Media library screens
- Library grid with search/filters (`media-library.md § Search`), always showing renditions only.
- Review queue: new assets, near-duplicate pairs side by side (dimensions, size, dates, sources),
  sensitive-metadata flag, suggested links from folder hints (confirm per item, never bulk-auto).
- Usage status is set explicitly by a person; AI suggestions (if ADR-026) are visibly marked and
  need acceptance. No screen offers "edit original"; enhancement creates a new derived asset.

## Documents (PDF)
- Final PDF look: brand header, company legal details, client block, lines with code, name, options,
  dimensions, qty + unit, unit price, discount, line total; totals and VAT breakdown; terms.
- **DRAFT rendering:** diagonal "DRAFT" watermark on every page, localized "not a valid offer"
  note, no signature/acceptance block, file name suffixed `-DRAFT`.
- Fonts embedded and must render ë, ç, ä, ö, ü, ß.

## Design direction
- Ciao Berto brand: calm, premium, Italian-design feel; product photography first; reuse brand
  fonts/colors once provided.
- Staff use desktop and tablet: touch targets ≥ 44px, fast search by name or code, builder usable
  with a client watching (no cost data ever visible on sales screens).

## Accessibility
Semantic HTML, labelled inputs, keyboard-navigable dialogs, visible focus, AA contrast, alt text.

## Done checklist
- [ ] Data via query use cases only; no owner-only data on sales screens
- [ ] All strings in dictionaries (ui sq/en; documents sq/en/de)
- [ ] Decimal quantities + units correct; money formatted with currency
- [ ] DRAFT watermark on every non-final render; tablet-friendly; accessible
