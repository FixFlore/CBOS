// Door configurator rules (ADR-030, amended 2026-10-07: the owner adopted the rules of the
// ciaoberto.hu door configurator, with BertoOS's own catalogue prices). Integer minor units only.
// Shared by the configurator page and the server, so both price identically.
//
// - The catalogue price includes the frame and holds up to 100 cm wide (per leaf) and the
//   door's free height (200 cm, or the door's own standard height when taller — to confirm).
// - Width over 100 cm per leaf (up to 120): +40 €. Height above the free height: +40 €; above
//   240 cm another +40 €. Double and 1.5-leaf doors: the surcharge counts for each leaf (× 2).
// - Concealed hinges are included; visible hinges: −20 € per hinge, 3 per leaf.
// - Tubular chipboard core: +30 €. Fanlight: the door price (catalogue + size surcharges) in
//   proportion to the fanlight's height. Colour (incl. any RAL), frame colour, wall thickness,
//   frame widening and pattern, opening direction and lock: no surcharge.
// - Handles keep their own option prices (an option without a price only as the standard).

/** What kind of door it is (from the Ciao Berto door catalogue; products.door_spec_json). */
export type DoorSpec = {
  leaf: 1 | 1.5 | 2 | "s"; // single, one-and-a-half, double, sliding
  glass: 0 | "i" | "f"; // solid, glass insert, full glass
  veneer?: boolean; // natural wood surface: cannot be painted
  entry?: boolean; // entrance door
  flush?: boolean; // flush with the wall (concealed door)
  top?: boolean; // built with a fanlight
  origOnly?: boolean; // shown and sold in the original finish only (other colours on request)
  nat?: "right"; // the catalogue photo shows a right-hinged door
};
export const DEFAULT_SPEC: DoorSpec = { leaf: 1, glass: 0 };

export const COLORS = [
  { id: "wwhite", hex: "#E5E0DC", ral: "9002", group: "neutral" },
  { id: "lgrey", hex: "#D5D5D3", ral: "7047", group: "neutral" },
  { id: "greige", hex: "#B2A69E", ral: "7036", group: "neutral" },
  { id: "pebble", hex: "#8E7E72", ral: "7048", group: "neutral" },
  { id: "graphite", hex: "#4D474A", ral: "8019", group: "neutral" },
  { id: "black", hex: "#1D1919", ral: "9011", group: "neutral" },
  { id: "navy", hex: "#1A2C47", ral: "5026", group: "accent" },
  { id: "terra", hex: "#B46B3F", ral: "8023", group: "accent" },
  { id: "mustard", hex: "#B77E38", ral: "1011", group: "accent" },
  { id: "sage", hex: "#A9BFB2", ral: "7038", group: "accent" },
  { id: "blue", hex: "#2E79C1", ral: "5015", group: "accent" },
  { id: "red", hex: "#B73C25", ral: "3000", group: "accent" },
] as const;
export const MOTIFS = ["plain", "fluted", "lines", "diamond"] as const;

export type DoorConfig = {
  widthCm: number;
  heightCm: number;
  side: "left" | "right"; // hinges on that side, seen from where the door opens towards you
  color: string; // "orig", a COLORS id, or "ral:7039" (any RAL on request)
  frame: string; // "same" or as color
  wallCm: number;
  frameTopCm: number;
  frameSideCm: number;
  motif: (typeof MOTIFS)[number];
  transom: boolean;
  transomCm: number;
  core: "honeycomb" | "tubular";
  hinge: "hidden" | "visible";
  lock: "key" | "none" | "wc";
};

const EUR = 100;
const WIDE = 40 * EUR;
const TALL = 40 * EUR;
const TUBULAR = 30 * EUR;
const HINGE = 20 * EUR;
const HINGES_PER_LEAF = 3;
const BASE_W = 100;
const BASE_H = 200;
const TALL_2 = 240;
export const FRAME_STD_CM = 7;

const legs = (s: DoorSpec) => (s.leaf === 2 || s.leaf === 1.5 ? 2 : 1);

/** Preset sizes and the production range per kind of door (cm). */
export function sizeRules(s: DoorSpec, std: { widthCm: number; heightCm: number }) {
  const HS = [200, 210, 220, 230, 240, 250, 260, 270];
  const r = s.entry
    ? { w: [90, 100], h: [205, 210], wMin: 80, wMax: 110, hMin: 200, hMax: 230 }
    : s.leaf === 2
      ? { w: [120, 140, 160, 180, 200], h: HS, wMin: 110, wMax: 200, hMin: 190, hMax: 270 }
      : s.leaf === 1.5
        ? { w: [110, 120, 130, 140], h: HS, wMin: 100, wMax: 150, hMin: 190, hMax: 270 }
        : s.top
          ? {
              w: [70, 80, 90, 100, 110],
              h: [240, 250, 260, 270],
              wMin: 60,
              wMax: 110,
              hMin: 230,
              hMax: 270,
            }
          : {
              w: [60, 70, 75, 80, 90, 100, 110, 120],
              h: HS,
              wMin: 50,
              wMax: 120,
              hMin: 190,
              hMax: 270,
            };
  const add = (list: number[], v: number) =>
    list.includes(v) ? list : [...list, v].sort((a, b) => a - b);
  return { ...r, w: add(r.w, std.widthCm), h: add(r.h, std.heightCm) };
}

// Why a choice is not possible for this door (a message key), or null.
export const colorBlock = (s: DoorSpec) =>
  s.veneer
    ? "veneer"
    : s.glass === "f"
      ? "glass"
      : s.entry
        ? "entry"
        : s.origOnly
          ? "orig_only"
          : null;
