# Product Model Validation (pre-Phase-2)

Status: **round 1 complete (desk analysis of source documents), round 2 pending (owner interview)**.
Date: 2026-09-29. The final database schema must not be designed until round 2 closes the
blockers in `decisions.md § Open questions — A`.

Rule for this file: record only what a source shows. Anything a source does not answer is
**UNKNOWN**. Interpretations are marked *(inference)*.

## Sources inspected

| Ref | File | What it is |
|---|---|---|
| S-SOFA1 | `Desktop/Produkts/Sofa/Sofa Price LIST.pdf` (12 p.) | Sofa & corner catalog — says "DIMENSIONES & PRICE" but **prints no prices** |
| S-SOFA2 | `Desktop/Produkts/Productlist/Sofa and corner.pdf` (13 p.) | Another edition of the same; different corner page |
| S-PETRA | `Desktop/Produkts/Sofa/Petra info.pdf` (2 p.) | Product info sheet (Albanian): construction, materials, modules |
| S-NILA | `Desktop/Produkts/Sofa/infogram per garnitura Nila copy.pdf` | Product info sheet, same template |
| S-BED | `Desktop/Produkts/Bedroom/Bed.pdf` (9 p.) | Bedroom catalog, dimensions per piece, almost no prices |
| S-KIT | `Desktop/Produkts/Productlist/KItchen.pdf` (10 p.) | Kitchen catalog: option palettes only, no codes/prices/dimensions |
| S-DOOR-L | `Desktop/Ciao Berto/Dyer/Me qmime.pdf` = `Desktop/Qmimet Vendore_.pdf` | Door catalog **with local prices** |
| S-DOOR-E | `Desktop/Ciao Berto/Dyer/Per Export.pdf`, `Desktop/Per export_.pdf` | Same catalog **with export prices** |
| S-DOOR-T | `Documents/ViberDownloads/Qmime Per dyer te dhomave.pdf` | Showroom price tags for 3 doors (materials + size + price) |
| S-WARD | `Documents/ViberDownloads/Dollap Suite Qmimi.pdf` | Showroom price tag, wardrobe |
| S-CHAIR | `Desktop/Produkts/Productlist/Chairs Price List copyy.pdf` | Chairs with prices, no codes |
| S-DINE | `Desktop/Produkts/Productlist/Dining Table  Finale.pdf` | Dining tables: dimensions + top materials, no prices |
| S-COFFEE | `Desktop/Produkts/Productlist/Coffee Table.pdf`, `Armchair.pdf` | Photos + names only |
| S-OFFER | `Documents/CiaoBerto Oferta Total.pdf` | Real export project offer, 2026-06-25 |
| S-SPEC | `Documents/CiaoBerto Oferta Total (description).pdf` | Material specification annex of that offer |

Excluded (not Ciao Berto): `Per Spitalin Amerikan.pdf`, `Katallogu me qmime.pdf` (toy cars),
`Product 97441.pdf`, `Ofertë - Sasi.pdf` (motor oil).
Not inspected: Magniflex material, `Katallogu.pdf`, `Prezentimi*`, TV units, kids bedrooms.
Personal data present in S-OFFER (names, phones) is intentionally not copied here.

## Dataset

Fields: source code · internal identity · category · variant · module · component · option ·
material · fabric · finish · color · dimensions (exactly as printed) · unit · price · price
dependency · stock behavior · option changes price? · option creates different SKU? ·
made-to-order/stocked.

"Internal identity" is what BertoOS would assign (ADR-021): a new immutable ID per sellable; none
exists in the sources.

### Sofas

