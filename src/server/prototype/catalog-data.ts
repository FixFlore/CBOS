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
  alternative?: boolean; // another size on the price tag, not part of the set price
};

export type ProductFacts = {
  variants?: Variant[];
  set?: string; // e.g. "4+3+1"
  setPriceEur?: number; // showroom price tag for the whole set, VAT-inclusive
  details?: Bilingual[]; // factual bullet points
  options?: { group: Bilingual; values: Bilingual[] }[]; // choices shown in the catalog (prices unknown)
  notes?: Bilingual[]; // known data issues, shown to staff
  spins?: Spin[]; // 360° views from showroom photos
  // Dining: local price per m² for a custom size (owner's sheet "Cmimore per Tryezari.xlsx",
  // 2026-11-13). Never displayed — only the price of the size the client asks for.
  m2PriceEur?: number;
  chairPhotos?: Record<string, string>; // dining: DINING_CHAIRS name → room photo with that chair
  drawing?: DrawingStyle; // outline of the dimension drawing, chosen from the model's photos
  source: string;
};

/** How the dimension drawing is shaped (a design aid, not product data). */
export type DrawingStyle = {
  arm: "pillow" | "track" | "rolled" | "tub" | "shelf" | "slim";
  back: "rounded" | "cushions" | "tufted" | "headrest" | "low";
  base: "plinth" | "wood" | "metal" | "sled";
};

/** A 360° view: photos of one piece taken while walking around it, in rotation order. */
export type Spin = {
  label: Bilingual;
  folder: string; // photo folder (an alias folder, not shown in the gallery)
  frames: string[]; // source file names, clockwise from the front
  cutout?: boolean; // transparent background → the swatch colour can be previewed on it
};

/**
 * `showroom`: the owner's newer folder for the category (Showroom/<showroom>/<model>). A model
 * found there shows only those photos (the price-tag photo excluded); others keep the library.
 */
export const CATEGORIES: {
  key: string;
  folder: string;
  showroom?: string;
  showroomOnly?: boolean; // only models in the showroom folder; library-only models hidden
  label: Bilingual;
}[] = [
  { key: "sofa", folder: "Sofa", label: { sq: "Divanë dhe kënde", en: "Sofas & corners" } },
  { key: "door", folder: "Door", label: { sq: "Dyer", en: "Doors" } },
  { key: "kitchen", folder: "Kitchen", label: { sq: "Kuzhina", en: "Kitchens" } },
  {
    key: "bedroom",
    folder: "Bedroom",
    showroom: "Dhoma Gjumi",
    label: { sq: "Dhoma gjumi", en: "Bedrooms" },
  },
  { key: "kids", folder: "Kids Bedroom", label: { sq: "Dhoma fëmijësh", en: "Kids bedrooms" } },
  {
    key: "dining",
    folder: "Dinning Tabble",
    showroom: "Tryezari",
    showroomOnly: true,
    label: { sq: "Tavolina ngrënieje", en: "Dining tables" },
  },
  {
    key: "coffee",
    folder: "Coffee Table",
    showroom: "tavolina mesi",
    showroomOnly: true,
    label: { sq: "Tavolina salloni", en: "Coffee tables" },
  },
  { key: "armchair", folder: "Armchair_", label: { sq: "Kolltukë", en: "Armchairs" } },
  { key: "tv", folder: "Tv Unit", label: { sq: "Njësi TV", en: "TV units" } },
];

const piece = (sq: string, en: string) => ({ sq, en });

/**
 * Upholstery for sofas and armchairs. Owner, 2026-09-29: every sofa can be ordered in every
 * fabric; fabric does not change the price, leather does (how much: open question A3).
 * Fabrics are the owner's sample photos (FABRIC_COLLECTIONS); `test: true` entries are drawn
 * placeholders — NOT Ciao Berto materials — until real samples arrive.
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

const leather = piece("Lëkurë", "Leather");
const testLeather = (sq: string, en: string, color: string): Upholstery => ({
  name: piece(sq, en),
  collection: "TEST Lëkurë",
  kind: "leather",
  type: leather,
  swatch: { color, texture: "leather" },
  test: true,
});

/**
 * The real fabrics (owner, 2026-10-23): one folder per collection in "Sofa Fabrics", one sample
 * photo per colour ("ADVENTURE - Adventure 01.jpg" → colour "01").
 */
export const FABRIC_COLLECTIONS = [
  "Adventure",
  "Aragon",
  "Castel",
  "Coco",
  "Matt Velvet",
  "Misterio",
  "Nube",
  "Puente",
  "Riviera",
  "Runo",
  "Vibe",
].map((c) => ({ collection: `Davis ${c}`, folder: `Sofa Fabrics/Davis - ${c}` }));
export const FABRIC_TYPE = piece("Shtof", "Fabric");

