// Kitchen 3D configurator (owner, 2026-11-25): a catalogue to show the kitchen designs and adjust
// them roughly — NOT for buying; the client then goes to the designers. Each option is a rendered
// transparent layer in the image library: <design folder>/3D/<view>/<group>_<id>.png, stacked
// over <view>/bg.png. Labels: i18n "kitchens.opt_<group>_<id>".

export const KITCHEN_VIEWS = ["front", "island", "34"] as const;
export type KitchenView = (typeof KITCHEN_VIEWS)[number];

/** How a swatch is drawn (SVG, no style attributes — CSP). */
export type Swatch =
  | { kind: "color"; hex: string }
  | { kind: "wood"; light: string; dark: string }
  | { kind: "stone"; base: string; speck: string }
  | { kind: "none" };

export type KitchenGroup = {
  key: "front" | "wall" | "top" | "handle";
  options: { id: string; swatch: Swatch }[];
  /** An option with no layer (e.g. no handles). */
  empty?: string;
};

export const KITCHEN_GROUPS: KitchenGroup[] = [
  {
    key: "front",
    options: [
      { id: "white", swatch: { kind: "color", hex: "#E9E7E2" } },
      { id: "cashmere", swatch: { kind: "color", hex: "#D6CCBF" } },
      { id: "sage", swatch: { kind: "color", hex: "#A7B197" } },
      { id: "graphite", swatch: { kind: "color", hex: "#4A4B4D" } },
      { id: "black", swatch: { kind: "color", hex: "#141414" } },
      { id: "navy", swatch: { kind: "color", hex: "#1F2B3B" } },
    ],
  },
  {
    key: "wall",
    options: [
      { id: "black", swatch: { kind: "color", hex: "#141414" } },
      { id: "oak", swatch: { kind: "wood", light: "#C9A57A", dark: "#A47E55" } },
      { id: "walnut", swatch: { kind: "wood", light: "#6B4A33", dark: "#4A3122" } },
    ],
  },
  {
    key: "top",
    options: [
      { id: "granite", swatch: { kind: "stone", base: "#0B0B0D", speck: "#9A968E" } },
      { id: "marble", swatch: { kind: "stone", base: "#E6E3DD", speck: "#8A867E" } },
      { id: "oak", swatch: { kind: "wood", light: "#C29A6B", dark: "#9C7449" } },
    ],
  },
  {
    key: "handle",
    empty: "gola",
    options: [
      { id: "gola", swatch: { kind: "none" } },
      { id: "black", swatch: { kind: "color", hex: "#151515" } },
      { id: "steel", swatch: { kind: "color", hex: "#B9BCBE" } },
    ],
  },
];

export const KITCHEN_DEFAULTS: Record<KitchenGroup["key"], string> = {
  front: "white",
  wall: "black",
  top: "granite",
  handle: "gola",
};