| Field | ASTANA (set 4+3+1) | DENVER (set 3+3+1) | PETRA (corner) |
|---|---|---|---|
| Source code | 4 SEAT `30288`, 3 SEAT `30289`, ARMCHAIR `30290`; set: **none** | 3 SEAT WITH STAMP `9224`, 3 SEAT WITHOUT STAMP `9222`, ARMCHAIR `9227`; set: none | `9187` — **same code also printed for HUDSON corner** (S-SOFA2 p.13) |
| Internal identity | 3 sellables + 1 set (to assign) | 3 sellables + set | 1 sellable (to assign); HUDSON separate |
| Category | Sofa | Sofa | Sofa / corner ("Kënd") |
| Variant | seat count (4/3/armchair) | 3-seat **with / without stamp** (tufting) have different codes | UNKNOWN (orientation L/R not stated) |
| Module | UNKNOWN | UNKNOWN | Standard modules drawn: 115 (corner), 80, 80, 80 + 175 (chaise), 25 (arm) — sheet text says "standard modules of corner **Nila**" *(copy error in source)* |
| Component | pieces of the set | pieces of the set | UNKNOWN whether modules are sold/priced separately |
| Option | UNKNOWN | UNKNOWN | seat foam soft / medium / hard; legs |
| Material | UNKNOWN | UNKNOWN | beech structure, elastic straps, ecological foam + Lijo cotton, memory foam back |
| Fabric | UNKNOWN | UNKNOWN | fabric ✓, plush ✓, microfiber ✓, eco-leather ✗ (not produced) |
| Finish | UNKNOWN | UNKNOWN | legs: standard 17 cm beech, walnut or oak colour; sheet also shows metal chrome/black *(availability for Petra UNKNOWN)* |
| Color | "all materials multi-colour" (no list) | UNKNOWN | "all materials multi-colour" |
| Dimensions | W330 H100 / W245 H100 / W110 H100 | W245 H95 / W245 H100 / W80 H85 | `290x290` (no depth/height) |
| Unit | piece | piece | piece |
| Price | **none printed** | none printed | none printed |
| Price dependency | UNKNOWN | UNKNOWN (stamp version has own code → possibly own price) | UNKNOWN (fabric? modules? foam?) |
| Stock behavior | UNKNOWN | UNKNOWN | UNKNOWN |
| Option changes price? | UNKNOWN | — | UNKNOWN |
| Option → different SKU? | — | **yes for stamp** (different code) | UNKNOWN |
| MTO / stocked | UNKNOWN | UNKNOWN | UNKNOWN |

Also observed: `9227` is printed as the armchair code of both DENVER (p.8) and **NILA** (p.6).
Verified 2026-09-29 by text position (heading → codes → sizes); the earlier "ORANGE" reading was a
text-ordering error. Same method, S-SOFA1 p.5–6 (W × H cm): CALVARO F21160 250×103, F21161 115×103
(set printed 4+3+1, pieces labelled 3 SEAT); HUDSON L 250×103, 115×103, no codes (identical to
CALVARO — confirm); MILANO F21136 290×100, 9549 240×100, 9871 120×100; NILA F21126 240×100, 9227
100×90; ORANGE 9190 248×110, 9189 72×100. NILA corner `F21109`: no overall size (S-NILA). CORNER `4661` is printed for **MARTA** (325x295x90) in S-SOFA1 and for
**CRAFT** (325x350x90) in S-SOFA2. In 3+3+1 sets the 3-seat code is printed twice (two units).

### Beds / bedrooms

| Field | UMBRA (bedroom) | BERTO (bedroom) | TOWER (×2) |
|---|---|---|---|
| Source code | none | none | none |
| Internal identity | set + pieces (to assign) | set + pieces | **two different beds share the name TOWER** (S-BED p.6) |
| Category | Bedroom | Bedroom | Bed / Bedroom |
| Variant / module | UNKNOWN | UNKNOWN | UNKNOWN |
| Component | night stand, bed, dresser, wardrobe | night stand, bed, dresser, wardrobe | bed |
| Option / material / fabric / finish / color | UNKNOWN (photo: tufted headboard) | UNKNOWN | UNKNOWN (photos: tan leather-look; beige fabric with lit headboard) |
| Dimensions | NIGHT STAND 50X60, BED 160X200, DRESSER 50X110, WARDROBE 235X280 | 50X60, 160X200, 45X140, 235X270 | none |
| Unit | piece / set | piece / set | piece |
| Price | `2611€` printed on the photo — **scope UNKNOWN** (bed? whole room?) | none | none |
| Price dependency, stock, options, SKU, MTO | UNKNOWN | UNKNOWN | UNKNOWN |

### Kitchens

