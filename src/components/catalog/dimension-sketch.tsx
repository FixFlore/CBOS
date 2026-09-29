// CB2-style line sketch with dimension lines, generated from the printed sizes (cm).
// The shape is schematic: only the labelled numbers are data. Unknown sizes are labelled "?" and
// drawn with a neutral value so the sketch still reads as a sofa.

export type Sketch =
  | { kind: "straight"; w: number; h: number; d: number | null }
  | { kind: "corner"; a: number; b: number; h: number | null };

type P3 = [x: number, y: number, z: number];
type Box = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];

const NOMINAL_DEPTH = 95; // drawing only, never shown as a number
const NOMINAL_HEIGHT = 90;
const KC = 0.5 * Math.cos(Math.PI / 7); // receding depth axis: up and to the right
const KS = 0.5 * Math.sin(Math.PI / 7);
const VW = 640;
const VH = 380; // maximum; the viewBox shrinks to the drawing
const M = { left: 80, right: 70, top: 56, bottom: 56 };

/** Oblique projection in cm; screen y grows downwards. */
const proj = ([x, y, z]: P3): [number, number] => [x + z * KC, -y - z * KS];

/** Visible faces of a box (front, top, right side) — viewer is front-right, above. */
function faces([x0, x1, y0, y1, z0, z1]: Box): P3[][] {
  return [
    [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y1, z0],
      [x0, y1, z0],
    ],
    [
      [x0, y1, z0],
      [x1, y1, z0],
      [x1, y1, z1],
      [x0, y1, z1],
    ],
    [
      [x1, y0, z0],
      [x1, y0, z1],
      [x1, y1, z1],
      [x1, y1, z0],
    ],
  ];
}

function cushions(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const n = Math.min(4, Math.max(1, Math.round((x1 - x0) / 75)));
  const cw = (x1 - x0) / n;
  return Array.from({ length: n }, (_, i): Box => [
    x0 + i * cw + 1,
    x0 + (i + 1) * cw - 1,
    y0,
    y1,
    z0,
    z1,
  ]);
}

function legs(points: [number, number][]): Box[] {
  return points.map(([x, z]): Box => [x, x + 5, 0, 10, z, z + 5]);
}

type Dim = { from: P3; to: P3; off: [number, number]; label: string };

/** Boxes in painter's order (far to near) plus dimension lines. */
function model(s: Sketch, fmt: (v: number | null) => string): { boxes: Box[]; dims: Dim[] } {
  const leg = 10;
  if (s.kind === "straight") {
    const { w } = s;
    const h = s.h;
    const d = s.d ?? NOMINAL_DEPTH;
    const arm = Math.min(22, w * 0.14);
    const bt = Math.min(24, d * 0.25);
    const seat = h * 0.46;
    return {
      boxes: [
        ...legs([
          [4, d - 9],
          [w - 9, d - 9],
          [4, 4],
          [w - 9, 4],
        ]),
        [0, w, leg, h, d - bt, d],
        [0, arm, leg, h * 0.68, 0, d - bt],
        [arm, w - arm, leg, seat - 12, 0, d - bt],
        ...cushions(arm, w - arm, seat - 12, seat, 2, d - bt),
        [w - arm, w, leg, h * 0.68, 0, d - bt],
      ],
      dims: [
        { from: [0, h, d], to: [w, h, d], off: [0, -26], label: fmt(s.w) },
        { from: [0, 0, 0], to: [0, h, 0], off: [-30, 0], label: fmt(s.h) },
        { from: [w, 0, 0], to: [w, 0, d], off: [12, 22], label: fmt(s.d) },
      ],
    };
  }
  // Corner: side "a" along the back, side "b" along the left return (as printed; hand not confirmed).
  const { a, b } = s;
  const h = s.h ?? NOMINAL_HEIGHT;
  const d = NOMINAL_DEPTH;
  const e = Math.max(0, b - d); // how far the return comes forward
  const arm = 20;
  const bt = 22;
  const seat = h * 0.46;
  return {
    boxes: [
      ...legs([
        [4, d - 9],
        [a - 9, d - 9],
        [a - 9, 4],
        [4, -e + 4],
        [d - 9, -e + 4],
      ]),
      [0, bt, leg, h, -e + arm, d],
      [bt, a, leg, h, d - bt, d],
      [bt, a - arm, leg, seat - 12, 0, d - bt],
      ...cushions(bt, a - arm, seat - 12, seat, 2, d - bt),
      [bt, d, leg, seat - 12, -e + arm, 0],
      ...cushions(bt, d, seat - 12, seat, -e + arm + 2, -1),
      [0, d, leg, h * 0.68, -e, -e + arm],
      [a - arm, a, leg, h * 0.68, 0, d - bt],
    ],
    dims: [
      { from: [0, h, d], to: [a, h, d], off: [0, -26], label: fmt(s.a) },
      { from: [0, h, -e], to: [0, h, d], off: [-16, -24], label: fmt(s.b) },
      { from: [0, 0, -e], to: [0, h * 0.68, -e], off: [-30, 0], label: fmt(s.h) },
    ],
  };
}