/** Leather: drawn placeholders until the real leather samples arrive. */
export const UPHOLSTERY: Upholstery[] = [
  testLeather("Konjak", "Cognac", "#8a4b22"),
  testLeather("E zezë", "Black", "#1f1d1b"),
  testLeather("Taupe", "Taupe", "#8b7d70"),
  testLeather("Fildish", "Ivory", "#dccbad"),
];

/**
 * Extra photo folders (showroom phone photos) that belong to an existing product. They are not
 * shown in the gallery; their photos are used for 360° views (`spins`).
 */
export const FOLDER_ALIASES: Record<string, string> = {
  "Sofa/Astana": "Sofa/Astana Sofa",
  // Old library spelling; the price tag says "VALERIE - K" (Showroom/Tryezari/Valerie K).
  "Dinning Tabble/Valeria K": "Dinning Tabble/Valerie K",
};

/**
 * Presentation of sofa models whose data lives in the database (ADR-028), keyed by photo folder:
 * the dimension-drawing outline and 360° views. Not product data.
 */
export const SOFA_PRESENTATION: Record<string, Pick<ProductFacts, "drawing" | "spins">> = {
  "Sofa/Astana Sofa": {
    drawing: { arm: "pillow", back: "rounded", base: "plinth" },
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
  },
  "Sofa/Riva": {
    spins: [
      {
        label: piece("3-vendëshe", "3-seat"),
        folder: "Sofa/Riva/360",
        // 001–066 minus the frames the owner removed (2026-10-20)
        frames: Array.from({ length: 66 }, (_, i) => i + 1)
          .filter((n) => ![27, 29, 30, 31, 60].includes(n))
          .map((n) => `frame_${String(n).padStart(3, "0")}.jpg`),
      },
    ],
  },
  "Sofa/Denver Sofa": { drawing: { arm: "rolled", back: "tufted", base: "wood" } },
  "Sofa/Calvaro": { drawing: { arm: "track", back: "cushions", base: "sled" } },
  "Sofa/Hudson Sofa": { drawing: { arm: "track", back: "cushions", base: "wood" } },
  "Sofa/Milano Sofa": { drawing: { arm: "tub", back: "tufted", base: "wood" } },
  "Sofa/Nila Sofa": { drawing: { arm: "shelf", back: "headrest", base: "metal" } },
  "Sofa/Orange": { drawing: { arm: "slim", back: "low", base: "wood" } },
};

/**
 * Chairs offered with every dining table: the chair pricelist (Desktop/CHAIRS, "Karrige Qmime
 * Vendore.pdf", 2026-11-12), names, codes and local prices exactly as printed.
 */
export const DINING_CHAIRS: { name: string; code: string | null; priceEur: number }[] = [
  { name: "Almira", code: "49305", priceEur: 185 },
  { name: "Bruno", code: "293056", priceEur: 198 },
  { name: "Hilton", code: "49357", priceEur: 185 },
  { name: "Madam", code: "1676", priceEur: 196 },
  { name: "Mara", code: "29330", priceEur: 198 },
  { name: "Mona", code: "29333", priceEur: 198 },
  { name: "Nirvana B", code: "7311", priceEur: 139 },
  { name: "Ola", code: "89820", priceEur: 198 },
  { name: "Olea", code: "20312", priceEur: 165 },
  { name: "Pandora", code: "KP03", priceEur: 198 },
  { name: "Plyde", code: "F21287", priceEur: 148 },
  { name: "Polli", code: "F21348", priceEur: 127 },
  { name: "Riga", code: "236222", priceEur: 191 },
  { name: "Santa", code: "49304", priceEur: 185 },
  { name: "Style", code: null, priceEur: 145 },
  { name: "Valerie", code: "F21357", priceEur: 148 },
];

/** Room photos in order from "Room <first>" on: chair name → file (matched by eye, 2026-11-13). */
const rooms = (first: number, chairs: string[]) =>
  Object.fromEntries(chairs.map((c, i) => [c, `Room ${String(first + i).padStart(2, "0")}.jpeg`]));

/** Room photos named only by number: "0.jpeg" is the table alone, "1.jpeg" on are the chairs. */
const numbered = (chairs: string[]) =>
  Object.fromEntries(chairs.map((c, i) => [c, `${i + 1}.jpeg`]));

/** Owner's bedroom price list (35 rooms; VAT-inclusive; the bed includes the Almero mattress). */
const BEDROOM_PRICE_LIST = "Owner's price list “1)Katallogu i Dhomave.xlsx”, 2026-12-08";

const CHEST_EN: Record<string, string> = {
  "Komoda me pasqyrë": "Chest of drawers with mirror",
  "Komoda e madhe": "Large chest of drawers",
};

