import type { ReactNode } from "react";

// Spec-sheet style line drawing of a straight sofa or armchair: front view + side view with
// dimension lines. The outline follows the model's style (arms, back, base) chosen from its photos;
// only the labelled numbers are data. Unknown sizes show "?" and use a neutral drawing value.

export type SofaStyle = {
  arm: "pillow" | "track" | "rolled" | "tub" | "shelf" | "slim";
  back: "rounded" | "cushions" | "tufted" | "headrest" | "low";
  base: "plinth" | "wood" | "metal" | "sled";
};

export const DEFAULT_STYLE: SofaStyle = { arm: "track", back: "cushions", base: "wood" };

const NOMINAL_DEPTH = 95; // drawing only, never shown as a number
const GAP = 45; // cm between front and side view
const VW = 640;
const M = { left: 70, right: 24, top: 52, bottom: 48 };
const MAX_H = 230; // px for the sofa height

type Px = { L: number; T: number; R: number; B: number };
type Radii = [tl: number, tr: number, br: number, bl: number];

/** Rounded rectangle with individual corner radii (px). */
function rr({ L, T, R, B }: Px, [tl, tr, br, bl]: Radii) {
  const m = Math.min((R - L) / 2, (B - T) / 2);
  const clamp = (r: number) => Math.max(0, Math.min(r, m));
  const [a, b, c, d] = [clamp(tl), clamp(tr), clamp(br), clamp(bl)];
  return (
    `M${L + a},${T}H${R - b}Q${R},${T} ${R},${T + b}V${B - c}Q${R},${B} ${R - c},${B}` +
    `H${L + d}Q${L},${B} ${L},${B - d}V${T + a}Q${L},${T} ${L + a},${T}Z`
  );
}