| Field | ADORE | WALLNUT | Project kitchen "TYPE A" (S-OFFER) |
|---|---|---|---|
| Source code | none | none | none for the kitchen; annex uses **project component codes** `A-LA-01`, `A-GL-05`, `HW-101`… (S-SPEC) |
| Internal identity | product (to assign) | product | offer section, not a catalog product *(inference)* |
| Category | Kitchen | Kitchen | Kitchen (project) |
| Variant | UNKNOWN | UNKNOWN | kitchen "types" A–F within one offer |
| Module / component | UNKNOWN | UNKNOWN | lines: Core Kitchen · Hardware & Accessories · Worktop & Backsplash |
| Option | colours ×4 (ICRO), marble ×3 (Santamargherita), mechanism (Blum), appliances (Franke) | **same palette as ADORE** | spec per component: HPL / melamine on 18 mm MR MDF, 8 mm glass, Hettich hinges ("approved or equivalent (blum)"), 20 mm Santamargherita worktop, Franke sink |
| Material / finish / color | per palette | per palette | colour codes in spec (e.g. VGE249 NW) |
| Dimensions | none | none | none |
| Unit | UNKNOWN | UNKNOWN | kitchen (qty 123) |
| Price | none | none | per kitchen: 2,360.40 € + 322.19 € + 666.67 € = 3,349.26 € (prices with cents) |
| Price dependency | UNKNOWN | UNKNOWN | per project type; UNKNOWN how derived |
| Stock | UNKNOWN | UNKNOWN | made to order: "10 working days procurement after advance payment, 45 working days production" |
| Option changes price? / new SKU? | UNKNOWN | UNKNOWN | spec says "Included in Price" for every component |

### Doors

| Field | ASPEN | SIMPLE (price tag) | MARINERO |
|---|---|---|---|
| Source code | `021` | `00049` (tag); catalog has `0049` = MONDRIAN 580€ and text shows `049` | `0043` (text also shows `043`) |
| Internal identity | 1 sellable (to assign) | 1 sellable | 1 sellable |
| Category | Door (interior, "DERA") | Door ("DERË DHOME") | Door (double/1.5-leaf) |
| Variant | UNKNOWN | size printed 90x250 | UNKNOWN |
| Module / component | — | frame? UNKNOWN | two leaves (photo) |
| Option | UNKNOWN | UNKNOWN | UNKNOWN |
| Material | UNKNOWN | MDF + glass; outer layer MDF; core full honeycomb with glass and decorative strips | UNKNOWN |
| Fabric | — | — | — |
| Finish / color | white (photo) | Antracid with relief | dark grey (photo) |
| Hardware | UNKNOWN | hinges DE, handles DE (German) | UNKNOWN |
| Dimensions | not printed | `90x250` | not printed |
| Unit | piece | piece | piece |
| Price | local **590€**, export **500€**; listed twice (p.4, p.11), same price | **€520.00** (tag) | local **645€** |
| Price dependency | per code; size/finish dependency UNKNOWN | UNKNOWN whether other sizes exist/cost more | UNKNOWN |
| Stock / MTO | UNKNOWN | UNKNOWN (tag: Kosovo flag, "we produce happiness") | UNKNOWN |
| Option changes price? / new SKU? | UNKNOWN; catalog shows **one finish per code** *(inference: finish belongs to the code)* | same | same |

Verified code collisions in S-DOOR-L: `023` CLASSIC 390€ vs CLASSIC 2 490€; `1100` INFINITE 430€ vs
EXCLUSIVE 540€; `050` CASA 470€ vs CASA L 520€. Non-numeric codes: `Modeli A` (ENIGMA 660€),
`shiber`, `dere e blinduar`. Other tags: BETA `060` €290.00 90x200 white MDF; CRAFT `016` €480.00
90x200 oak veneer.

**Export vs local (6 doors verified visually):** export = local ÷ 1.18, rounded to whole euro
(440→373, 430→364, 490→415, 660→559, 590→500, 390→331). Text extraction of the rest shows
inconsistencies (one export file prints "70€" where the other prints "707€"; one export price blank).
*(Inference: local prices include 18% VAT and export prices are net, maintained by hand.)*

### Other furniture

