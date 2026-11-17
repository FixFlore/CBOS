"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ROOM_PLATE, type DoorLayout } from "@/lib/shared/door-layouts";

// The 3D-rendered door layers (shadow, casing, leaf, hinges, handle) composed on a canvas at the
// chosen size without rendering again: each layer is cut into slices and only the flat zones
// (stiles, rails, panel fields, casing lengths) are stretched; mouldings, corners and the handle
// keep their shape. The handle stays at its height above the floor and its distance from the lock
// edge. Where each model may stretch: lib/shared/door-layouts.ts.

type Seg = { from: number; to: number; stretch: boolean };

/** Split [0, size] at the stretch zones; give the extra length to them in proportion. */
export function plan(size: number, zones: [number, number][], extra: number) {
  const segs: Seg[] = [];
  let at = 0;
  for (const [a, b] of zones) {
    if (a > at) segs.push({ from: at, to: a, stretch: false });
    segs.push({ from: a, to: b, stretch: true });
    at = b;
  }
  if (at < size) segs.push({ from: at, to: size, stretch: false });
  const total = zones.reduce((s, [a, b]) => s + (b - a), 0);
  return segs.map((s) => {
    const len = s.to - s.from;
    return { ...s, out: s.stretch ? Math.max(1, len + (extra * len) / total) : len };
  });
}

