"use client";

import { useEffect, useRef, useState } from "react";
import { FRAME_STD_CM, type DoorConfig } from "@/lib/shared/door-pricing";

// "Dera juaj": the door's catalogue photo (the door alone) redrawn at the chosen size, colour,
// opening side, frame widening and fanlight. Drawn in the browser from the original — nothing is
// stored (ADR-025: originals stay untouched). An illustration, not a rendering of the product.

const W = 300; // canvas width (px)
const H = 420;
const MARGIN = 34; // room for the dimension lines

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

/** Keeps the photo's light and shadow, replaces its paint with `target` (hardware stays dark). */
function recolor(img: ImageData, target: Rgb) {
  const d = img.data;
  const lum: number[] = [];
  for (let i = 0; i < d.length; i += 4 * 16)
    lum.push(0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!);
  lum.sort((a, b) => a - b);
  const base = Math.max(lum[Math.floor(lum.length * 0.6)] ?? 200, 40); // the paint's lightness
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i]!,
      g = d[i + 1]!,
      b = d[i + 2]!;
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (y < base * 0.45 && sat < 50) continue; // handle, hinges, deep shadows
    const k = Math.min(y / base, 1.25);
    d[i] = Math.min(255, target[0] * k);
    d[i + 1] = Math.min(255, target[1] * k);
    d[i + 2] = Math.min(255, target[2] * k);
  }
}

export function DoorPreview({
  photoUrl,
  config,
  leafHex,
  frameHex,
  mirrored,
  labels,
}: {
  photoUrl: string;
  config: DoorConfig;
  leafHex: string | null; // null = original colour
  frameHex: string | null; // null = like the leaf / original
  mirrored: boolean; // the photo's hinges are on the other side
  labels: { width: string; height: string };
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = photoUrl;
  }, [photoUrl]);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d", { willReadFrequently: true });
    if (!cv || !ctx || !img) return;
    const c = config;
    const top = c.frameTopCm - FRAME_STD_CM; // widening beyond the frame in the photo
    const side = c.frameSideCm - FRAME_STD_CM;
    const tr = c.transom ? c.transomCm : 0;
    const totalW = c.widthCm + 2 * side;
    const totalH = c.heightCm + top + tr;
    const s = Math.min((W - MARGIN - 8) / totalW, (H - MARGIN - 8) / totalH);
    const x0 = MARGIN + (W - MARGIN - totalW * s) / 2;
    const y0 = 4 + (H - MARGIN - 4 - totalH * s);
    ctx.clearRect(0, 0, W, H);

    // Widened frame (and fanlight frame) in the frame colour.
    const frame = frameHex ?? leafHex ?? "#E9E4DC";
    if (side > 0 || top > 0 || tr > 0) {
      ctx.fillStyle = frame;
      ctx.fillRect(x0, y0, totalW * s, (top + tr) * s);
      ctx.fillRect(x0, y0, side * s, totalH * s);
      ctx.fillRect(x0 + (side + c.widthCm) * s, y0, side * s, totalH * s);
      ctx.strokeStyle = "rgba(0,0,0,.25)";
      ctx.strokeRect(x0 + 0.5, y0 + 0.5, totalW * s - 1, totalH * s - 1);
    }
    if (tr > 0) {
      const gx = x0 + side * s + 4;
      const gy = y0 + top * s + 4;
      const gw = c.widthCm * s - 8;
      const gh = tr * s - 8;
      const glass = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
      glass.addColorStop(0, "#DCE6EA");
      glass.addColorStop(1, "#AFC2CA");
      ctx.fillStyle = glass;
      ctx.fillRect(gx, gy, gw, gh);
    }

    // The door itself (the photo, stretched to the chosen size; mirrored for the other side).
    const dx = x0 + side * s;
    const dy = y0 + (top + tr) * s;
    const dw = c.widthCm * s;
    const dh = c.heightCm * s;
    ctx.save();
    if (mirrored) {
      ctx.translate(dx * 2 + dw, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
    if (leafHex && dw >= 1 && dh >= 1) {
      const area = ctx.getImageData(Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
      recolor(area, rgb(leafHex));
      ctx.putImageData(area, Math.round(dx), Math.round(dy));
    }

    // Dimension lines: width below, height on the left.
    ctx.strokeStyle = "#7A7166";
    ctx.fillStyle = "#7A7166";
    ctx.font = "11px system-ui, sans-serif";
    ctx.textAlign = "center";
    const by = y0 + totalH * s + 14;
    ctx.beginPath();
    ctx.moveTo(dx, by);
    ctx.lineTo(dx + dw, by);
    ctx.moveTo(dx, by - 4);
    ctx.lineTo(dx, by + 4);
    ctx.moveTo(dx + dw, by - 4);
    ctx.lineTo(dx + dw, by + 4);
    const lx = x0 - 12;
    ctx.moveTo(lx, dy);
    ctx.lineTo(lx, dy + dh);
    ctx.moveTo(lx - 4, dy);
    ctx.lineTo(lx + 4, dy);
    ctx.moveTo(lx - 4, dy + dh);
    ctx.lineTo(lx + 4, dy + dh);
    ctx.stroke();
    ctx.fillText(`${c.widthCm} cm`, dx + dw / 2, by + 14);
    ctx.save();
    ctx.translate(lx - 8, dy + dh / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${c.heightCm} cm`, 0, 0);
    ctx.restore();
  }, [img, config, leafHex, frameHex, mirrored]);

  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      role="img"
      aria-label={`${labels.width} ${config.widthCm} cm, ${labels.height} ${config.heightCm} cm`}
      className="h-auto w-full"
    />
  );
}
