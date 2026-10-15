"use client";

import { useEffect, useState } from "react";

// The owner's own sketch of a piece (front view + side view on white) with the catalogue's
// numbers drawn on it: width above the front view, height on its left, depth under the side
// view. The two views are found from the image's pixels, so any sketch in that layout works.

type Box = { x0: number; x1: number; y0: number; y1: number };

/** Columns/rows that are not white, grouped into the views (front = widest, side = the next). */
function findViews(img: HTMLImageElement): { w: number; h: number; front: Box; side: Box | null } {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const k = Math.min(1, 480 / w); // analyse a small copy
  const cw = Math.max(1, Math.round(w * k));
  const ch = Math.max(1, Math.round(h * k));
  const cv = document.createElement("canvas");
  cv.width = cw;
  cv.height = ch;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(img, 0, 0, cw, ch);
  const d = ctx.getImageData(0, 0, cw, ch).data;
  const ink = (x: number, y: number) => {
    const i = (y * cw + x) * 4;
    return d[i]! + d[i + 1]! + d[i + 2]! < 3 * 235;
  };
  const cols = Array.from({ length: cw }, (_, x) => {
    for (let y = 0; y < ch; y++) if (ink(x, y)) return true;
    return false;
  });
  // Runs of inked columns; small gaps (< 3 % of the width) belong to the same view.
  const runs: [number, number][] = [];
  const gap = Math.round(cw * 0.03);
  cols.forEach((on, x) => {
    if (!on) return;
    const last = runs.at(-1);
    if (last && x - last[1] <= gap) last[1] = x;
    else runs.push([x, x]);
  });
  const views = runs.sort((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, 2);
  const box = ([x0, x1]: [number, number]): Box => {
    let y0 = ch;
    let y1 = 0;
    for (let y = 0; y < ch; y++)
      for (let x = x0; x <= x1; x++)
        if (ink(x, y)) {
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
          break;
        }
    return { x0: x0 / k, x1: x1 / k, y0: y0 / k, y1: y1 / k };
  };
  const [a, b] = views.map(box);
  // The front view is the wider one; for an armchair (two similar views) the left one.
  const front = !b || a!.x1 - a!.x0 > (b.x1 - b.x0) * 1.15 || a!.x0 < b.x0 ? a! : b;
  const side = b ? (front === a ? b : a!) : null;
  return { w, h, front: front ?? { x0: 0, x1: w, y0: 0, y1: h }, side };
}

export function SketchDims({
  src,
  widthCm,
  heightCm,
  depthCm,
  ariaLabel,
}: {
  src: string;
  widthCm: number | null;
  heightCm: number | null;
  depthCm: number | null;
  ariaLabel: string;
}) {
  const [v, setV] = useState<ReturnType<typeof findViews> | null>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setV(findViews(img));
    img.src = src;
  }, [src]);

  if (!v)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={ariaLabel} className="h-auto w-full" />
    );
  const { w, h, front: f, side: s } = v;
  const fs = w * 0.022; // label size
  const t = w * 0.006; // tick half-length
  const line = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    label: string,
    vertical = false,
  ) => {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    return (
      <g stroke="#1F1C19" strokeWidth={w * 0.0015} fill="#1F1C19">
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        {vertical ? (
          <>
            <line x1={x1 - t} y1={y1} x2={x1 + t} y2={y1} />
            <line x1={x2 - t} y1={y2} x2={x2 + t} y2={y2} />
          </>
        ) : (
          <>
            <line x1={x1} y1={y1 - t} x2={x1} y2={y1 + t} />
            <line x1={x2} y1={y2 - t} x2={x2} y2={y2 + t} />
          </>
        )}
        <text
          x={vertical ? mx - fs * 0.6 : mx}
          y={vertical ? my + fs * 0.35 : my - fs * 0.5}
          fontSize={fs}
          stroke="none"
          textAnchor={vertical ? "end" : "middle"}
          paintOrder="stroke"
        >
          {label}
        </text>
      </g>
    );
  };
  const cm = (n: number | null) => `${n ?? "?"} cm`;
  const top = Math.max(f.y0 - h * 0.06, fs * 1.6);
  const left = Math.max(f.x0 - w * 0.03, fs * 3.2);
  return (
    // Cropped to the drawing and its dimension lines (the sketches have wide white margins).
    <svg
      viewBox={[
        left - fs * 4,
        top - fs * 1.8,
        Math.max(f.x1, s?.x1 ?? 0) + w * 0.03 - (left - fs * 4),
        (s ? s.y1 + h * 0.07 : f.y1) + fs * 1.2 - (top - fs * 1.8),
      ].join(" ")}
      role="img"
      aria-label={ariaLabel}
      className="h-auto max-h-[28rem] w-full"
    >
      <image href={src} width={w} height={h} />
      {line(f.x0, top, f.x1, top, cm(widthCm))}
      {line(left, f.y0, left, f.y1, cm(heightCm), true)}
      {s && line(s.x0, s.y1 + h * 0.07, s.x1, s.y1 + h * 0.07, cm(depthCm))}
    </svg>
  );
}