export function LayeredDoor({
  layout,
  urls,
  handleUrl,
  widthCm,
  heightCm,
  stdWidthCm,
  stdHeightCm,
  mirrored,
  label,
  roomUrl = null,
}: {
  layout: DoorLayout;
  urls: string[]; // bottom to top, all sliced (shadow, casing, leaf, hinges)
  handleUrl: string | null; // drawn unscaled
  widthCm: number;
  heightCm: number;
  stdWidthCm: number;
  stdHeightCm: number;
  mirrored: boolean;
  label: string;
  roomUrl?: string | null; // ambient room behind the door (ROOM_PLATE geometry)
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Canvas size and anchors in cm, for placing it in the room: width, leaf centre, floor margin.
  const [geo, setGeo] = useState<{ w: number; h: number; leafMid: number; below: number }>();
  const [imgs, setImgs] = useState<{ key: string; list: HTMLImageElement[] }>();
  const key = [...urls, handleUrl].join("|");

  useEffect(() => {
    let live = true;
    const all = [...urls, ...(handleUrl ? [handleUrl] : [])];
    Promise.all(
      all.map(
        (u) =>
          new Promise<HTMLImageElement>((res) => {
            const i = new Image();
            i.onload = () => res(i);
            i.onerror = () => res(i);
            i.src = u;
          }),
      ),
    ).then((list) => live && setImgs({ key, list }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx || !imgs || imgs.key !== key) return;
    const L = layout;
    const k = L.pxPerCm;
    // Image px of a leaf coordinate (x from the leaf's lock edge, z from the floor).
    const px = (x: number) => L.imageW / 2 + (x - L.centerXcm) * k;
    const py = (z: number) => L.imageH / 2 - (z - L.centerZcm) * k;
    const dx = widthCm - stdWidthCm;
    const dz = heightCm - stdHeightCm;
    const xs = plan(L.leafWcm, L.stretchX, dx);
    const zs = plan(L.leafHcm, L.stretchZ, dz);
    // Slices in image px: the margins outside the leaf (casing) stay as they are.
    const colsSrc = [
      [0, px(0)],
      ...xs.map((s) => [px(s.from), px(s.to)]),
      [px(L.leafWcm), L.imageW],
    ];
    const colsOut = [px(0), ...xs.map((s) => s.out * k), L.imageW - px(L.leafWcm)];
    // z runs upwards; image rows run downwards: top margin (casing head) first.
    const rowsSrc = [
      [0, py(L.leafHcm)],
      ...[...zs].reverse().map((s) => [py(s.to), py(s.from)]),
      [py(0), L.imageH],
    ];
    const rowsOut = [py(L.leafHcm), ...[...zs].reverse().map((s) => s.out * k), L.imageH - py(0)];
    const W = Math.round(colsOut.reduce((a, b) => a + b, 0));
    const H = Math.round(rowsOut.reduce((a, b) => a + b, 0));
    cv.width = W;
    cv.height = H;
    ctx.clearRect(0, 0, W, H);
    const sliced = imgs.list.slice(0, urls.length);
    for (const img of sliced) {
      if (!img.naturalWidth) continue;
      const sx = img.naturalWidth / L.imageW; // renditions may be smaller than the render
      let oy = 0;
      rowsSrc.forEach(([y0, y1], r) => {
        let ox = 0;
        colsSrc.forEach(([x0, x1], c) => {
          const w = colsOut[c]!;
          const h = rowsOut[r]!;
          if (x1! > x0! && y1! > y0!)
            ctx.drawImage(
              img,
              x0! * sx,
              y0! * sx,
              (x1! - x0!) * sx,
              (y1! - y0!) * sx,
              ox,
              oy,
              w + 0.6,
              h + 0.6,
            );
          ox += w;
        });
        oy += rowsOut[r]!;
      });
    }
    // The handle keeps its size, its distance from the lock edge and its height above the floor.
    const hImg = handleUrl ? imgs.list[urls.length] : undefined;
    if (hImg?.naturalWidth) {
      const sx = hImg.naturalWidth / L.imageW;
      const [hx0, hx1] = L.handle.x;
      const [hz0, hz1] = L.handle.z;
      const x0 = px(hx0);
      const y0 = py(hz1);
      const w = (hx1 - hx0) * k;
      const h = (hz1 - hz0) * k;
      const floorOut = H - (L.imageH - py(0)); // the floor line on the canvas
      ctx.drawImage(hImg, x0 * sx, y0 * sx, w * sx, h * sx, x0, floorOut - hz1 * k, w, h);
    }
    const leafMid = px(0) / k + widthCm / 2;
    setGeo({
      w: W / k,
      h: H / k,
      leafMid: mirrored ? W / k - leafMid : leafMid,
      below: (L.imageH - py(0)) / k,
    });
  }, [
    imgs,
    key,
    layout,
    urls.length,
    handleUrl,
    widthCm,
    heightCm,
    stdWidthCm,
    stdHeightCm,
    mirrored,
  ]);

  // The door stands on the room's floor at the room's scale (cm), centred on the wall. Placed from
  // JavaScript (element.style): the production CSP blocks style="" attributes in the HTML.
  const R = ROOM_PLATE;
  useLayoutEffect(() => {
    const c = ref.current;
    if (!roomUrl || !c || !geo) return;
    const pct = (cm: number, of: number) => `${(cm / of) * 100}%`;
    Object.assign(c.style, {
      width: pct(geo.w, R.wallWcm),
      left: pct(R.wallWcm / 2 - geo.leafMid, R.wallWcm),
      bottom: `calc(${R.floorFromBottom * 100}% - ${pct(geo.below, R.wallWcm / R.aspect)})`,
    });
  }, [roomUrl, geo, R]);

  const canvas = (inRoom: boolean) => (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      className={`${inRoom ? "absolute" : "block h-full max-w-full object-contain"} ${mirrored ? "-scale-x-100" : ""}`}
    />
  );
  if (!roomUrl) return canvas(false);
  // aspect-[17/14] = ROOM_PLATE.aspect (1700 × 1400 plate), as a class for the same CSP reason.
  return (
    <div className="relative aspect-[17/14] h-full max-w-full overflow-hidden rounded-[1.25rem]">
      {/* The whole room at its own proportions, centred: a narrow box crops its sides evenly,
          so percentages of this box stay true cm of wall. */}
      <div className="absolute inset-y-0 left-1/2 aspect-[17/14] h-full -translate-x-1/2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={roomUrl} alt="" className="absolute inset-0 h-full w-full" />
        {canvas(true)}
      </div>
    </div>
  );
}