export function DimensionSketch({
  sketch,
  ariaLabel,
  unknown = "?",
}: {
  sketch: Sketch;
  ariaLabel: string;
  unknown?: string;
}) {
  const { boxes, dims } = model(sketch, (v) => (v === null ? unknown : `${v} cm`));
  const polys = boxes.flatMap(faces);

  // Fit the projected drawing into the viewBox, leaving room for the dimension lines.
  const pts = polys.flat().map(proj);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const k = Math.min(
    (VW - M.left - M.right) / (maxX - minX),
    (VH - M.top - M.bottom) / (maxY - minY),
  );
  const ox = M.left + (VW - M.left - M.right - (maxX - minX) * k) / 2 - minX * k;
  const vh = Math.round((maxY - minY) * k + M.top + M.bottom);
  const oy = M.top - minY * k;
  const T = (p: P3): [number, number] => {
    const [x, y] = proj(p);
    return [ox + x * k, oy + y * k];
  };
  const path = (f: P3[]) =>
    f.map((p, i) => `${i ? "L" : "M"}${T(p)[0].toFixed(1)},${T(p)[1].toFixed(1)}`).join("") + "Z";

  return (
    <svg
      viewBox={`0 0 ${VW} ${vh}`}
      role="img"
      aria-label={ariaLabel}
      className="h-auto w-full text-ink"
    >
      <g
        fill="var(--color-paper)"
        stroke="currentColor"
        strokeWidth={1.1}
        strokeLinejoin="round"
        opacity={0.85}
      >
        {polys.map((f, i) => (
          <path key={i} d={path(f)} />
        ))}
      </g>
      {dims.map((dm, i) => {
        const [x1, y1] = T(dm.from);
        const [x2, y2] = T(dm.to);
        const [dx, dy] = dm.off;
        const len = Math.hypot(x2 - x1, y2 - y1) || 1;
        const [tx, ty] = [(-(y2 - y1) / len) * 5, ((x2 - x1) / len) * 5]; // end ticks
        const a: [number, number] = [x1 + dx, y1 + dy];
        const b: [number, number] = [x2 + dx, y2 + dy];
        return (
          <g key={i} stroke="currentColor" strokeWidth={1}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
            <line x1={a[0] - tx} y1={a[1] - ty} x2={a[0] + tx} y2={a[1] + ty} />
            <line x1={b[0] - tx} y1={b[1] - ty} x2={b[0] + tx} y2={b[1] + ty} />
            <text
              x={(a[0] + b[0]) / 2}
              y={(a[1] + b[1]) / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={17}
              fill={dm.label === unknown ? "var(--color-stone)" : "currentColor"}
              stroke="var(--color-paper)"
              strokeWidth={10}
              paintOrder="stroke"
              className="font-[family-name:var(--font-sans)]"
            >
              {dm.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
