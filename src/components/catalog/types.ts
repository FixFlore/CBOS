import type { Sketch } from "./dimension-sketch";
import type { SwatchArt } from "./swatch";

/** One size/piece of a product, already localized and formatted by the page. */
export type PanelVariant = {
  sellableId?: number; // database sofas: can be added to an offer
  label: string;
  code: string | null;
  price: string | null; // with fabric
  priceEur?: number | null; // dining: whole euros, for the table + chairs total
  priceLeather: string | null; // null = no separate leather price (prototype categories)
  dimsShort: string | null; // e.g. "330 × 100 × 80 cm"
  sketch: Sketch | null; // sofas/armchairs with printed sizes
  sketchLabel: string; // accessible description of the sketch
  sketchPhotoId?: number | null; // the owner's own sketch image (shown instead of the drawing)
  photoId?: number | null; // this piece's own photo: the gallery shows it when the piece is chosen
};

/** Whole-set price with the price of each piece (null = not known yet). */
export type PanelSetPrice = {
  sellableId?: number;
  label: string;
  totalLabel: string;
  price: string | null;
  priceLeather: string | null;
  note: string;
  awaiting: string;
  pieces: { label: string; price: string | null; priceLeather: string | null }[];
};

/** Draft offers the user may add to (database sofas only). */
export type PanelOfferTarget = {
  locale: string;
  drafts: { id: number; label: string }[];
  newOfferHref: string;
  cartHref: string;
  productName: string;
};

export type PanelUpholstery = {
  name: string;
  collection: string;
  kind: "fabric" | "leather";
  type: string;
  swatch: SwatchArt;
  test: boolean;
};
