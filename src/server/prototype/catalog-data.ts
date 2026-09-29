// PROTOTYPE catalog data (showroom design preview). Replaced in Phase 2 by the real product model.
//
// Products are the photo folders of the image library (e.g. "Sofa/Astana Sofa"). The facts below
// are ONLY what was verified in Ciao Berto's own catalogs and price tags (docs/product-validation.md).
// Anything not listed here is shown as "awaiting data" — never guessed. Prices are the printed local
// catalog prices; showroom price tags are VAT-inclusive (owner, 2026-09-29; rate still open, B3).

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
  setPriceEur?: number; // showroom price tag for the whole set, VAT-inclusive
  details?: Bilingual[]; // factual bullet points
  options?: { group: Bilingual; values: Bilingual[] }[]; // choices shown in the catalog (prices unknown)
  notes?: Bilingual[]; // known data issues, shown to staff
  spins?: Spin[]; // 360° views from showroom photos
  source: string;
};

/** A 360° view: photos of one piece taken while walking around it, in rotation order. */
export type Spin = {
  label: Bilingual;
  folder: string; // photo folder (an alias folder, not shown in the gallery)
  frames: string[]; // source file names, clockwise from the front
  cutout?: boolean; // transparent background → the swatch colour can be previewed on it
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

/**
 * Upholstery for sofas and armchairs. Owner, 2026-09-29: every sofa can be ordered in every
 * fabric; fabric does not change the price, leather does (how much: open question A3).
 * `test: true` entries are drawn placeholders for the design test — NOT Ciao Berto materials —
 * and are replaced by the real fabric photos when they arrive.
 */
export type Texture = "velvet" | "boucle" | "weave" | "chenille" | "leather";

export type Upholstery = {
  name: Bilingual; // colour
  collection: string;
  kind: "fabric" | "leather";
  type: Bilingual;
  swatch: { color: string; texture: Texture } | { folder: string; file: string }; // real swatch photo in the image library
  test: boolean;
};

export const UPHOLSTERY_CATEGORIES = ["sofa", "armchair"];

const velvet = piece("Kadife", "Velvet");
const chenille = piece("Shenil", "Chenille");
const boucle = piece("Bukle", "Bouclé");
const weave = piece("Thurje", "Woven");
const leather = piece("Lëkurë", "Leather");
const testSwatch = (
  sq: string,
  en: string,
  collection: string,
  type: Bilingual,
  color: string,
  texture: Texture,
): Upholstery => ({
  name: piece(sq, en),
  collection,
  kind: texture === "leather" ? "leather" : "fabric",
  type,
  swatch: { color, texture },
  test: true,
});

export const UPHOLSTERY: Upholstery[] = [
  {
    name: piece("Bezhë — emri në pritje", "Beige — name awaiting"),
    collection: "Astana (salloni)",
    kind: "fabric",
    type: boucle,
    swatch: { folder: "Sofa/Astana", file: "Fabric.JPG" },
    test: false,
  },
  testSwatch("Mustardë", "Mustard", "TEST Kadife", velvet, "#b8862b", "velvet"),
  testSwatch("Rozë e zbehtë", "Dusty rose", "TEST Kadife", velvet, "#c79a92", "velvet"),
  testSwatch("Ndryshk", "Rust", "TEST Kadife", velvet, "#9c4a2e", "velvet"),
  testSwatch("Kafe e errët", "Espresso", "TEST Kadife", velvet, "#4a3328", "velvet"),
  testSwatch("Blu e natës", "Midnight", "TEST Kadife", velvet, "#26324d", "velvet"),
  testSwatch("Krem", "Cream", "TEST Shenil", chenille, "#e6dccb", "chenille"),
  testSwatch("Karamel", "Caramel", "TEST Shenil", chenille, "#b98552", "chenille"),
  testSwatch("Rërë", "Sand", "TEST Shenil", chenille, "#cdb89b", "chenille"),
  testSwatch("Borë", "Snow", "TEST Bukle", boucle, "#eeeae2", "boucle"),
  testSwatch("Qymyr", "Charcoal", "TEST Bukle", boucle, "#4b4a48", "boucle"),
  testSwatch("Natyrale", "Natural", "TEST Thurje", weave, "#d8cbb2", "weave"),
  testSwatch("Gur", "Stone", "TEST Thurje", weave, "#a39d92", "weave"),
  testSwatch("Ulliri", "Olive", "TEST Thurje", weave, "#6f7249", "weave"),
  testSwatch("Konjak", "Cognac", "TEST Lëkurë", leather, "#8a4b22", "leather"),
  testSwatch("E zezë", "Black", "TEST Lëkurë", leather, "#1f1d1b", "leather"),
  testSwatch("Taupe", "Taupe", "TEST Lëkurë", leather, "#8b7d70", "leather"),
  testSwatch("Fildish", "Ivory", "TEST Lëkurë", leather, "#dccbad", "leather"),
];

/**
 * Extra photo folders (showroom phone photos) that belong to an existing product. They are not
 * shown in the gallery; their photos are used for 360° views (`spins`).
 */
export const FOLDER_ALIASES: Record<string, string> = {
  "Sofa/Astana": "Sofa/Astana Sofa",
};

export const FACTS: Record<string, ProductFacts> = {
  "Sofa/Astana Sofa": {
    set: "4+3+1",
    variants: [
      { label: piece("4-vendëshe", "4-seat"), code: "30288", widthCm: 330, heightCm: 100 },
      { label: piece("3-vendëshe", "3-seat"), code: "30289", widthCm: 245, heightCm: 100 },
      { label: piece("Kolltuk", "Armchair"), code: "30290", widthCm: 110, heightCm: 100 },
    ],
    setPriceEur: 3180,
    notes: [
      piece("Etiketa e çmimit e quan setin “ASTANA B”.", "The price tag calls the set “ASTANA B”."),
    ],
    spins: [
      {
        label: piece("3-vendëshe", "3-seat"),
        folder: "Sofa/Astana",
        // Background removed by the owner (Photoroom); the phone originals stay in the library.
        cutout: true,
        frames: [
          "Astana 3 seater front-Photoroom.png",
          "Astana 3 seater 45-Photoroom.png",
          "Astana 3 seater side-Photoroom.png",
          "Astana 3 seater 46-Photoroom.png",
          "Astana 3 seater back-Photoroom.png",
          "Astana 3 seater -45-Photoroom.png",
          "Astana 3 seater right side-Photoroom.png",
        ],
      },
      {
        label: piece("Kolltuk", "Armchair"),
        folder: "Sofa/Astana",
        frames: [
          "IMG_6885.JPG",
          "IMG_6892.JPG",
          "IMG_6891.JPG",
          "IMG_6890.JPG",
          "IMG_6889.JPG",
          "IMG_6888.JPG",
          "IMG_6887.JPG",
          "IMG_6886.JPG",
        ],
      },
    ],
    source: "Sofa Price LIST.pdf, p. 4; showroom price tag (photo, 2026-09-29)",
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
    notes: [piece("Kodi 9227 shfaqet edhe te NILA.", "Code 9227 also appears under NILA.")],
    source: "Sofa Price LIST.pdf, p. 8",
  },
  // Sizes below were matched to their model by position on the page (heading → codes → sizes).
  "Sofa/Calvaro Sofa": {
    set: "4+3+1",
    variants: [
      { label: piece("3-vendëshe", "3-seat"), code: "F21160", widthCm: 250, heightCm: 103 },
      { label: piece("Kolltuk", "Armchair"), code: "F21161", widthCm: 115, heightCm: 103 },
    ],
    notes: [
      piece(
        "Katalogu shënon setin 4+3+1, por pjesët janë të etiketuara “3 SEAT”.",
        "The catalog prints set 4+3+1, but the pieces are labelled “3 SEAT”.",
      ),
    ],
    source: "Sofa Price LIST.pdf, p. 5",
  },
  "Sofa/Hudson Sofa": {
    set: "3+3+1",
    variants: [
      { label: piece("3-vendëshe", "3-seat"), code: null, widthCm: 250, heightCm: 103 },
      { label: piece("Kolltuk", "Armchair"), code: null, widthCm: 115, heightCm: 103 },
    ],
    notes: [
      piece(
        "Në katalog quhet “HUDSON L”; kodet nuk janë të shtypura.",
        "Named “HUDSON L” in the catalog; no codes printed.",
      ),
      piece(
        "Përmasat janë identike me CALVARO në të njëjtën faqe — të konfirmohen.",
        "Sizes are identical to CALVARO on the same page — to be confirmed.",
      ),
    ],
    source: "Sofa Price LIST.pdf, p. 5",
  },
  "Sofa/Milano Sofa": {
    set: "4+3+1",
    variants: [
      { label: piece("4-vendëshe", "4-seat"), code: "F21136", widthCm: 290, heightCm: 100 },
      { label: piece("3-vendëshe", "3-seat"), code: "9549", widthCm: 240, heightCm: 100 },
      { label: piece("Kolltuk", "Armchair"), code: "9871", widthCm: 120, heightCm: 100 },
    ],
    source: "Sofa Price LIST.pdf, p. 6",
  },
  "Sofa/Nila Sofa": {
    set: "3+3+1",
    variants: [
      { label: piece("3-vendëshe", "3-seat"), code: "F21126", widthCm: 240, heightCm: 100 },
      { label: piece("Kolltuk", "Armchair"), code: "9227", widthCm: 100, heightCm: 90 },
    ],
    notes: [
      piece(
        "Kodi 9227 shfaqet edhe si kolltuku i DENVER.",
        "Code 9227 also appears as the DENVER armchair.",
      ),
    ],
    source: "Sofa Price LIST.pdf, p. 6",
  },
  "Sofa/Orange Sofa": {
    set: "3+3+1",
    variants: [
      { label: piece("3-vendëshe", "3-seat"), code: "9190", widthCm: 248, heightCm: 110 },
      { label: piece("Kolltuk", "Armchair"), code: "9189", widthCm: 72, heightCm: 100 },
    ],
    source: "Sofa Price LIST.pdf, p. 6",
  },
  "Sofa/Nila Corner": {
    variants: [{ label: piece("Kënd", "Corner"), code: "F21109" }],
    details: [
      piece(
        "Struktura: dru ahu, i ngjyrosur, i mbuluar me eko-lëkurë",
        "Structure: beech wood, stained, covered with eco-leather",
      ),
      piece(
        "Ulësja: sungjer ekologjik me pambuk Lijo",
        "Seat: ecological foam wrapped in Lijo cotton",
      ),
      piece("Mbështetësja: sungjer i fortë me memoform", "Back: firm foam with memory foam"),
      piece("Mekanizëm: mbështetësja lëviz 20 cm mbrapa", "Mechanism: back moves 20 cm backwards"),
      piece(
        "Këmbë standarde: 16 cm metal (e zezë ose krom); edhe dru (arrë ose bung)",
        "Standard legs: 16 cm metal (black or chrome); also wood (walnut or oak colour)",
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
    ],
    notes: [
      piece(
        "Eko-lëkura realizohet vetëm në anësore.",
        "Eco-leather is only available on the arms.",
      ),
      piece(
        "Përmasat totale nuk janë të shtypura (varen nga modulet).",
        "Overall size not printed (depends on modules).",
      ),
    ],
    source: "infogram per garnitura Nila copy.pdf",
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
