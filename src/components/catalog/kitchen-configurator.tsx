"use client";

import { useRef, useState } from "react";
import { cx } from "@/components/ui/primitives";
import {
  KITCHEN_DEFAULTS,
  KITCHEN_GROUPS,
  KITCHEN_VIEWS,
  type KitchenGroup,
  type KitchenView,
  type Swatch,
} from "@/lib/shared/kitchen-options";

type ViewLayers = { bg: number; layers: Record<string, number> };
type Labels = Record<string, string>;

const src = (id: number) => `/api/media/${id}/preview`;

/** Swatches as SVG: production CSP blocks style attributes. */
function SwatchIcon({ swatch, id }: { swatch: Swatch; id: string }) {
  if (swatch.kind === "color")
    return (
      <svg viewBox="0 0 40 40" className="size-full">
        <rect width="40" height="40" fill={swatch.hex} />
      </svg>
    );
  if (swatch.kind === "wood")
    return (
      <svg viewBox="0 0 40 40" className="size-full">
        <rect width="40" height="40" fill={swatch.light} />
        {[6, 13, 21, 29, 35].map((x) => (
          <rect key={x} x={x} width="2" height="40" fill={swatch.dark} />
        ))}
      </svg>
    );
  if (swatch.kind === "stone")
    return (
      <svg viewBox="0 0 40 40" className="size-full">
        <defs>
          <pattern id={`speck-${id}`} width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="0.9" fill={swatch.speck} />
          </pattern>
        </defs>
        <rect width="40" height="40" fill={swatch.base} />
        <rect width="40" height="40" fill={`url(#speck-${id})`} />
      </svg>
    );
  // "No handles": a grey bar crossed out.
  return (
    <svg viewBox="0 0 40 40" className="size-full">
      <rect width="40" height="40" fill="#fff" />
      <rect x="8" y="18" width="24" height="4" rx="2" fill="#b9b3aa" />
      <line
        x1="9"
        y1="31"
        x2="31"
        y2="9"
        stroke="#1d1b19"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function KitchenConfigurator({
  name,
  views,
  L,
}: {
  name: string;
  views: Partial<Record<KitchenView, ViewLayers>>;
  L: Labels;
}) {
  const available = KITCHEN_VIEWS.filter((v) => views[v]);
  const [viewIdx, setViewIdx] = useState(0);
  const [state, setState] = useState(KITCHEN_DEFAULTS);
  const [open, setOpen] = useState<string | null>("front");
  const stage = useRef<HTMLDivElement>(null);
  const view = views[available[viewIdx] ?? "front"]!;
  const label = (g: KitchenGroup["key"], id: string) => L[`opt_${g}_${id}`] ?? id;
  const go = (d: number) => setViewIdx((i) => (i + d + available.length) % available.length);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div ref={stage} className="relative aspect-video overflow-hidden rounded bg-[#e9e6e1]">
        {/* Background, then the chosen option layers on top (all the same size). */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src(view.bg)} alt={name} className="absolute inset-0 size-full object-cover" />
        {KITCHEN_GROUPS.map((g) => {
          const id = view.layers[`${g.key}_${state[g.key]}`];
          return id === undefined ? null : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={g.key}
              src={src(id)}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
          );
        })}
        {available.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label={L.prev_view}
              className="absolute top-1/2 left-4 size-12 -translate-y-1/2 rounded-full bg-ink text-2xl text-ivory opacity-90"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label={L.next_view}
              className="absolute top-1/2 right-4 size-12 -translate-y-1/2 rounded-full bg-ink text-2xl text-ivory opacity-90"
            >
              ›
            </button>
            <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2.5">
              {available.map((v, i) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setViewIdx(i)}
                  aria-label={L[`view_${v}`]}
                  aria-pressed={i === viewIdx}
                  title={L[`view_${v}`]}
                  className={cx(
                    "size-6 rounded-full",
                    i === viewIdx ? "bg-ivory ring-1 ring-ink" : "bg-ink",
                  )}
                />
              ))}
            </div>
          </>
        )}
        <button
          type="button"
          onClick={() => void stage.current?.requestFullscreen()}
          aria-label={L.fullscreen}
          title={L.fullscreen}
          className="absolute top-3 right-3 size-10 rounded-md bg-ivory/80 text-lg"
        >
          ⤢
        </button>
      </div>

      <div className="flex flex-col gap-2.5 self-start rounded-md bg-[#efebe5] p-2.5">
        {KITCHEN_GROUPS.map((g) => (
          <div key={g.key} className="rounded-md bg-[#e5ded3] px-3 pt-2.5 pb-3">
            <button
              type="button"
              onClick={() => setOpen((o) => (o === g.key ? null : g.key))}
              aria-expanded={open === g.key}
              className="flex w-full items-center justify-between text-left text-sm"
            >
              <span>
                {L[`group_${g.key}`]} <b className="font-medium">{label(g.key, state[g.key])}</b>
              </span>
              <span
                aria-hidden
                className={cx("transition-transform", open !== g.key && "rotate-180")}
              >
                ⌃
              </span>
            </button>
            {open === g.key && (
              <div role="radiogroup" className="mt-3 grid grid-cols-6 gap-2">
                {g.options.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={state[g.key] === o.id}
                    aria-label={label(g.key, o.id)}
                    title={label(g.key, o.id)}
                    onClick={() => setState((s) => ({ ...s, [g.key]: o.id }))}
                    className={cx(
                      "aspect-square overflow-hidden rounded-md border-2",
                      state[g.key] === o.id ? "border-ink" : "border-transparent",
                    )}
                  >
                    <SwatchIcon swatch={o.swatch} id={`${g.key}-${o.id}`} />
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 px-1 pt-1 text-xs text-stone">
          {KITCHEN_GROUPS.map((g) => (
            <div key={g.key} className="contents">
              <dt>{L[`group_${g.key}`]}</dt>
              <dd className="text-right text-ink">{label(g.key, state[g.key])}</dd>
            </div>
          ))}
        </dl>
        <p className="px-1 text-xs text-stone">{L.note}</p>
      </div>
    </div>
  );
}