| Field | ADORE CHAIR | ASOS dining table | DOLLAP SUITE (wardrobe) |
|---|---|---|---|
| Source code | none | none | `20093` |
| Category | Chair | Dining table | Wardrobe |
| Name collision | **ADORE is also a kitchen** (also RIGA door/chair, OLA sofa/chair, KLEA sofa/armchair/coffee table) | — | — |
| Variant / module / component | UNKNOWN | UNKNOWN | UNKNOWN |
| Option / material | UNKNOWN (photo: bouclé seat, black wood) | top: **MDF / QUARTZ / LAMINAM** | UNKNOWN |
| Dimensions | none | `76x90x175` (axis order not stated; ADA prints `90x160`) | `290x235x60` |
| Unit | piece | piece | piece |
| Price | **188 €** | none | **1125 €** |
| Price dependency | UNKNOWN | UNKNOWN whether top material changes price | UNKNOWN |
| Stock / MTO / SKU | UNKNOWN | UNKNOWN | UNKNOWN |

## Findings (evidence → consequence)

| # | Finding | Consequence for the model |
|---|---|---|
| F1 | Source codes repeat across different products and prices (`023`, `1100`, `050`, `4661`, `9187`), have leading zeros (`00049`, `0049`, `049` are different), may be words (`Modeli A`), and are **missing** for chairs, bedrooms, kitchens, tables | Identity = internal ID. Source code: exact text, nullable, non-unique (ADR-021) |
| F2 | Product names repeat (TOWER ×2) and are reused across categories | Name is not identity; search/display always shows category + image + code |
| F3 | Sofa sets (4+3+1, 3+3+1) have no code; pieces do; set contains the same piece twice | Sets need optional code and component quantities |
| F4 | A design choice (stamp / no stamp) produces a different code | Some "options" are variants — per category, confirmed in round 2 |
| F5 | Corners are drawn as standard modules | Corners may be configurable; module pricing UNKNOWN → blocker |
| F6 | Sofa, bed, kitchen, dining, coffee sources print **no prices**; doors, chairs, wardrobe do | Price source for most categories UNKNOWN → blocker |
| F7 | Export = local ÷ 1.18 (rounded) but hand-maintained with errors | Keep export as its own dated list; import flags deviations from the ratio for review |
| F8 | Kitchen catalog = shared option palettes; real kitchens sold as project "types" with component lines × quantity | Kitchens are configured/project lines, not catalog SKUs (for now) |
| F9 | Real offer has **sections with a section quantity**, per-section unit totals, **category subtotals**, total quantity, prices with cents, payment method, delivery date, production-time text, signature blocks for both parties, number format `REG - 7515 - 4` | Offer model needs sections, subtotal groups, commercial terms fields; numbering continuity question |
| F10 | Offer annex = material specification with project component codes and "approved or equivalent" brands | Offers need attachments / spec annex (V1 as stored file, see C-questions) |
| F11 | Dimension formats vary (`W330 H100`, `325x295x90`, `290x290`, `76x90x175`, `90x250`), axis order not stated | Store printed text exactly; structured mm values only when axes are confirmed |
| F12 | Source documents contain copy errors (Petra sheet cites Nila; duplicate codes; typos) | Imports go through human-reviewed staging with source file + page reference |
| F13 | No source says anything about stock | Stock behaviour per category UNKNOWN → blocker for inventory schema details |

## Round 2 — owner interview (required before schema design)

Run with `business-data-interview.md` (plain-language questionnaire). The answers replace UNKNOWNs
here only when confidence is HIGH or backed by a document.

For each dataset product above, fill every UNKNOWN. Minimum questions per category:

- **Sofas:** Where do prices come from? Price per piece, per set, or both? Does fabric/material
  group change price? Legs? Foam? Are corner modules priced separately and freely combinable?
  L/R orientation? Are stamp/no-stamp separate products in your pricing too? Stocked or made to order?
- **Beds/bedrooms:** Sold as room set, per piece, or both? What does "2611€" on UMBRA cover?
  Are TOWER ×2 two products? Mattress (e.g. Magniflex) sold separately?
- **Kitchens:** How is a showroom (non-project) kitchen priced — per metre, per module, per project?
  Do colour/marble/appliance choices change price? Are appliances sold as separate lines?
- **Doors:** Are other sizes available and priced differently? Is the frame/hardware/installation
  included? Can finish be chosen or is it fixed per code? What do codes `023` (CLASSIC vs CLASSIC 2),
  `1100`, `050` mean — errors or intentional? Are `0049`/`00049`/`049` the same door?
- **Other:** Do table top materials change price? Chairs: any code system?
- **All:** Stock or made to order per category; which items are on display in the showroom.