/** A room from the price list: wardrobe, bed (Almero), chest, night stands (2 pcs), set total. */
function bedroom(
  [wardrobeSize, wardrobe]: [string, number],
  bed: number,
  [chestSq, chest, chestSize]: [string, number, string?],
  nightStands?: number,
  setPriceEur?: number,
): ProductFacts {
  const variants: Variant[] = [
    {
      label: piece("Dollapi", "Wardrobe"),
      code: null,
      dimensionsText: wardrobeSize,
      priceEur: wardrobe,
    },
    {
      label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
      code: null,
      dimensionsText: "160x200",
      priceEur: bed,
    },
    {
      label: piece(chestSq, CHEST_EN[chestSq]!),
      code: null,
      ...(chestSize ? { dimensionsText: chestSize } : {}),
      priceEur: chest,
    },
  ];
  if (nightStands)
    variants.push({
      label: piece("Komodinat (2 copë)", "Night stands (2 pcs)"),
      code: null,
      priceEur: nightStands,
    });
  return {
    variants,
    ...(setPriceEur ? { set: "i plotë", setPriceEur } : {}),
    source: BEDROOM_PRICE_LIST,
  };
}

/** Owner's coffee table price list (local prices, one per table; no dimensions printed). */
const COFFEE_PRICE_LIST =
  "Owner's price list “Tavolina Mesi Qmime Vendore.pdf” (Desktop/CIAO BERTO PRODUCTS/Tavoline Mesi), 2026-12-17";

const coffee = (code: string, priceEur: number): ProductFacts => ({
  variants: [{ label: piece("Tavolinë salloni", "Coffee table"), code, priceEur }],
  source: COFFEE_PRICE_LIST,
});

