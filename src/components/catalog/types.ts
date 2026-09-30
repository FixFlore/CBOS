import type { Sketch } from "./dimension-sketch";
import type { SwatchArt } from "./swatch";

/** One size/piece of a product, already localized and formatted by the page. */
export type PanelVariant = {
  label: string;
  code: string | null;
  price: string | null; // with fabric
  priceLeather: string | null; // null = no separate leather price (prototype categories)
  dimsShort: string | null; // e.g. "330 × 100 × 80 cm"
  sketch: Sketch | null; // sofas/armchairs with printed sizes
  sketchLabel: string; // accessible description of the sketch
};

/** Whole-set price with the price of each piece (null = not known yet). */
export type PanelSetPrice = {
  label: string;
  totalLabel: string;
  price: string | null;
  priceLeather: string | null;
  note: string;
  awaiting: string;
  pieces: { label: string; price: string | null; priceLeather: string | null }[];
};

export type PanelUpholstery = {
  name: string;
  collection: string;
  kind: "fabric" | "leather";
  type: string;
  swatch: SwatchArt;
  test: boolean;
};
