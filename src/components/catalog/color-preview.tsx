"use client";

import { useEffect, useRef, useState } from "react";

// The owner's cut-out photo (transparent background) dressed in the chosen fabric / leather: the
// real sample photo is tiled over the upholstery (its colour and weave), the photo's own light and
// shadows stay, dark frame and legs stay dark, the background is untouched. Drawn in the browser
// from the originals — nothing is stored (ADR-025). An illustration only.

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const lum = (d: Uint8ClampedArray, i: number) =>
  0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;

/** The sample photo's centre, mirrored 2 × 2 (no seams) and tiled at `size` px over w × h. */
function tiled(sample: HTMLImageElement, w: number, h: number, size: number) {
  const sw = sample.naturalWidth * 0.7;
  const sh = sample.naturalHeight * 0.7;
  const tw = Math.max(8, Math.round(size));
  const th = Math.max(8, Math.round((tw * sh) / sw));
  const tile = document.createElement("canvas");
  tile.width = tw * 2;
  tile.height = th * 2;
  const t = tile.getContext("2d")!;
  for (const [fx, fy] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    t.setTransform(fx, 0, 0, fy, fx < 0 ? tw * 2 : 0, fy < 0 ? th * 2 : 0);
    t.drawImage(
      sample,
      sample.naturalWidth * 0.15,
      sample.naturalHeight * 0.15,
      sw,
      sh,
      0,
      0,
      tw,
      th,
    );
  }
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d", { willReadFrequently: true })!;
  c.fillStyle = c.createPattern(tile, "repeat")!;
  c.fillRect(0, 0, w, h);
  return c.getImageData(0, 0, w, h).data;
}

function dress(img: ImageData, color: Rgb, tex: Uint8ClampedArray | null) {
  const d = img.data;
  const ys: number[] = [];
  for (let i = 0; i < d.length; i += 4 * 8) if (d[i + 3]! > 200) ys.push(lum(d, i));
  ys.sort((a, b) => a - b);
  const base = Math.max(ys[Math.floor(ys.length * 0.6)] ?? 128, 30); // the upholstery's own tone
  // The sample's mean colour; its weave is added as relative detail (softened).
  let mean: Rgb = color;
  if (tex) {
    const m = [0, 0, 0];
    for (let i = 0; i < tex.length; i += 4) for (let c = 0; c < 3; c++) m[c]! += tex[i + c]!;
    mean = m.map((v) => (v * 4) / tex.length) as Rgb;
  }
  const meanY = Math.max(0.299 * mean[0] + 0.587 * mean[1] + 0.114 * mean[2], 1);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue; // background
    const y = lum(d, i);
    const sat = Math.max(d[i]!, d[i + 1]!, d[i + 2]!) - Math.min(d[i]!, d[i + 1]!, d[i + 2]!);
    if (y < base * 0.4 && sat < 40) continue; // black frame and legs
    const s = (y / base) ** 0.85; // the photo's light and shadow
    const weave = tex ? 1 + (lum(tex, i) / meanY - 1) * 0.45 : 1;
    for (let c = 0; c < 3; c++) {
      const t = mean[c]! * weave;
      // Shadows darken the fabric; highlights lift it towards white instead of blowing it out.
      d[i + c] = s <= 1 ? t * s : t + (255 - t) * Math.min(s - 1, 0.6) * 0.7;
    }
  }
}

/** The drawn part of a cut-out (non-transparent pixels), with a small margin. */
function contentBox(img: HTMLImageElement) {
  const cv = document.createElement("canvas");
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
  let [x0, y0, x1, y1] = [cv.width, cv.height, 0, 0];
  for (let y = 0; y < cv.height; y += 2)
    for (let x = 0; x < cv.width; x += 2)
      if (d[(y * cv.width + x) * 4 + 3]! > 10) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 <= x0 || y1 <= y0) return { x: 0, y: 0, w: cv.width, h: cv.height };
  const m = Math.round((x1 - x0) * 0.04);
  const x = Math.max(0, x0 - m);
  const y = Math.max(0, y0 - m);
  return { x, y, w: Math.min(cv.width, x1 + m) - x, h: Math.min(cv.height, y1 + m) - y };
}

export function ColorPreview({
  src,
  color,
  texture = null,
  label,
}: {
  src: string;
  color: string | null; // null = the photo as it is
  texture?: string | null; // the real sample photo, when the material has one
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<{ el: HTMLImageElement; box: ReturnType<typeof contentBox> }>();
  const [sample, setSample] = useState<{ src: string; el: HTMLImageElement } | null>(null);

  useEffect(() => {
    const i = new Image();
    i.onload = () => setImg({ el: i, box: contentBox(i) });
    i.src = src;
  }, [src]);

  useEffect(() => {
    if (!texture) return;
    const i = new Image();
    i.onload = () => setSample({ src: texture, el: i });
    i.src = texture;
  }, [texture]);
  const tex = texture && sample?.src === texture ? sample.el : null;

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d", { willReadFrequently: true });
    if (!cv || !ctx || !img) return;
    const b = img.box; // cropped to the furniture
    cv.width = b.w;
    cv.height = b.h;
    ctx.clearRect(0, 0, b.w, b.h);
    ctx.drawImage(img.el, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
    if (!color) return;
    const data = ctx.getImageData(0, 0, cv.width, cv.height);
    // A fine weave: one sample repeat is about 3 % of the furniture's width.
    dress(data, rgb(color), tex && tiled(tex, b.w, b.h, b.w * 0.03));
    ctx.putImageData(data, 0, 0);
  }, [img, color, tex]);

  return (
    <canvas ref={ref} role="img" aria-label={label} className="h-full w-full object-contain p-6" />
  );
}