export const FACTS: Record<string, ProductFacts> = {
  // Photos: Showroom/tavolina mesi/<name> (Cover = AI room scene, Views = studio shots).
  "Coffee Table/Blum": coffee("9953", 279),
  "Coffee Table/Dora": coffee("157PL", 227),
  "Coffee Table/Era Walnut": coffee("9909", 289),
  "Coffee Table/Era Oak": coffee("9909", 289), // same code as Era Walnut, as printed
  "Coffee Table/Giro": coffee("5034", 299),
  "Coffee Table/Gaudi B": coffee("5033", 260),
  "Coffee Table/Heritage": coffee("F11664", 359),
  "Coffee Table/Line": coffee("9716", 330),
  "Coffee Table/Lira": coffee("9956", 279),
  "Coffee Table/Mea La Te": coffee("4505", 605),
  "Coffee Table/Nero 100": coffee("49563", 675),
  "Coffee Table/Odette": coffee("F21098", 340),
  "Coffee Table/Oslo M-Gold": coffee("1404", 439),
  "Coffee Table/Ria": coffee("9755", 315),
  "Coffee Table/Rio-L": coffee("89770", 370),
  "Coffee Table/Tiara": coffee("9892", 265),
  "Coffee Table/Tifany": coffee("5025", 279),
  "Coffee Table/Uma": coffee("6051", 370),
  "Coffee Table/Unique": coffee("F21246", 462),
  "Coffee Table/Wood": coffee("8149", 290),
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
  "Bedroom/Berto": {
    variants: [
      {
        label: piece("Shtrati", "Bed"),
        code: "F10505-S2",
        dimensionsText: "180x200",
        priceEur: 536,
      },
      {
        label: piece("Ormani", "Wardrobe"),
        code: "F10505-O3",
        dimensionsText: "230x270",
        priceEur: 1080,
      },
      {
        label: piece("Komoda", "Chest of drawers"),
        code: "F10505-K",
        dimensionsText: "45x140",
        priceEur: 432,
      },
      {
        label: piece("Komodinat", "Night stands"),
        code: "F10505-KN",
        dimensionsText: "60x50",
        priceEur: 192,
      },
      {
        label: piece("Dyshek Memotouch (Magniflex)", "Memotouch mattress (Magniflex)"),
        code: null,
        dimensionsText: "180x200",
        priceEur: 520,
      },
      {
        label: piece("Shtrati", "Bed"),
        code: "F10505-S1",
        dimensionsText: "120x200",
        priceEur: 432,
        alternative: true,
      },
      {
        label: piece("Shtrati", "Bed"),
        code: "F10505-S2",
        dimensionsText: "160x200",
        priceEur: 444,
        alternative: true,
      },
      {
        label: piece("Shtrati", "Bed"),
        code: "F10505-S4",
        dimensionsText: "200x200",
        priceEur: 702,
        alternative: true,
      },
      {
        label: piece("Ormani", "Wardrobe"),
        code: "F10505-O1",
        dimensionsText: "200x230",
        priceEur: 804,
        alternative: true,
      },
      {
        label: piece("Ormani", "Wardrobe"),
        code: "F10504-O2",
        dimensionsText: "250x230",
        priceEur: 1002,
        alternative: true,
      },
    ],
    set: "i plotë",
    setPriceEur: 2760,
    details: [piece("Kodi i dhomës: F10505", "Room code: F10505")],
    notes: [
      piece(
        "Në etiketë kodi F10505-S2 shfaqet te shtrati 180x200 dhe 160x200; ormani 250x230 ka kodin F10504-O2 (siç është shtypur).",
        "On the tag the code F10505-S2 appears for both the 180x200 and 160x200 bed; the 250x230 wardrobe is coded F10504-O2 (as printed).",
      ),
    ],
    source: "Showroom price tag (Showroom/Dhoma Gjumi/Berto/price.JPG), 2026-10-26",
  },
  "Bedroom/Luna": {
    variants: [
      {
        label: piece("Shtrati", "Bed"),
        code: "F10531-S2",
        dimensionsText: "160x200",
        priceEur: 552,
      },
      {
        label: piece("Ormani", "Wardrobe"),
        code: "F10531-O3",
        dimensionsText: "270x210",
        priceEur: 1207,
      },
      {
        label: piece("Komoda", "Chest of drawers"),
        code: "F10531-K",
        dimensionsText: "47x140",
        priceEur: 576,
      },
      {
        label: piece("Komodinat", "Night stands"),
        code: "F10531-KN",
        dimensionsText: "47x47",
        priceEur: 468,
      },
      {
        label: piece(
          "Dyshek N.Nature Comfort (Magniflex)",
          "N.Nature Comfort mattress (Magniflex)",
        ),
        code: null,
        dimensionsText: "160x200",
        priceEur: 1069,
      },
      {
        label: piece("Shtrati", "Bed"),
        code: "F10531-S1",
        dimensionsText: "120x200",
        priceEur: 504,
        alternative: true,
      },
      {
        label: piece("Shtrati", "Bed"),
        code: "F10531-S3",
        dimensionsText: "180x200",
        priceEur: 756,
        alternative: true,
      },
      {
        label: piece("Shtrati", "Bed"),
        code: "F10531-S4",
        dimensionsText: "200x200",
        priceEur: 840,
        alternative: true,
      },
      {
        label: piece("Ormani", "Wardrobe"),
        code: "F10531-O1",
        dimensionsText: "200x230",
        priceEur: 966,
        alternative: true,
      },
      {
        label: piece("Ormani", "Wardrobe"),
        code: "F10531-O2",
        dimensionsText: "250x230",
        priceEur: 1386,
        alternative: true,
      },
    ],
    set: "i plotë",
    setPriceEur: 3872,
    details: [piece("Kodi i dhomës: F10531", "Room code: F10531")],
    source: "Showroom price tag (Showroom/Dhoma Gjumi/Luna/price.JPG), 2026-10-26",
  },
  "Bedroom/Bella": {
    variants: [
      {
        label: piece("Shtrati", "Bed"),
        code: "F10504-S2",
        dimensionsText: "160x200",
        priceEur: 1176,
      },
      {
        label: piece("Ormani", "Wardrobe"),
        code: "F10504-O2",
        dimensionsText: "250x230",
        priceEur: 1279,
      },
      {
        label: piece("Komoda", "Chest of drawers"),
        code: "F10504-K",
        dimensionsText: "47x123",
        priceEur: 552,
      },
      {
        label: piece("Komodina", "Night stand"),
        code: "F10504-KN",
        dimensionsText: "47x60",
        priceEur: 432,
      },
      {
        label: piece("Shtrati", "Bed"),
        code: "F10504-S1",
        dimensionsText: "120x200",
        priceEur: 882,
        alternative: true,
      },
      {
        label: piece("Shtrati", "Bed"),
        code: "F10504-S3",
        dimensionsText: "180x200",
        priceEur: 1318,
        alternative: true,
      },
      {
        label: piece("Shtrati", "Bed"),
        code: "F10504-S4",
        dimensionsText: "200x200",
        priceEur: 1463,
        alternative: true,
      },
      {
        label: piece("Ormani", "Wardrobe"),
        code: "F10504-O1",
        dimensionsText: "200x230",
        priceEur: 1024,
        alternative: true,
      },
    ],
    set: "i plotë",
    setPriceEur: 3439,
    details: [piece("Kodi i dhomës: F10504", "Room code: F10504")],
    source: "Showroom price tag (Showroom/Dhoma Gjumi/Bella/price.JPG), 2026-10-26",
  },
  "Bedroom/Stina": {
    variants: [
      { label: piece("Shtrati", "Bed"), code: null, dimensionsText: "160x200", priceEur: 870 },
      {
        label: piece("Dollapi", "Wardrobe"),
        code: null,
        dimensionsText: "240x300",
        priceEur: 2290,
      },
      {
        label: piece("Komoda", "Chest of drawers"),
        code: null,
        dimensionsText: "180x100",
        priceEur: 1115,
      },
      {
        label: piece("Komodinat", "Night stands"),
        code: null,
        dimensionsText: "45x60",
        priceEur: 260,
      },
      {
        label: piece("Mveshje muri", "Wall panelling"),
        code: null,
        dimensionsText: "240x330",
        priceEur: 1490,
      },
    ],
    set: "i plotë",
    setPriceEur: 6025,
    details: [piece("Kodi i dhomës: 4875", "Room code: 4875")],
    source: "Showroom price tag (Showroom/Dhoma Gjumi/Stina/price.JPG), 2026-10-26",
  },
  "Bedroom/Umbra": {
    variants: [
      { label: piece("Shtrati", "Bed"), code: null, dimensionsText: "160x200", priceEur: 868 },
      { label: piece("Ormani", "Wardrobe"), code: null, dimensionsText: "235x280", priceEur: 1344 },
      {
        label: piece("Komoda", "Chest of drawers"),
        code: null,
        dimensionsText: "50x110",
        priceEur: 504,
      },
      {
        label: piece("Komodinat", "Night stands"),
        code: null,
        dimensionsText: "50x60",
        priceEur: 408,
      },
    ],
    set: "i plotë",
    setPriceEur: 3124,
    notes: [
      piece(
        "Katalogu i vjetër (Bed.pdf) shkruante “2611€”; etiketa në sallon (2026-10-26) jep 3124 €. Kodi i dhomës nuk lexohet në foton e etiketës.",
        "The old catalog (Bed.pdf) showed “2611€”; the showroom tag (2026-10-26) gives €3124. The room code is not readable on the tag photo.",
      ),
    ],
    source:
      "Showroom price tag (Showroom/Dhoma Gjumi/Umbra/Price.jpeg), 2026-10-26; dimensions also in Bed.pdf, p. 1",
  },
  "Bedroom/Aspen": {
    variants: [
      {
        label: piece("Dollapi", "Wardrobe"),
        code: null,
        dimensionsText: "270x230",
        priceEur: 1378,
      },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "160x200",
        priceEur: 796,
      },
      {
        label: piece("Komoda me pasqyrë", "Chest of drawers with mirror"),
        code: null,
        priceEur: 468,
      },
      { label: piece("Komodinat (2 copë)", "Night stands (2 pcs)"), code: null, priceEur: 336 },
    ],
    set: "i plotë",
    setPriceEur: 2978,
    source: BEDROOM_PRICE_LIST,
  },
  "Bedroom/Line": {
    variants: [
      {
        label: piece("Dollapi", "Wardrobe"),
        code: null,
        dimensionsText: "270x230",
        priceEur: 1257,
      },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "160x200",
        priceEur: 803,
      },
      {
        label: piece("Komoda me pasqyrë", "Chest of drawers with mirror"),
        code: null,
        priceEur: 551,
      },
      { label: piece("Komodinat (2 copë)", "Night stands (2 pcs)"), code: null, priceEur: 346 },
    ],
    set: "i plotë",
    setPriceEur: 2957,
    source: BEDROOM_PRICE_LIST,
  },
  "Bedroom/Melisa": {
    variants: [
      { label: piece("Dollapi", "Wardrobe"), code: null, dimensionsText: "250x200", priceEur: 756 },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "160x200",
        priceEur: 624,
      },
      {
        label: piece("Komoda me pasqyrë", "Chest of drawers with mirror"),
        code: null,
        priceEur: 396,
      },
      { label: piece("Komodinat (2 copë)", "Night stands (2 pcs)"), code: null, priceEur: 180 },
    ],
    set: "i plotë",
    setPriceEur: 1956,
    notes: [piece("Në listën e çmimeve quhet “MELISSA”.", "Called “MELISSA” in the price list.")],
    source: BEDROOM_PRICE_LIST,
  },
  "Bedroom/Oasis": {
    variants: [
      { label: piece("Dollapi", "Wardrobe"), code: null, dimensionsText: "250x220", priceEur: 860 },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "160x200",
        priceEur: 580,
      },
      {
        label: piece("Komoda me pasqyrë", "Chest of drawers with mirror"),
        code: null,
        priceEur: 320,
      },
      { label: piece("Komodinat (2 copë)", "Night stands (2 pcs)"), code: null, priceEur: 330 },
    ],
    set: "i plotë",
    setPriceEur: 2090,
    source: BEDROOM_PRICE_LIST,
  },
  "Bedroom/Relieve": {
    variants: [
      {
        label: piece("Dollapi", "Wardrobe"),
        code: null,
        dimensionsText: "250x220",
        priceEur: 1501,
      },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "160x200",
        priceEur: 765,
      },
      {
        label: piece("Komoda me pasqyrë", "Chest of drawers with mirror"),
        code: null,
        priceEur: 318,
      },
      { label: piece("Komodinat (2 copë)", "Night stands (2 pcs)"), code: null, priceEur: 270 },
    ],
    set: "i plotë",
    setPriceEur: 2854,
    notes: [piece("Në listën e çmimeve quhet “RELIEV”.", "Called “RELIEV” in the price list.")],
    source: BEDROOM_PRICE_LIST,
  },
  "Bedroom/Solo": {
    variants: [
      {
        label: piece("Dollapi", "Wardrobe"),
        code: null,
        dimensionsText: "273x230",
        priceEur: 1386,
      },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "160x200",
        priceEur: 1068,
      },
      {
        label: piece("Komoda me pasqyrë", "Chest of drawers with mirror"),
        code: null,
        priceEur: 564,
      },
      { label: piece("Komodinat (2 copë)", "Night stands (2 pcs)"), code: null, priceEur: 456 },
    ],
    set: "i plotë",
    setPriceEur: 3474,
    source: BEDROOM_PRICE_LIST,
  },
  "Bedroom/Zen": {
    variants: [
      {
        label: piece("Dollapi", "Wardrobe"),
        code: null,
        dimensionsText: "250x230",
        priceEur: 1367,
      },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "160x200",
        priceEur: 1176,
      },
      {
        label: piece("Komoda me pasqyrë", "Chest of drawers with mirror"),
        code: null,
        priceEur: 708,
      },
      { label: piece("Komodinat (2 copë)", "Night stands (2 pcs)"), code: null, priceEur: 456 },
    ],
    set: "i plotë",
    setPriceEur: 3707,
    source: BEDROOM_PRICE_LIST,
  },
  "Bedroom/Hera": bedroom(["254x230", 864], 588, ["Komoda me pasqyrë", 354], 204, 2010),
  "Bedroom/Casone": {
    ...bedroom(["225x230", 1166], 476, ["Komoda me pasqyrë", 451], 329, 2422),
    notes: [
      piece(
        "Me dyshek Magniflex në vend të Almero: 3368 € (+946 €).",
        "With a Magniflex mattress instead of Almero: 3368 € (+946 €).",
      ),
    ],
  },
  "Bedroom/Justinian": {
    ...bedroom(["332x226", 864], 552, ["Komoda me pasqyrë", 312]),
    notes: [
      piece(
        "Lista e çmimeve nuk jep çmim për setin; komodinat janë 0 € (nuk janë pjesë e setit).",
        "The price list gives no set price; the night stands are 0 € (not part of the set).",
      ),
    ],
  },
  "Bedroom/Bora": bedroom(["230x270", 1297], 983, ["Komoda me pasqyrë", 707], 320, 3307),
  "Bedroom/Theresa": bedroom(
    ["250x230", 1128],
    690,
    ["Komoda me pasqyrë", 462, "100x50"],
    192,
    2472,
  ),
  "Bedroom/Ena": bedroom(["270x230", 1344], 670, ["Komoda e madhe", 478, "120x46"], 346, 2838),
  "Kids Bedroom/Indigo": {
    variants: [
      {
        label: piece("Dollapi me varëse", "Wardrobe with hanging rail"),
        code: null,
        dimensionsText: "90x210",
        priceEur: 310,
      },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "80x200",
        priceEur: 390,
      },
      {
        label: piece("Tavolina e punës", "Desk"),
        code: null,
        dimensionsText: "77x110",
        priceEur: 214,
      },
      {
        label: piece("Dollapi me rafte", "Shelf cabinet"),
        code: null,
        dimensionsText: "80x200",
        priceEur: 330,
      },
    ],
    set: "i plotë",
    setPriceEur: 1244,
    source: BEDROOM_PRICE_LIST,
  },
  "Kids Bedroom/Regina": {
    variants: [
      { label: piece("Dollapi", "Wardrobe"), code: null, dimensionsText: "154x215", priceEur: 480 },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "100x200",
        priceEur: 630,
      },
      {
        label: piece("Tavolina e punës", "Desk"),
        code: null,
        dimensionsText: "154x46",
        priceEur: 276,
      },
      { label: piece("Komodinat (2 copë)", "Night stands (2 pcs)"), code: null, priceEur: 96 },
    ],
    set: "i plotë",
    setPriceEur: 1482,
    source: BEDROOM_PRICE_LIST,
  },
  "Kids Bedroom/Nina": {
    variants: [
      { label: piece("Dollapi", "Wardrobe"), code: null, dimensionsText: "150x210", priceEur: 600 },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "90x200",
        priceEur: 434,
      },
      {
        label: piece("Komoda me pasqyrë", "Chest of drawers with mirror"),
        code: null,
        priceEur: 248,
      },
      { label: piece("Komodinat (2 copë)", "Night stands (2 pcs)"), code: null, priceEur: 101 },
      { label: piece("Rafti", "Shelf"), code: null, priceEur: 190 },
    ],
    set: "i plotë",
    setPriceEur: 1573,
    source: BEDROOM_PRICE_LIST,
  },
  "Kids Bedroom/Kanarine": {
    variants: [
      { label: piece("Dollapi", "Wardrobe"), code: null, dimensionsText: "139x200", priceEur: 456 },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "120x200",
        priceEur: 515,
      },
      {
        label: piece("Tavolina e punës", "Desk"),
        code: null,
        dimensionsText: "139x52x190",
        priceEur: 312,
      },
      { label: piece("Komodina", "Night stand"), code: null, priceEur: 78 },
      { label: piece("Komoda", "Chest of drawers"), code: null, priceEur: 238 },
    ],
    set: "i plotë",
    setPriceEur: 1599,
    notes: [piece("Në listën e çmimeve quhet “KANARINA”.", "Called “KANARINA” in the price list.")],
    source: BEDROOM_PRICE_LIST,
  },
  "Kids Bedroom/Ivo": {
    variants: [
      { label: piece("Dollapi", "Wardrobe"), code: null, dimensionsText: "135x200", priceEur: 275 },
      {
        label: piece("Shtrati me dyshek Almero", "Bed with Almero mattress"),
        code: null,
        dimensionsText: "100x200",
        priceEur: 522,
      },
      {
        label: piece("Komoda me pasqyrë", "Chest of drawers with mirror"),
        code: null,
        priceEur: 148,
      },
      { label: piece("Komodinat (2 copë)", "Night stands (2 pcs)"), code: null, priceEur: 90 },
      {
        label: piece("Raftet mbi tavolinën e punës", "Shelves above the desk"),
        code: null,
        priceEur: 114,
      },
    ],
    set: "i plotë",
    setPriceEur: 1149,
    source: BEDROOM_PRICE_LIST,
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
    m2PriceEur: 440,
    chairPhotos: rooms(2, [
      "Almira",
      "Bruno",
      "Hilton",
      "Olea",
      "Madam",
      "Mara",
      "Mona",
      "Nirvana B",
      "Ola",
      "Pandora",
      "Plyde",
      "Riga",
      "Santa",
      "Valerie",
    ]),
    variants: [
      {
        label: piece("Tavolinë", "Table"),
        code: "F11791",
        dimensionsText: "90x160",
        priceEur: 633,
      },
      {
        label: piece("Tavolinë", "Table"),
        code: "F11791",
        dimensionsText: "90x140",
        priceEur: 553,
      },
      {
        label: piece("Tavolinë", "Table"),
        code: "F11791",
        dimensionsText: "90x180",
        priceEur: 712,
      },
      {
        label: piece("Tavolinë", "Table"),
        code: "F11791",
        dimensionsText: "100x200",
        priceEur: 879,
      },
    ],
    options: [
      {
        group: piece("Pllaka", "Top"),
        values: [piece("MDF", "MDF"), piece("QUARTZ", "QUARTZ"), piece("LAMINAM", "LAMINAM")],
      },
    ],
    source:
      "Showroom price tag (Showroom/Tryezari/Ada/price.JPG), 2026-11-13; top options from Dining Table Finale.pdf, p. 4",
  },
  "Dinning Tabble/Era": {
    m2PriceEur: 457, // owner, 2026-11-13: the sheet's 502 is wrong
    chairPhotos: rooms(1, [
      "Almira",
      "Bruno",
      "Hilton",
      "Madam",
      "Mara",
      "Mona",
      "Nirvana B",
      "Ola",
      "Olea",
      "Pandora",
      "Plyde",
      "Riga",
      "Santa",
      "Style",
      "Valerie",
    ]),
    variants: [
      {
        label: piece("Tavolinë", "Table"),
        code: "F21134",
        dimensionsText: "110x200",
        priceEur: 1005,
      },
      {
        label: piece("Tavolinë", "Table"),
        code: "F21134",
        dimensionsText: "110x180",
        priceEur: 904,
      },
      {
        label: piece("Tavolinë", "Table"),
        code: "F21134",
        dimensionsText: "90x160",
        priceEur: 756,
      },
      {
        label: piece("Tavolinë", "Table"),
        code: "F21134",
        dimensionsText: "90x140",
        priceEur: 661,
      },
    ],
    source: "Showroom price tag (Showroom/Tryezari/Era/price.JPG), 2026-11-13",
  },
  "Dinning Tabble/Mea La Te": {
    m2PriceEur: 827,
    chairPhotos: rooms(1, [
      "Almira",
      "Bruno",
      "Hilton",
      "Madam",
      "Mara",
      "Mona",
      "Nirvana B",
      "Ola",
      "Olea",
      "Pandora",
      "Plyde",
    ]),
    variants: [
      { label: piece("Tavolinë", "Table"), code: "4504", dimensionsText: "90x180", priceEur: 1340 },
    ],
    source: "Showroom price tag (Showroom/Tryezari/Mea La Te/price.JPG), 2026-11-13",
  },
  "Dinning Tabble/Lisa": {
    m2PriceEur: 406,
    chairPhotos: numbered([
      "Almira",
      "Bruno",
      "Hilton",
      "Madam",
      "Mara",
      "Mona",
      "Nirvana B",
      "Ola",
      "Olea",
      "Pandora",
      "Plyde",
      "Polli",
      "Riga",
      "Santa",
      "Style",
      "Valerie",
    ]),
    variants: [
      {
        label: piece("Tavolinë", "Table"),
        code: "F21491",
        dimensionsText: "100x200",
        priceEur: 813,
      },
    ],
    options: [
      {
        group: piece("Pllaka", "Top"),
        values: [piece("MDF", "MDF"), piece("QUARTZ", "QUARTZ"), piece("LAMINAM", "LAMINAM")],
      },
    ],
    source:
      "Showroom price tag (Showroom/Tryezari/Lisa/IMG_7924.JPG), 2026-12-25; top options from Dining Table Finale.pdf, p. 5",
  },
  "Dinning Tabble/Mondo": {
    m2PriceEur: 827,
    chairPhotos: numbered([
      "Almira",
      "Bruno",
      "Hilton",
      "Madam",
      "Mara",
      "Mona",
      "Nirvana B",
      "Ola",
      "Olea",
      "Pandora",
      "Plyde",
      "Riga",
      "Santa",
      "Style",
      "Valerie",
    ]),
    variants: [
      {
        label: piece("Tavolinë", "Table"),
        code: "41063",
        dimensionsText: "90x180",
        priceEur: 1340,
      },
    ],
    source: "Showroom price tag (Showroom/Tryezari/Mondo/IMG_7944.JPG), 2026-12-25",
  },
  "Dinning Tabble/Nika": {
    m2PriceEur: 351,
    chairPhotos: numbered([
      "Bruno",
      "Madam",
      "Mara",
      "Ola",
      "Almira",
      "Pandora",
      "Riga",
      "Style",
      "Valerie",
      "Nirvana B",
      "Polli",
      "Hilton",
      "Olea",
      "Plyde",
      "Mona",
      "Santa",
    ]),
    variants: [
      {
        label: piece("Tavolinë", "Table"),
        code: "F11801",
        dimensionsText: "90x160",
        priceEur: 506,
      },
      {
        label: piece("Tavolinë", "Table"),
        code: "F11801",
        dimensionsText: "90x140",
        priceEur: 442,
      },
      {
        label: piece("Tavolinë", "Table"),
        code: "F11801",
        dimensionsText: "90x180",
        priceEur: 568,
      },
      {
        label: piece("Tavolinë", "Table"),
        code: "F11801",
        dimensionsText: "100x200",
        priceEur: 702,
      },
    ],
    source: "Showroom price tag (Showroom/Tryezari/Nika/IMG_7948.JPG), 2026-12-25",
  },
  "Dinning Tabble/Valerie K": {
    m2PriceEur: 642,
    chairPhotos: rooms(2, [
      "Style",
      "Madam",
      "Almira",
      "Bruno",
      "Plyde",
      "Ola",
      "Hilton",
      "Nirvana B",
      "Polli",
      "Riga",
      "Mona",
      "Mara",
      "Santa",
      "Olea",
      "Valerie",
      "Pandora",
    ]),
    variants: [
      { label: piece("Tavolinë", "Table"), code: null, dimensionsText: "90x160", priceEur: 925 },
    ],
    source:
      "Showroom price tag (Showroom/Tryezari/Valerie K/price.JPG), 2026-11-13; no code printed",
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

/**
 * Display name from the folder: "C,t Giro" → "Giro", "Walnut_" → "Walnut", "VenturA" → "Ventura",
 * "Oslo M-Gold" → "Oslo M-Gold".
 */
export function nameOf(folder: string): string {
  const raw = (folder.split("/").pop() ?? folder)
    .replace(/^C,t\s+/i, "")
    .replace(/_+$/, "")
    .trim();
  return raw
    .split(/\s+/)
    .map((w) => w.toLowerCase().replace(/(^|-)\p{L}/gu, (c) => c.toUpperCase()))
    .join(" ");
}