export const frameBlock = (s: DoorSpec) => colorBlock(s) ?? (s.leaf === "s" ? "slide_frame" : null);
export const transomBlock = (s: DoorSpec) =>
  s.top ? "transom_built" : s.leaf === "s" ? "transom_slide" : null;
export const coreBlock = (s: DoorSpec) =>
  s.glass === "f" ? "glass_core" : s.entry ? "entry_core" : null;
export function hingeBlock(h: DoorConfig["hinge"], s: DoorSpec) {
  if (s.leaf === "s") return "slide_hinge";
  if (s.glass === "f" && h === "hidden") return "glass_hinge";
  if (s.flush && h === "visible") return "flush_hinge";
  return null;
}
export function lockBlock(l: DoorConfig["lock"], s: DoorSpec) {
  if (s.entry && l !== "key") return "entry_lock";
  if (s.leaf === "s" && l === "key") return "slide_lock";
  return null;
}

/** The door's standard configuration (the price on the catalogue). */
export function standardConfig(
  s: DoorSpec,
  std: { widthCm: number; heightCm: number },
): DoorConfig {
  return normalize(s, {
    widthCm: std.widthCm,
    heightCm: std.heightCm,
    side: "left",
    color: "orig",
    frame: "same",
    wallCm: 12,
    frameTopCm: FRAME_STD_CM,
    frameSideCm: FRAME_STD_CM,
    motif: "plain",
    transom: false,
    transomCm: 40,
    core: "honeycomb",
    hinge: "hidden",
    lock: "key",
  });
}

/** Replaces choices this door does not allow with the allowed default. */
export function normalize(s: DoorSpec, c: DoorConfig): DoorConfig {
  const widened = c.frameTopCm > FRAME_STD_CM || c.frameSideCm > FRAME_STD_CM;
  return {
    ...c,
    color: colorBlock(s) ? "orig" : c.color,
    frame: frameBlock(s) ? "same" : c.frame,
    motif: widened ? c.motif : "plain",
    transom: transomBlock(s) ? false : c.transom,
    core: coreBlock(s) ? "honeycomb" : c.core,
    hinge: hingeBlock(c.hinge, s) ? (c.hinge === "hidden" ? "visible" : "hidden") : c.hinge,
    lock: lockBlock(c.lock, s) ? (s.entry ? "key" : "none") : c.lock,
  };
}

/** Out-of-range sizes and measures (a message key), or null. */
export function configProblem(
  s: DoorSpec,
  std: { widthCm: number; heightCm: number },
  c: DoorConfig,
) {
  const r = sizeRules(s, std);
  const whole = (n: number) => Number.isInteger(n);
  if (![c.widthCm, c.heightCm, c.wallCm, c.frameTopCm, c.frameSideCm, c.transomCm].every(whole))
    return "whole_cm";
  if (c.widthCm < r.wMin || c.widthCm > r.wMax || c.heightCm < r.hMin || c.heightCm > r.hMax)
    return "size_range";
  if (c.wallCm < 8 || c.wallCm > 50) return "wall_range";
  if ([c.frameTopCm, c.frameSideCm].some((v) => v < FRAME_STD_CM || v > 50)) return "frame_range";
  if (c.transom && (c.transomCm < 30 || c.transomCm > 80)) return "transom_range";
  return null;
}

export type PriceLine = { key: string; minor: number; n?: number };

/** Unit price with its itemised lines (local VAT-inclusive minor units). */
export function priceDoor(
  s: DoorSpec,
  std: { widthCm: number; heightCm: number },
  baseMinor: number,
  c: DoorConfig,
): { unitMinor: number; lines: PriceLine[] } {
  const lines: PriceLine[] = [{ key: "base", minor: baseMinor }];
  const n = legs(s);
  const leafW = s.leaf === 2 ? c.widthCm / 2 : s.leaf === 1.5 ? (c.widthCm * 2) / 3 : c.widthCm;
  let size = 0;
  if (leafW > BASE_W) {
    lines.push({ key: "wide", minor: WIDE * n, n: c.widthCm });
    size += WIDE * n;
  }
  const freeH = Math.max(BASE_H, std.heightCm);
  const steps = (c.heightCm > freeH ? 1 : 0) + (freeH < TALL_2 && c.heightCm > TALL_2 ? 1 : 0);
  if (steps) {
    lines.push({ key: "tall", minor: TALL * steps * n, n: c.heightCm });
    size += TALL * steps * n;
  }
  if (c.core === "tubular" && !coreBlock(s)) lines.push({ key: "tubular", minor: TUBULAR });
  if (c.hinge === "visible" && !hingeBlock("visible", s) && !hingeBlock("hidden", s))
    lines.push({
      key: "hinge_visible",
      minor: -HINGE * HINGES_PER_LEAF * n,
      n: HINGES_PER_LEAF * n,
    });
  if (c.transom && !transomBlock(s))
    lines.push({
      key: "transom",
      minor: Math.round(((baseMinor + size) * c.transomCm) / c.heightCm),
      n: c.transomCm,
    });
  return { unitMinor: lines.reduce((t, l) => t + l.minor, 0), lines };
}

/** Price added by a handle: 0 for the door's standard value, else the value's full price. */
export function optionPriceMinor(
  chosenId: number,
  standardId: number | null,
  priceMinor: number | null,
): number | null {
  return chosenId === standardId ? 0 : priceMinor;
}
