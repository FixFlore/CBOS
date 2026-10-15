"use client";

import { useEffect, useRef, useState } from "react";

// The owner's cut-out photo (transparent background) recoloured with the chosen fabric / leather:
// light, shadows and seams stay, dark frame and legs stay dark, the background is untouched.
// Drawn in the browser from the original — nothing is stored (ADR-025). An illustration only.

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const lum = (d: Uint8ClampedArray, i: number) =>
  0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;

function recolor(img: ImageData, target: Rgb) {
  const d = img.data;
  const ys: number[] = [];
  for (let i = 0; i < d.length; i += 4 * 8) if (d[i + 3]! > 200) ys.push(lum(d, i));
  ys.sort((a, b) => a - b);
  const base = Math.max(ys[Math.floor(ys.length * 0.6)] ?? 128, 30); // the upholstery's lightness
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue; // background
    const y = lum(d, i);
    const sat = Math.max(d[i]!, d[i + 1]!, d[i + 2]!) - Math.min(d[i]!, d[i + 1]!, d[i + 2]!);
    if (y < base * 0.4 && sat < 40) continue; // black frame and legs
    const k = Math.min(y / base, 1.35);
    d[i] = Math.min(255, target[0] * k);
    d[i + 1] = Math.min(255, target[1] * k);
    d[i + 2] = Math.min(255, target[2] * k);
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
  label,
}: {
  src: string;
  color: string | null; // null = the photo as it is
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<{ el: HTMLImageElement; box: ReturnType<typeof contentBox> }>();

  useEffect(() => {
    const i = new Image();
    i.onload = () => setImg({ el: i, box: contentBox(i) });
    i.src = src;
  }, [src]);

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
    recolor(data, rgb(color));
    ctx.putImageData(data, 0, 0);
  }, [img, color]);

  return (
    <canvas ref={ref} role="img" aria-label={label} className="h-full w-full object-contain p-6" />
  );
}
