import type { Sketch } from "./dimension-sketch";
import type { SwatchArt } from "./swatch";

/** One size/piece of a product, already localized and formatted by the page. */
export type PanelVariant = {
  label: string;
  code: string | null;
  price: string | null;
  dimsShort: string | null; // e.g. "330 × 100 cm"
  sketch: Sketch | null; // sofas/armchairs with printed sizes
  sketchLabel: string; // accessible description of the sketch
};

export type PanelUpholstery = {
  name: string;
  collection: string;
  kind: "fabric" | "leather";
  type: string;
  swatch: SwatchArt;
  test: boolean;
};
