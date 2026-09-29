"use client";

import { useState } from "react";
import { cx } from "@/components/ui/primitives";
import { DimensionSketch, type Sketch } from "./dimension-sketch";

export type PanelVariant = {
  label: string;
  code: string | null;
  price: string | null; // already formatted
  dims: { label: string; value: string }[]; // already formatted, may be empty
  dimsNote: string | null;
  sketch: Sketch | null; // sofas/armchairs with printed sizes
  sketchLabel: string; // accessible description of the sketch
};

type Labels = {
  code: string;
  stepVariant: string;
  dimensions: string;
  dimsAwaiting: string;
  priceAwaiting: string;
  vatNote: string;
  sketchNote: string;
};

/** Variant picker: choosing a variant updates code, price and dimensions (like CB2 "Step 1"). */
export function ProductPanel({ variants, labels }: { variants: PanelVariant[]; labels: Labels }) {
  const [i, setI] = useState(0);
  const v = variants[i];
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-stone">
          {labels.code}: <span className="text-ink">{v?.code ?? "—"}</span>
        </p>
        <p className="mt-3 font-[family-name:var(--font-sans)] text-2xl">
          {v?.price ?? <span className="text-base text-stone">{labels.priceAwaiting}</span>}
        </p>
        {v?.price && <p className="mt-1 text-xs text-stone">{labels.vatNote}</p>}
      </div>

      {variants.length > 1 && (
        <fieldset>
          <legend className="eyebrow mb-3">{labels.stepVariant}</legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((x, n) => (
              <button
                key={n}
                type="button"
                onClick={() => setI(n)}
                aria-pressed={n === i}
                className={cx(
                  "min-h-11 border px-4 text-sm transition-colors",
                  n === i
                    ? "border-ink bg-ink text-ivory"
                    : "border-line bg-paper hover:border-ink",
                )}
              >
                {x.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div>
        <p className="eyebrow mb-3">{labels.dimensions}</p>
        {v && v.dims.length > 0 ? (
          <>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {v.dims.map((d) => (
                <div key={d.label} className="border border-line bg-paper px-2 py-3">
                  <dd className="font-[family-name:var(--font-sans)] text-lg">{d.value}</dd>
                  <dt className="eyebrow mt-1 !text-[0.6rem]">{d.label}</dt>
                </div>
              ))}
            </dl>
            {v.dimsNote && <p className="mt-2 text-xs text-stone">{v.dimsNote}</p>}
          </>
        ) : (
          <p className="text-sm text-stone">{labels.dimsAwaiting}</p>
        )}
        {v?.sketch && (
          <figure className="mt-4 border border-line bg-paper p-2">
            <DimensionSketch key={i} sketch={v.sketch} ariaLabel={v.sketchLabel} />
            <figcaption className="px-2 pb-1 text-xs text-stone">{labels.sketchNote}</figcaption>
          </figure>
        )}
      </div>
    </div>
  );
}
