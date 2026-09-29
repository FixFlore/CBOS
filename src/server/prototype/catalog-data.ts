// PROTOTYPE catalog data (showroom design preview). Replaced in Phase 2 by the real product model.
//
// Products are the photo folders of the image library (e.g. "Sofa/Astana Sofa"). The facts below
// are ONLY what was verified in Ciao Berto's own catalogs and price tags (docs/product-validation.md).
// Anything not listed here is shown as "awaiting data" — never guessed. Prices are the printed local
// catalog prices; whether they include VAT is still open (question B3).

export type Bilingual = { sq: string; en: string };

export type Variant = {
  label: Bilingual;
  code: string | null; // exactly as printed
  widthCm?: number;
  heightCm?: number;
  depthCm?: number;
  dimensionsText?: string; // printed text when axis order is unknown (e.g. "290x290")
  priceEur?: number; // printed local catalog price
};

export type ProductFacts = {
  variants?: Variant[];
  set?: string; // e.g. "4+3+1"
  details?: Bilingual[]; // factual bullet points
  options?: { group: Bilingual; values: Bilingual[] }[]; // choices shown in the catalog (prices unknown)
  notes?: Bilingual[]; // known data issues, shown to staff
  source: string;
};

export const CATEGORIES: { key: string; folder: string; label: Bilingual }[] = [
  { key: "sofa", folder: "Sofa", label: { sq: "Divanë dhe kënde", en: "Sofas & corners" } },
  { key: "door", folder: "Door", label: { sq: "Dyer", en: "Doors" } },
  { key: "kitchen", folder: "Kitchen", label: { sq: "Kuzhina", en: "Kitchens" } },
  { key: "bedroom", folder: "Bedroom", label: { sq: "Dhoma gjumi", en: "Bedrooms" } },
  { key: "kids", folder: "Kids Bedroom", label: { sq: "Dhoma fëmijësh", en: "Kids bedrooms" } },
  {
    key: "dining",
    folder: "Dinning Tabble",
    label: { sq: "Tavolina ngrënieje", en: "Dining tables" },
  },
  { key: "coffee", folder: "Coffee Table", label: { sq: "Tavolina salloni", en: "Coffee tables" } },
  { key: "armchair", folder: "Armchair_", label: { sq: "Kolltukë", en: "Armchairs" } },
  { key: "tv", folder: "Tv Unit", label: { sq: "Njësi TV", en: "TV units" } },
];

const piece = (sq: string, en: string) => ({ sq, en });

