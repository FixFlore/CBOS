"use client";

import { setCoverAction } from "@/server/actions/catalog";
import { useState } from "react";
import { AssetThumb } from "@/components/ui/asset-thumb";
import { cx } from "@/components/ui/primitives";
import { ColorPreview } from "./color-preview";
import { DimensionSketch } from "./dimension-sketch";
import { SketchDims } from "./sketch-dims";
import { useSelection } from "./selection-context";
import { ChairCarousel } from "./chair-carousel";
import { SpinViewer, type SpinData } from "./spin-viewer";
import { useSwatchColor } from "./swatch";
import type { PanelUpholstery, PanelVariant } from "./types";

type Item =
  | { kind: "photo"; id: number }
  | { kind: "color"; id: number }
  | { kind: "dims" }
  | { kind: "spin" };

/**
 * CB2-style product gallery: vertical thumbnail rail (photos, a dimensions view and a 360° view)
 * next to one large stage, with a caption line that follows the current selection.
 */
export function Gallery({
  name,
  photoIds,
  colorPreviewId = null,
  spins,
  variants,
  upholstery,
  chairs = [],
  cover,
  labels,
}: {
  name: string;
  photoIds: number[];
  /** Cut-out photo shown in the chosen fabric / leather colour. */
  colorPreviewId?: number | null;
  spins: SpinData[];
  variants: PanelVariant[];
  upholstery: PanelUpholstery[];
  /** Dining: chair names and the photo of the table with each (null = no photo). */
  chairs?: {
    name: string;
    code: string | null;
    price: string;
    photoId: number | null; // the table with this chair
    modelId: number | null; // cut-out of the chair model
  }[];
  /** Owner only: choose the product's cover from its photos. */
  cover?: {
    locale: string;
    category: string;
    slug: string;
    currentId: number | null;
    setLabel: string;
    isLabel: string;
    autoLabel: string;
  } | null;
  labels: {
    gallery: string;
    photo: string;
    dims: string;
    spin: string;
    sketchNote: string;
    spinHint: string;
    spinRotate: string;
    spinLeft: string;
    spinRight: string;
    colorPreview: string;
    chairPrev?: string;
    chairNext?: string;
  };
}) {
  const { variant, upholstery: u, chair, setChair } = useSelection();
  const dining = chairs.length > 0;
  const v = variants[variant];
  const chosen = upholstery[u];
  const tint = useSwatchColor(chosen?.swatch);

  // CB2 order: first photo, dimensions, (video →) 360°, then the other photos.
  const items: Item[] = [
    ...photoIds.slice(0, 1).map((id): Item => ({ kind: "photo", id })),
    ...(colorPreviewId !== null ? [{ kind: "color", id: colorPreviewId } as const] : []),
    ...(v?.sketch || v?.sketchPhotoId ? [{ kind: "dims" } as const] : []),
    ...(spins.length ? [{ kind: "spin" } as const] : []),
    ...photoIds.slice(1).map((id): Item => ({ kind: "photo", id })),
  ];
  const keyOf = (it: Item) => (it.kind === "photo" ? `p${it.id}` : it.kind);
  const [active, setActive] = useState<string | null>(null);
  // Choosing another fabric / leather shows it on the colour preview.
  const [seenU, setSeenU] = useState(u);
  if (u !== seenU) {
    setSeenU(u);
    if (colorPreviewId !== null) setActive("color");
  }
  // Choosing another piece (bed, wardrobe…) shows its own photo.
  const [seenV, setSeenV] = useState(variant);
  if (variant !== seenV) {
    setSeenV(variant);
    if (v?.photoId) setActive(`p${v.photoId}`);
  }
  // Choosing a chair shows the table with that chair; "table only" goes back to the first photo.
  const [seenC, setSeenC] = useState(chair);
  if (chair !== seenC) {
    setSeenC(chair);
    const id = chair === null ? photoIds[0] : chairs[chair]?.photoId;
    if (id) setActive(`p${id}`);
  }
  // A chair's room photo is not in the rail; it is shown on the stage while that chair is chosen.
  const chairPhoto = chair !== null ? chairs[chair]?.photoId : null;
  const item =
    items.find((it) => keyOf(it) === active) ??
    (chairPhoto && active === `p${chairPhoto}`
      ? ({ kind: "photo", id: chairPhoto } as const)
      : null) ??
    items[0];

  const caption = [
    name,
    v?.label,
    chosen?.name,
    chair !== null ? chairs[chair]?.name : null,
    v?.dimsShort,
  ]
    .filter(Boolean)
    .join(" / ");

  return (
    <section
      aria-label={labels.gallery}
      className="flex flex-col-reverse gap-3 lg:sticky lg:top-6 lg:flex-row lg:self-start"
    >
      {items.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto pb-1 lg:max-h-[calc(100vh-6rem)] lg:w-[4.5rem] lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:overflow-x-visible">
          {items.map((it, i) => (
            <li key={keyOf(it)} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(keyOf(it))}
                aria-pressed={item === it}
                aria-label={
                  it.kind === "dims"
                    ? labels.dims
                    : it.kind === "color"
                      ? labels.colorPreview
                      : it.kind === "spin"
                        ? labels.spin
                        : labels.photo.replace("{n}", String(i + 1))
                }
                className={cx(
                  "relative block size-16 overflow-hidden bg-sand lg:size-[4.5rem]",
                  item === it ? "border-b-2 border-ink" : "opacity-80 hover:opacity-100",
                )}
              >
                {(it.kind === "photo" || it.kind === "color") && (
                  <AssetThumb assetId={it.id} alt="" className="object-cover" />
                )}
                {it.kind === "color" && tint && (
                  <svg viewBox="0 0 10 10" aria-hidden className="absolute right-1 bottom-1 size-4">
                    <circle cx="5" cy="5" r="4.5" fill={tint} stroke="#fff" />
                  </svg>
                )}
                {it.kind === "dims" && (
                  <span className="flex h-full items-center justify-center bg-paper text-2xl">
                    ↔
                  </span>
                )}
                {it.kind === "spin" && (
                  <span className="flex h-full items-center justify-center bg-ink text-xs tracking-widest text-ivory">
                    360°
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      <figure className="min-w-0 flex-1">
        {/* Dining: photos at their own shape and full width (room scenes must read clearly). */}
        <div
          className={cx(
            "relative overflow-hidden",
            dining && item?.kind === "photo" ? "bg-paper" : "aspect-[4/3] bg-sand",
          )}
        >
          {item?.kind === "photo" && dining && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={item.id}
              src={`/api/media/${item.id}/preview`}
              alt={name}
              className="photo-in block h-auto max-h-[85vh] w-full object-contain"
            />
          )}
          {item?.kind === "photo" && !dining && (
            <AssetThumb
              key={item.id}
              assetId={item.id}
              kind="preview"
              alt={name}
              className="bg-paper object-contain"
            />
          )}
          {item?.kind === "color" && (
            <div className="relative h-full bg-paper">
              <ColorPreview
                src={`/api/media/${item.id}/preview`}
                color={tint}
                texture={
                  chosen && "assetId" in chosen.swatch
                    ? `/api/media/${chosen.swatch.assetId}/preview`
                    : null
                }
                label={`${name} — ${chosen?.name ?? ""}`}
              />
              <span className="absolute bottom-3 left-3 bg-paper/90 px-2 py-1 text-xs text-stone">
                {labels.colorPreview}
              </span>
            </div>
          )}
          {item?.kind === "dims" && (v?.sketchPhotoId || v?.sketch) && (
            <div className="flex h-full flex-col justify-center bg-paper p-4">
              {v.sketchPhotoId ? (
                <SketchDims
                  key={variant}
                  src={`/api/media/${v.sketchPhotoId}/preview`}
                  widthCm={v.sketch?.kind === "straight" ? v.sketch.w : null}
                  heightCm={v.sketch?.kind === "straight" ? v.sketch.h : null}
                  depthCm={v.sketch?.kind === "straight" ? v.sketch.d : null}
                  ariaLabel={v.sketchLabel}
                />
              ) : (
                <DimensionSketch key={variant} sketch={v.sketch!} ariaLabel={v.sketchLabel} />
              )}
              <p className="px-2 text-xs text-stone">{labels.sketchNote}</p>
            </div>
          )}
          {item?.kind === "spin" && (
            <SpinViewer
              spins={spins}
              tint={tint}
              labels={{
                rotate: labels.spinRotate,
                left: labels.spinLeft,
                right: labels.spinRight,
                colorPreview: labels.colorPreview,
              }}
            />
          )}
        </div>
        {cover && item?.kind === "photo" && (
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
            {cover.currentId === item.id ? (
              <span className="rounded-full bg-bronze/15 px-2.5 py-1 text-bronze-dark">
                ★ {cover.isLabel}
              </span>
            ) : (
              <form action={setCoverAction}>
                <input type="hidden" name="locale" value={cover.locale} />
                <input type="hidden" name="category" value={cover.category} />
                <input type="hidden" name="slug" value={cover.slug} />
                <input type="hidden" name="assetId" value={item.id} />
                <button
                  type="submit"
                  className="min-h-9 border border-ink px-3 tracking-wide hover:border-bronze hover:text-bronze-dark"
                >
                  ★ {cover.setLabel}
                </button>
              </form>
            )}
            {cover.currentId !== null && (
              <form action={setCoverAction}>
                <input type="hidden" name="locale" value={cover.locale} />
                <input type="hidden" name="category" value={cover.category} />
                <input type="hidden" name="slug" value={cover.slug} />
                <input type="hidden" name="assetId" value="auto" />
                <button type="submit" className="min-h-9 text-stone underline hover:text-ink">
                  {cover.autoLabel}
                </button>
              </form>
            )}
          </div>
        )}
        <figcaption className="mt-2 text-xs text-stone">
          {caption}
          {item?.kind === "spin" && <span className="block mt-1">{labels.spinHint}</span>}
        </figcaption>

        {/* Dining: chair carousel under the photo (active chair large in the middle, neighbours
            smaller and faded); choosing one shows the table with it. */}
        {dining && (
          <ChairCarousel
            chairs={chairs}
            chair={chair}
            setChair={setChair}
            labels={{
              prev: labels.chairPrev ?? "",
              next: labels.chairNext ?? "",
            }}
          />
        )}
      </figure>
    </section>
  );
}
