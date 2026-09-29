"use client";

import { useId, useRef, useState } from "react";
import { AssetThumb } from "@/components/ui/asset-thumb";
import { cx } from "@/components/ui/primitives";

const PX_PER_FRAME = 60; // drag distance that turns the piece one photo further

export type SpinData = { label: string; frameIds: number[]; cutout: boolean };

/**
 * 360° view from showroom photos taken while walking around a piece. Drag (mouse or finger),
 * the arrow buttons or the slider turn it. All frames are stacked, so turning is instant.
 * With a `tint` colour, cut-out frames (transparent background) preview that colour.
 */
export function SpinViewer({
  spins,
  tint,
  labels,
}: {
  spins: SpinData[];
  tint: string | null;
  labels: { rotate: string; left: string; right: string; colorPreview: string };
}) {
  const filterId = `tint${useId().replace(/[^\w-]/g, "")}`; // safe inside url(#…)
  const [s, setS] = useState(0);
  const [f, setF] = useState(0);
  const drag = useRef<{ x: number; f: number } | null>(null);
  const spin = spins[s];
  if (!spin) return null;
  const n = spin.frameIds.length;
  const turn = (to: number) => setF(((to % n) + n) % n);
  const tinted = spin.cutout && tint !== null;

  return (
    <div className="flex h-full flex-col">
      <div
        className="relative flex-1 cursor-grab touch-pan-y select-none overflow-hidden active:cursor-grabbing"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, f };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current)
            turn(drag.current.f + Math.round((drag.current.x - e.clientX) / PX_PER_FRAME));
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        {spin.frameIds.map((id, i) => (
          <div
            key={id}
            aria-hidden={i !== f}
            className={cx("absolute inset-0", i === f ? "opacity-100" : "opacity-0")}
          >
            {tinted ? (
              <svg
                viewBox="0 0 400 300"
                role="img"
                aria-label={i === f ? `${spin.label} — ${i + 1}/${n}` : ""}
                className="pointer-events-none h-full w-full"
              >
                <image
                  href={`/api/media/${id}/preview`}
                  width="400"
                  height="300"
                  preserveAspectRatio="xMidYMid meet"
                  filter={`url(#${filterId})`}
                />
              </svg>
            ) : (
              <AssetThumb
                assetId={id}
                kind="preview"
                alt={i === f ? `${spin.label} — ${i + 1}/${n}` : ""}
                className="pointer-events-none bg-transparent object-contain"
              />
            )}
          </div>
        ))}
        {tinted && (
          // Colour preview: the swatch colour, limited to the product's shape (alpha), multiplied
          // onto the photo so folds and texture stay visible.
          <svg aria-hidden className="absolute size-0">
            <filter id={filterId} colorInterpolationFilters="sRGB">
              <feFlood floodColor={tint} result="c" />
              <feComposite in="c" in2="SourceAlpha" operator="in" result="m" />
              <feBlend in="m" in2="SourceGraphic" mode="multiply" />
            </filter>
          </svg>
        )}
        {spins.length > 1 && (
          <div className="absolute right-3 top-3 flex gap-1">
            {spins.map((x, i) => (
              <button
                key={x.label}
                type="button"
                aria-pressed={i === s}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  setS(i);
                  setF(0);
                }}
                className={cx(
                  "min-h-9 border px-3 text-xs transition-colors",
                  i === s
                    ? "border-ink bg-ink text-ivory"
                    : "border-line bg-paper hover:border-ink",
                )}
              >
                {x.label}
              </button>
            ))}
          </div>
        )}
        {tinted && (
          <span className="absolute bottom-3 left-3 bg-paper/90 px-2 py-1 text-xs text-stone">
            {labels.colorPreview}
          </span>
        )}
      </div>

      <div className="flex items-center gap-3 border-t border-line bg-paper/80 px-3 py-2">
        <button
          type="button"
          onClick={() => turn(f - 1)}
          aria-label={labels.left}
          className="min-h-11 min-w-11 border border-line bg-paper hover:border-ink"
        >
          ‹
        </button>
        <input
          type="range"
          min={0}
          max={n - 1}
          value={f}
          onChange={(e) => turn(Number(e.target.value))}
          aria-label={labels.rotate}
          className="h-11 flex-1 accent-[var(--color-bronze)]"
        />
        <button
          type="button"
          onClick={() => turn(f + 1)}
          aria-label={labels.right}
          className="min-h-11 min-w-11 border border-line bg-paper hover:border-ink"
        >
          ›
        </button>
      </div>
    </div>
  );
}