export const FACTS: Record<string, ProductFacts> = {
  "Sofa/Astana Sofa": {
    set: "4+3+1",
    variants: [
      { label: piece("4-vendëshe", "4-seat"), code: "30288", widthCm: 330, heightCm: 100 },
      { label: piece("3-vendëshe", "3-seat"), code: "30289", widthCm: 245, heightCm: 100 },
      { label: piece("Kolltuk", "Armchair"), code: "30290", widthCm: 110, heightCm: 100 },
    ],
    source: "Sofa Price LIST.pdf, p. 4",
  },
  "Sofa/Denver Sofa": {
    set: "3+3+1",
    variants: [
      {
        label: piece("3-vendëshe me “stamp”", "3-seat with stamp"),
        code: "9224",
        widthCm: 245,
        heightCm: 95,
      },
      {
        label: piece("3-vendëshe pa “stamp”", "3-seat without stamp"),
        code: "9222",
        widthCm: 245,
        heightCm: 100,
      },
      { label: piece("Kolltuk", "Armchair"), code: "9227", widthCm: 80, heightCm: 85 },
    ],
    notes: [piece("Kodi 9227 shfaqet edhe te ORANGE.", "Code 9227 also appears under ORANGE.")],
    source: "Sofa Price LIST.pdf, p. 8",
  },
  "Sofa/Petra Corner": {
    variants: [{ label: piece("Kënd", "Corner"), code: "9187", dimensionsText: "290x290" }],
    details: [
      piece("Struktura: dru ahu, i ngjyrosur", "Structure: beech wood, stained"),
      piece(
        "Ulësja: sungjer ekologjik me pambuk Lijo",
        "Seat: ecological foam wrapped in Lijo cotton",
      ),
      piece("Mbështetësja: sungjer i fortë me memoform", "Back: firm foam with memory foam"),
      piece("Mekanizëm: mbështetësja lëviz 20 cm mbrapa", "Mechanism: back moves 20 cm backwards"),
      piece(
        "Këmbë standarde: 17 cm, dru ahu (arrë ose bung)",
        "Standard legs: 17 cm beech (walnut or oak colour)",
      ),
      piece(
        "Module standarde: 115, 80, 25 (anësore) dhe 175 cm",
        "Standard modules: 115, 80, 25 (arm) and 175 cm",
      ),
    ],
    options: [
      {
        group: piece("Materiali", "Material"),
        values: [
          piece("Shtof", "Fabric"),
          piece("Plish", "Plush"),
          piece("Mikrofibër", "Microfiber"),
        ],
      },
      {
        group: piece("Fortësia e ulëses", "Seat firmness"),
        values: [piece("E butë", "Soft"), piece("Mesatare", "Medium"), piece("E fortë", "Firm")],
      },
    ],
    notes: [
      piece(
        "Eko-lëkura nuk realizohet për këtë model.",
        "Eco-leather is not available for this model.",
      ),
      piece(
        "Kodi 9187 shfaqet edhe te këndi HUDSON.",
        "Code 9187 also appears for the HUDSON corner.",
      ),
    ],
    source: "Petra info.pdf; Sofa Price LIST.pdf, p. 12",
  },
  "Sofa/Calvaro Corner": {
    variants: [{ label: piece("Kënd", "Corner"), code: "F21149", dimensionsText: "345x290" }],
    source: "Sofa Price LIST.pdf, p. 12",
  },
  "Door/Aspen": {
    variants: [{ label: piece("Derë", "Door"), code: "021", priceEur: 590 }],
    source: "Door catalog with prices, p. 4 and p. 11",
  },
  "Door/Riga": {
    variants: [{ label: piece("Derë", "Door"), code: "1010", priceEur: 440 }],
    source: "Door catalog with prices, p. 4",
  },
  "Door/Enigma": {
    variants: [{ label: piece("Derë", "Door"), code: "Modeli A", priceEur: 660 }],
    source: "Door catalog with prices, p. 4",
  },
  "Door/Classic": {
    variants: [{ label: piece("Derë", "Door"), code: "023", priceEur: 390 }],
    notes: [
      piece(
        "Kodi 023 përdoret edhe për CLASSIC 2 (490 €).",
        "Code 023 is also used for CLASSIC 2 (490 €).",
      ),
    ],
    source: "Door catalog with prices, p. 4 and p. 11",
  },
  "Door/Mondrian": {
    variants: [
      { label: piece("Derë me dy krahë", "Double-leaf door"), code: "0049", priceEur: 580 },
    ],
    source: "Door catalog with prices, p. 10",
  },
  "Door/Casa": {
    variants: [{ label: piece("Derë", "Door"), code: "050", priceEur: 470 }],
    notes: [
      piece(
        "Kodi 050 përdoret edhe për CASA L (520 €).",
        "Code 050 is also used for CASA L (520 €).",
      ),
    ],
    source: "Door catalog with prices, p. 9",
  },
  "Door/VenturA": {
    variants: [{ label: piece("Derë", "Door"), code: "010", priceEur: 283 }],
    source: "Door catalog with prices, p. 10",
  },
  "Door/Simple": {
    variants: [
      {
        label: piece("Derë dhome", "Room door"),
        code: "00049",
        dimensionsText: "90x250",
        priceEur: 520,
      },
    ],
    details: [
      piece("Ngjyra: antracid me reliev", "Colour: anthracite with relief"),
      piece(
        "Materiali: MDF + xham; shtresa e jashtme MDF",
        "Material: MDF + glass; outer layer MDF",
      ),
      piece(
        "Brendësia: fllaks i plotë me xham dhe llajsne dekoruese",
        "Core: full honeycomb with glass and decorative strips",
      ),
      piece("Bagllamët dhe dorëzat: gjermane", "Hinges and handles: German"),
    ],
    source: "Showroom price tag “Derë dhome Simple”",
  },
  "Kitchen/Adore": {
    options: [
      {
        group: piece("Ngjyrat (ICRO)", "Colours (ICRO)"),
        values: [piece("4 ngjyra në katalog", "4 colours in the catalog")],
      },
      {
        group: piece("Mermeri (Santamargherita)", "Marble (Santamargherita)"),
        values: [piece("3 lloje në katalog", "3 types in the catalog")],
      },
      { group: piece("Mekanizmat", "Mechanisms"), values: [piece("Blum", "Blum")] },
      { group: piece("Pajisjet", "Appliances"), values: [piece("Franke", "Franke")] },
    ],
    source: "KItchen.pdf, p. 4",
  },
  "Kitchen/Wallnut": {
    options: [
      {
        group: piece("Ngjyrat (ICRO)", "Colours (ICRO)"),
        values: [piece("4 ngjyra në katalog", "4 colours in the catalog")],
      },
      {
        group: piece("Mermeri (Santamargherita)", "Marble (Santamargherita)"),
        values: [piece("3 lloje në katalog", "3 types in the catalog")],
      },
      { group: piece("Mekanizmat", "Mechanisms"), values: [piece("Blum", "Blum")] },
      { group: piece("Pajisjet", "Appliances"), values: [piece("Franke", "Franke")] },
    ],
    source: "KItchen.pdf, p. 4",
  },
  "Bedroom/Umbra": {
    variants: [
      { label: piece("Komodinë", "Night stand"), code: null, dimensionsText: "50x60" },
      { label: piece("Shtrat", "Bed"), code: null, dimensionsText: "160x200" },
      { label: piece("Komodë", "Dresser"), code: null, dimensionsText: "50x110" },
      { label: piece("Dollap", "Wardrobe"), code: null, dimensionsText: "235x280" },
    ],
    notes: [
      piece(
        "Në katalog shfaqet “2611€”, por nuk dihet çfarë përfshin (pyetja 2B.1).",
        "The catalog shows “2611€”, but what it covers is unknown (question 2B.1).",
      ),
    ],
    source: "Bed.pdf, p. 1",
  },
  "Dinning Tabble/Asos": {
    variants: [{ label: piece("Tavolinë", "Table"), code: null, dimensionsText: "76x90x175" }],
    options: [
      {
        group: piece("Pllaka", "Top"),
        values: [piece("MDF", "MDF"), piece("QUARTZ", "QUARTZ"), piece("LAMINAM", "LAMINAM")],
      },
    ],
    source: "Dining Table Finale.pdf, p. 4",
  },
  "Dinning Tabble/Ada": {
    variants: [{ label: piece("Tavolinë", "Table"), code: null, dimensionsText: "90x160" }],
    options: [
      {
        group: piece("Pllaka", "Top"),
        values: [piece("MDF", "MDF"), piece("QUARTZ", "QUARTZ"), piece("LAMINAM", "LAMINAM")],
      },
    ],
    source: "Dining Table Finale.pdf, p. 4",
  },
};

/** "Sofa/Astana Sofa" → "astana-sofa"; "Coffee Table/C,t Giro" → "c-t-giro". */
export function slugOf(folder: string): string {
  const name = folder.split("/").pop() ?? folder;
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Display name from the folder: "C,t Giro" → "Giro", "Walnut_" → "Walnut", "VenturA" → "Ventura". */
export function nameOf(folder: string): string {
  const raw = (folder.split("/").pop() ?? folder)
    .replace(/^C,t\s+/i, "")
    .replace(/_+$/, "")
    .trim();
  return raw
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}