export function SofaElevation({
  sketch,
  ariaLabel,
  unknown,
  bare = false,
}: {
  sketch: { w: number; h: number; d: number | null; style?: SofaStyle };
  ariaLabel: string;
  unknown: string;
  /** Outline only, without dimension lines (small drawings in the catalog document). */
  bare?: boolean;
}) {
  const style = sketch.style ?? DEFAULT_STYLE;
  const W = sketch.w;
  const H = sketch.h;
  const D = sketch.d ?? NOMINAL_DEPTH;
  const k = Math.min((VW - M.left - M.right) / (W + GAP + D), MAX_H / H);
  const ox = M.left + (VW - M.left - M.right - (W + GAP + D) * k) / 2;
  const floor = M.top + H * k;
  const vh = Math.round(floor + M.bottom);
  const sx = ox + (W + GAP) * k; // side view origin

  // Front view (x across the sofa) and side view (x from back to front), both in cm.
  const box = (x0: number, y0: number, x1: number, y1: number, ox0 = ox): Px => ({
    L: ox0 + x0 * k,
    R: ox0 + x1 * k,
    T: floor - y1 * k,
    B: floor - y0 * k,
  });
  const X = (x: number) => ox + x * k;
  const Y = (y: number) => floor - y * k;

  // Proportions (cm), per style.
  const base = { plinth: 8, wood: 15, metal: 13, sled: 13 }[style.base];
  const seat = H * 0.45;
  const cushionT = 12;
  const armShare = { pillow: 0.13, track: 0.09, rolled: 0.11, tub: 0.12, shelf: 0.1, slim: 0.05 }[
    style.arm
  ];
  const armMin = { pillow: 18, track: 12, rolled: 16, tub: 16, shelf: 14, slim: 6 }[style.arm];
  const armW = Math.min(Math.max(W * armShare, armMin), W * 0.22);
  const armTop =
    H * { pillow: 0.72, track: 0.62, rolled: 0.8, tub: 0.86, shelf: 0.6, slim: 0.58 }[style.arm];
  const inL = armW;
  const inR = W - armW;
  const inner = inR - inL;
  const seats = Math.max(1, Math.round(inner / 65));

  const front: ReactNode[] = [];
  const side: ReactNode[] = [];
  const shape = (d: string, key: string, fill = "var(--color-paper)") => (
    <path key={key} d={d} fill={fill} />
  );
  const ink = "var(--color-ink)";

  // --- back ---
  const backL = armW * 0.5;
  const backR = W - armW * 0.5;
  if (style.back === "rounded") {
    const mods = Math.max(1, Math.round(inner / 110));
    const mw = (backR - backL) / mods;
    for (let i = 0; i < mods; i++) {
      const r = Math.min(mw * 0.35, (H - seat) * 0.9) * k;
      front.push(
        shape(
          rr(box(backL + i * mw + 0.5, seat - 4, backL + (i + 1) * mw - 0.5, H), [r, r, 0, 0]),
          `bk${i}`,
        ),
      );
    }
  } else if (style.back === "cushions") {
    front.push(shape(rr(box(backL, seat - 4, backR, H * 0.8), [4, 4, 0, 0]), "bkf"));
    const cw = inner / seats;
    for (let i = 0; i < seats; i++)
      front.push(
        shape(
          rr(box(inL + i * cw - 1, seat - 2, inL + (i + 1) * cw + 1, H), [9, 9, 4, 4]),
          `bkc${i}`,
        ),
      );
  } else if (style.back === "tufted") {
    const top = box(backL, seat - 4, backR, H);
    front.push(
      <path
        key="bkt"
        d={`M${top.L},${top.B}V${top.T + 6}Q${(top.L + top.R) / 2},${top.T - 8} ${top.R},${top.T + 6}V${top.B}Z`}
        fill="var(--color-paper)"
      />,
    );
    for (const [row, y] of [H * 0.66, H * 0.84].entries())
      for (let x = inL + 10 + (row % 2) * 10; x < inR - 6; x += 20)
        front.push(
          <circle
            key={`bt${row}-${x}`}
            cx={X(x)}
            cy={Y(y)}
            r={Math.max(1.2, 0.9 * k)}
            fill={ink}
          />,
        );
  } else if (style.back === "headrest") {
    front.push(shape(rr(box(backL, seat - 4, backR, H * 0.78), [3, 3, 0, 0]), "bkh"));
    const cw = inner / seats;
    for (let i = 0; i < seats; i++)
      front.push(
        shape(
          rr(box(inL + i * cw + 1.5, H * 0.8, inL + (i + 1) * cw - 1.5, H), [6, 6, 3, 3]),
          `hr${i}`,
        ),
      );
  } else {
    front.push(shape(rr(box(backL, seat - 4, backR, H), [4, 4, 0, 0]), "bkl"));
  }

  // --- seat ---
  if (style.back === "rounded") {
    const mods = Math.max(1, Math.round(inner / 110));
    const mw = (inR - inL + armW * 0.6) / mods;
    const x0 = inL - armW * 0.3;
    for (let i = 0; i < mods; i++)
      front.push(
        shape(
          rr(box(x0 + i * mw + 0.5, base, x0 + (i + 1) * mw - 0.5, seat), [12, 12, 8, 8]),
          `sm${i}`,
        ),
      );
  } else {
    front.push(shape(rr(box(inL, base, inR, seat - cushionT), [0, 0, 2, 2]), "sb"));
    const cw = inner / seats;
    for (let i = 0; i < seats; i++)
      front.push(
        shape(
          rr(
            box(inL + i * cw + 0.5, seat - cushionT, inL + (i + 1) * cw - 0.5, seat),
            [5, 5, 3, 3],
          ),
          `sc${i}`,
        ),
      );
  }

  // --- arms (left, right mirrored) ---
  for (const [side_, x0] of [
    ["l", 0],
    ["r", inR],
  ] as const) {
    const a = box(x0, base, x0 + armW, armTop);
    const outer = side_ === "l";
    const big = armW * k;
    const radii: Radii =
      style.arm === "pillow"
        ? [big / 2, big / 2, 8, 8]
        : style.arm === "tub"
          ? outer
            ? [big, 4, 2, 2]
            : [4, big, 2, 2]
          : style.arm === "slim"
            ? [2, 2, 1, 1]
            : [3, 3, 2, 2];
    if (style.arm === "rolled") {
      front.push(shape(rr({ ...a, T: a.T + armW * 0.35 * k }, [2, 2, 2, 2]), `arm${side_}`));
      front.push(
        <ellipse
          key={`roll${side_}`}
          cx={outer ? a.L + big * 0.42 : a.R - big * 0.42}
          cy={a.T + armW * 0.35 * k}
          rx={big * 0.62}
          ry={armW * 0.36 * k}
          fill="var(--color-paper)"
        />,
      );
    } else {
      front.push(shape(rr(a, radii), `arm${side_}`));
    }
    if (style.arm === "shelf")
      front.push(
        <rect
          key={`nich${side_}`}
          x={a.L + big * 0.18}
          y={a.T + (a.B - a.T) * 0.28}
          width={big * 0.64}
          height={(a.B - a.T) * 0.6}
          fill={ink}
          fillOpacity={0.08}
        />,
      );
  }

  // --- base / legs ---
  const legs = (xs: number[], toPx: (x: number) => number, keyP: string) =>
    xs.map((x) => {
      const cx = toPx(x);
      const b = floor;
      const t = Y(base);
      if (style.base === "wood")
        return (
          <path
            key={`${keyP}${x}`}
            d={`M${cx - 3.2 * k},${t}L${cx + 3.2 * k},${t}L${cx + 1.4 * k},${b}L${cx - 1.4 * k},${b}Z`}
            fill={ink}
          />
        );
      if (style.base === "metal")
        return (
          <rect
            key={`${keyP}${x}`}
            x={cx - 1.2 * k}
            y={t}
            width={2.4 * k}
            height={b - t}
            fill={ink}
          />
        );
      return (
        <path
          key={`${keyP}${x}`}
          d={`M${cx - 9 * k},${t}L${cx},${b}L${cx + 9 * k},${t}`}
          fill="none"
          stroke={ink}
          strokeWidth={Math.max(1.5, 1.4 * k)}
        />
      );
    });
  if (style.base === "plinth") {
    front.push(shape(rr(box(W * 0.06, 0, W * 0.94, base), [2, 2, 1, 1]), "plinth", ink));
  } else {
    const xs =
      style.base === "sled" ? [W * 0.18, W * 0.82] : [4, W - 4, ...(W > 200 ? [W / 2] : [])];
    front.unshift(...legs(xs, X, "lg"));
  }

  // --- side view (x: 0 = back, D = front) ---
  const sbox = (x0: number, y0: number, x1: number, y1: number) => box(x0, y0, x1, y1, sx);
  const backT = D * 0.28;
  side.push(shape(rr(sbox(backT * 0.6, base, D, seat), [8, 8, 4, 4]), "sseat"));
  const backR_ = style.back === "rounded" ? backT * k : style.back === "tufted" ? 10 : 5;
  side.push(
    shape(
      rr(sbox(0, base, backT, style.back === "headrest" ? H * 0.78 : H), [backR_, backR_, 2, 2]),
      "sback",
    ),
  );
  if (style.back === "headrest")
    side.push(shape(rr(sbox(backT * 0.2, H * 0.8, backT * 1.1, H), [6, 6, 3, 3]), "shr"));
  if (style.back === "cushions")
    side.push(shape(rr(sbox(backT * 0.7, seat - 2, backT * 1.6, H), [10, 10, 4, 4]), "scush"));
  const sa = sbox(0, base, D, armTop);
  const armR: Radii =
    style.arm === "pillow"
      ? [((armTop - base) * k) / 2, ((armTop - base) * k) / 2, 10, 10]
      : style.arm === "tub"
        ? [12, 20, 2, 2]
        : [3, 3, 2, 2];
  side.push(shape(rr(sa, armR), "sarm"));
  if (style.arm === "rolled")
    side.push(
      <ellipse
        key="sroll"
        cx={sa.R - 6 * k}
        cy={sa.T + 4 * k}
        rx={6 * k}
        ry={5 * k}
        fill="var(--color-paper)"
      />,
    );
  if (style.arm === "shelf")
    side.push(
      <rect
        key="sniche"
        x={sa.L + (sa.R - sa.L) * 0.15}
        y={sa.T + (sa.B - sa.T) * 0.3}
        width={(sa.R - sa.L) * 0.7}
        height={(sa.B - sa.T) * 0.5}
        fill={ink}
        fillOpacity={0.08}
      />,
    );
  if (style.base === "plinth")
    side.push(shape(rr(sbox(D * 0.08, 0, D * 0.92, base), [2, 2, 1, 1]), "splinth", ink));
  else
    side.unshift(...legs(style.base === "sled" ? [D * 0.5] : [4, D - 4], (x) => sx + x * k, "slg"));

  // --- dimension lines ---
  const fmt = (v: number | null) => (v === null ? unknown : `${v} cm`);
  const dim = (key: string, x1: number, y1: number, x2: number, y2: number, label: string) => {
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const [tx, ty] = [(-(y2 - y1) / len) * 5, ((x2 - x1) / len) * 5];
    return (
      <g key={key} stroke="currentColor" strokeWidth={1}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        <line x1={x1 - tx} y1={y1 - ty} x2={x1 + tx} y2={y1 + ty} />
        <line x1={x2 - tx} y1={y2 - ty} x2={x2 + tx} y2={y2 + ty} />
        <text
          x={(x1 + x2) / 2}
          y={(y1 + y2) / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={16}
          fill={label === unknown ? "var(--color-stone)" : "currentColor"}
          stroke="var(--color-paper)"
          strokeWidth={10}
          paintOrder="stroke"
          className="font-[family-name:var(--font-sans)]"
        >
          {label}
        </text>
      </g>
    );
  };

  return (
    <svg
      viewBox={`0 0 ${VW} ${vh}`}
      role="img"
      aria-label={ariaLabel}
      className="h-auto w-full text-ink"
    >
      <g stroke="currentColor" strokeWidth={1.1} strokeLinejoin="round" opacity={0.9}>
        {front}
        {side}
      </g>
      {!bare && (
        <>
          {dim("w", X(0), Y(H) - 24, X(W), Y(H) - 24, fmt(sketch.w))}
          {dim("h", X(0) - 28, floor, X(0) - 28, Y(H), fmt(sketch.h))}
          {dim("d", sx, floor + 24, sx + D * k, floor + 24, fmt(sketch.d))}
        </>
      )}
    </svg>
  );
}
