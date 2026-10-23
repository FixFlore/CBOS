"use client";

import { type ReactNode, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/primitives";
import { useSelection } from "./selection-context";
import { Swatch } from "./swatch";
import { addToCart, noSubscribe, readTargetOffer } from "@/components/offers/cart";
import { addFromCatalogAction } from "@/server/actions/offers";
import type { PanelOfferTarget, PanelSetPrice, PanelUpholstery, PanelVariant } from "./types";

const SWATCHES_FIRST = 12; // CB2 shows a first batch, then "Load 12 more"

type Labels = {
  code: string;
  stepSize: string;
  stepMaterial: string;
  stepOther: string;
  otherPricesUnknown: string;
  options: string; // "{n} opsione"
  fabric: string;
  leather: string;
  fabricPrice: string;
  leatherPrice: string;
  testNote: string;
  testBadge: string;
  loadMore: string; // "Shfaq edhe {n}"
  summary: string;
  change: string;
  priceAwaiting: string;
  vatNote: string;
  quantity: string;
  decrease: string;
  increase: string;
  addToOffer: string;
  addToOfferSoon: string;
  addSet: string;
  chooseOffer: string;
  noDrafts: string;
  newOffer: string;
  cartOption: string;
  addedToCart: string; // "{name} u shtua në shportë."
  goToCart: string;
};

/** One numbered, collapsible step (CB2: "1. Size  104" Sofa   2 options  —"). */
function Step({
  id,
  n,
  title,
  summary,
  count,
  children,
}: {
  id: string;
  n: number;
  title: string;
  summary: string;
  count: string;
  children: ReactNode;
}) {
  return (
    <details id={id} open className="group scroll-mt-6 border-t border-line py-4">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <span className="font-medium">
          {n}. {title}
        </span>
        <span className="flex-1 truncate text-sm">{summary}</span>
        <span className="text-sm text-stone">{count}</span>
        <span aria-hidden className="w-5 text-center text-lg leading-none">
          <span className="group-open:hidden">+</span>
          <span className="hidden group-open:inline">—</span>
        </span>
      </summary>
      <div className="pt-3">{children}</div>
    </details>
  );
}

/**
 * CB2-style configurator for the showroom: price, 1. size, 2. material (fabric/leather swatches),
 * further options, selection summary and a sticky "quantity · price · add to offer" bar.
 */
export function ProductPanel({
  variants,
  upholstery,
  otherOptions,
  setPrice,
  offerTarget = null,
  labels,
}: {
  variants: PanelVariant[];
  upholstery: PanelUpholstery[];
  otherOptions: { group: string; values: string[] }[];
  setPrice: PanelSetPrice | null;
  offerTarget?: PanelOfferTarget | null;
  labels: Labels;
}) {
  const { variant: i, setVariant, upholstery: u, setUpholstery } = useSelection();
  const [kind, setKind] = useState<"fabric" | "leather">(upholstery[0]?.kind ?? "fabric");
  const [showAll, setShowAll] = useState(false);
  const [qty, setQty] = useState(1);
  // Coming from "+ Shto produkt" in a draft: that draft is preselected (stored per tab).
  const stored = useSyncExternalStore(noSubscribe, readTargetOffer, () => null);
  const [picked, setTarget] = useState<string | null>(null);
  const target =
    picked ??
    (stored && offerTarget?.drafts.some((d) => d.id === stored) ? String(stored) : "cart");
  const [added, setAdded] = useState<string | null>(null);
  const chosen = upholstery[u];
  // Prices follow the chosen material: leather = 2 × fabric (computed on the server).
  const leather = chosen?.kind === "leather";
  const material = chosen?.kind ?? "fabric";
  const materialText = chosen ? `${chosen.collection} — ${chosen.name}` : "";
  const toCart = (sellableId: number, name: string, price: string | null) => {
    addToCart({ sellableId, material, materialText, qty, name, price });
    setAdded(labels.addedToCart.replace("{name}", name));
  };
  const pick = (x: { price: string | null; priceLeather: string | null }) =>
    leather && x.priceLeather !== null ? x.priceLeather : x.price;
  const cur = variants[i];
  const v = cur && { ...cur, price: pick(cur) };
  const set = setPrice && {
    ...setPrice,
    price: pick(setPrice),
    pieces: setPrice.pieces.map((p) => ({ label: p.label, price: pick(p) })),
  };
  // Many collections (fabrics): one at a time, the chosen material's collection first.
  const collections = [
    ...new Set(upholstery.filter((x) => x.kind === kind).map((x) => x.collection)),
  ];
  const [pickedColl, setColl] = useState<string | null>(null);
  const coll =
    pickedColl && collections.includes(pickedColl)
      ? pickedColl
      : chosen?.kind === kind
        ? chosen.collection
        : collections[0];
  const ofKind = upholstery.filter((x) => x.kind === kind && x.collection === coll);
  const shown = showAll ? ofKind : ofKind.slice(0, SWATCHES_FIRST);
  const count = (n: number) => labels.options.replace("{n}", String(n));
  let step = 0;

  return (
    <div className="flex flex-col">
      {/* Price (CB2: sale price line) and code (CB2: SKU line). */}
      <div className="pb-4">
        {set ? (
          <>
            <p className="font-[family-name:var(--font-sans)] text-2xl">
              {set.price ?? <span className="text-base text-stone">{set.awaiting}</span>}{" "}
              <span className="align-middle text-xs text-stone">{set.totalLabel}</span>
            </p>
            <p className="mt-1 text-xs text-stone">{set.note}</p>
            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
              {set.pieces.map((p, k) => (
                <div key={k} className="contents">
                  <dt>{p.label}</dt>
                  <dd className={p.price ? "text-right" : "text-right text-xs text-stone"}>
                    {p.price ?? set.awaiting}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <>
            <p className="font-[family-name:var(--font-sans)] text-2xl">
              {v?.price ?? <span className="text-base text-stone">{labels.priceAwaiting}</span>}
            </p>
            {v?.price && <p className="mt-1 text-xs text-stone">{labels.vatNote}</p>}
          </>
        )}
        <p className="mt-3 text-sm text-stone">
          {labels.code}: <span className="text-ink">{v?.code ?? "—"}</span>
        </p>
      </div>

      {variants.length > 1 && (
        <Step
          id="step-size"
          n={++step}
          title={labels.stepSize}
          summary={v?.label ?? ""}
          count={count(variants.length)}
        >
          <div className="grid grid-cols-2 gap-2">
            {variants.map((x, n) => (
              <button
                key={n}
                type="button"
                onClick={() => setVariant(n)}
                aria-pressed={n === i}
                className={cx(
                  "flex min-h-14 flex-col items-center justify-center bg-paper px-3 py-2 text-sm transition-colors",
                  n === i ? "border-2 border-ink" : "border border-line hover:border-ink",
                )}
              >
                <span>{x.label}</span>
                {x.dimsShort && <span className="text-xs text-stone">{x.dimsShort}</span>}
              </button>
            ))}
          </div>
        </Step>
      )}

      {upholstery.length > 0 && chosen && (
        <Step
          id="step-material"
          n={++step}
          title={labels.stepMaterial}
          summary={`${chosen.collection} — ${chosen.name}`}
          count={count(upholstery.length)}
        >
          <div className="border border-line bg-paper">
            <div className="flex gap-4 border-b border-line p-4">
              <div className="size-14 shrink-0 overflow-hidden border border-line">
                <Swatch art={chosen.swatch} alt={chosen.name} />
              </div>
              <div className="text-sm">
                <p className="font-medium">
                  {chosen.collection} — {chosen.name}
                </p>
                <p>{chosen.type}</p>
                <p
                  className={cx(
                    "mt-1 text-xs",
                    chosen.kind === "leather" ? "text-amber" : "text-stone",
                  )}
                >
                  {chosen.kind === "leather" ? labels.leatherPrice : labels.fabricPrice}
                </p>
              </div>
            </div>

            <div className="p-3">
              <div className="grid grid-cols-2 gap-1 bg-sand p-1" role="group">
                {(["fabric", "leather"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={kind === k}
                    onClick={() => {
                      setKind(k);
                      setShowAll(false);
                    }}
                    className={cx(
                      "min-h-11 text-sm transition-colors",
                      kind === k ? "bg-paper shadow-sm" : "text-stone hover:text-ink",
                    )}
                  >
                    {k === "fabric" ? labels.fabric : labels.leather}
                  </button>
                ))}
              </div>

              {collections.length > 1 && (
                <div className="mt-3 flex flex-wrap gap-1" role="group">
                  {collections.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={c === coll}
                      onClick={() => {
                        setColl(c);
                        setShowAll(false);
                      }}
                      className={cx(
                        "min-h-9 border px-2.5 text-xs transition-colors",
                        c === coll
                          ? "border-ink bg-ink text-paper"
                          : "border-line hover:border-ink",
                      )}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}

              {ofKind.some((x) => x.test) && (
                <p className="mt-3 text-xs text-bronze-dark">{labels.testNote}</p>
              )}

              <ul className="mt-3 grid grid-cols-3 gap-x-2 gap-y-4">
                {shown.map((x) => {
                  const idx = upholstery.indexOf(x);
                  return (
                    <li key={`${x.collection}-${x.name}`}>
                      <button
                        type="button"
                        onClick={() => setUpholstery(idx)}
                        aria-pressed={idx === u}
                        className="group/s flex w-full flex-col items-center text-center"
                      >
                        <span
                          className={cx(
                            "relative block aspect-square w-full overflow-hidden border p-1",
                            idx === u ? "border-ink" : "border-line group-hover/s:border-stone",
                          )}
                        >
                          <Swatch art={x.swatch} alt="" />
                          {x.test && (
                            <span className="absolute bottom-1 right-1 bg-paper/90 px-1 text-[0.55rem] tracking-wider text-stone">
                              {labels.testBadge}
                            </span>
                          )}
                        </span>
                        <span className="mt-1.5 text-xs font-medium leading-tight">{x.name}</span>
                        <span className="text-[0.7rem] leading-tight text-stone">
                          {x.collection}, {x.type}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {!showAll && ofKind.length > SWATCHES_FIRST && (
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="mt-4 min-h-11 w-full border border-line bg-paper text-xs tracking-widest hover:border-ink"
                >
                  {labels.loadMore.replace("{n}", String(ofKind.length - SWATCHES_FIRST))}
                </button>
              )}
            </div>
          </div>
        </Step>
      )}

      {otherOptions.length > 0 && (
        <Step
          id="step-other"
          n={++step}
          title={labels.stepOther}
          summary=""
          count={count(otherOptions.reduce((a, o) => a + o.values.length, 0))}
        >
          <div className="flex flex-col gap-4">
            {otherOptions.map((o) => (
              <div key={o.group}>
                <p className="mb-2 text-sm">{o.group}</p>
                <ul className="flex flex-wrap gap-2">
                  {o.values.map((val) => (
                    <li key={val} className="border border-line bg-paper px-3 py-1.5 text-xs">
                      {val}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <p className="text-xs text-stone">{labels.otherPricesUnknown}</p>
          </div>
        </Step>
      )}

      {/* CB2 "Selection Summary" with Edit links. */}
      <div className="border-t border-line py-4">
        <p className="mb-2 font-medium">{labels.summary}</p>
        <dl className="flex flex-col gap-1 text-sm">
          {variants.length > 1 && (
            <div className="flex gap-2">
              <dt className="text-stone">{labels.stepSize}:</dt>
              <dd className="flex-1">{v?.label}</dd>
              <a href="#step-size" className="text-xs underline">
                {labels.change}
              </a>
            </div>
          )}
          {chosen && (
            <div className="flex gap-2">
              <dt className="text-stone">{labels.stepMaterial}:</dt>
              <dd className="flex-1">
                {chosen.collection}, {chosen.name}
              </dd>
              <a href="#step-material" className="text-xs underline">
                {labels.change}
              </a>
            </div>
          )}
        </dl>
      </div>

      {/* Sticky bar (CB2: quantity · price · ADD TO CART). */}
      <div className="sticky bottom-0 z-10 -mx-1 border-t border-line bg-ivory px-1 pb-4 pt-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center" role="group" aria-label={labels.quantity}>
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              aria-label={labels.decrease}
              className="size-11 text-lg"
            >
              −
            </button>
            <span className="flex size-11 items-center justify-center border border-line bg-paper text-sm">
              {qty}
            </span>
            <button
              type="button"
              onClick={() => setQty((q) => q + 1)}
              aria-label={labels.increase}
              className="size-11 text-lg"
            >
              +
            </button>
          </div>
          <p className="text-right text-sm">
            {v?.price ? (
              qty > 1 ? (
                `${qty} × ${v.price}`
              ) : (
                v.price
              )
            ) : (
              <span className="text-xs text-stone">{labels.priceAwaiting}</span>
            )}
          </p>
        </div>
        {offerTarget && cur?.sellableId ? (
          // Into the cart (a new offer, made later) or straight into one of the user's drafts.
          <form action={addFromCatalogAction} className="mt-3 flex flex-col gap-2">
            <input type="hidden" name="locale" value={offerTarget.locale} />
            <input type="hidden" name="sellableId" value={cur.sellableId} />
            <input type="hidden" name="material" value={material} />
            <input type="hidden" name="materialText" value={materialText} />
            <input type="hidden" name="qty" value={qty} />
            <label className="flex items-center gap-2 text-xs text-stone">
              {labels.chooseOffer}
              <select
                name="offerId"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="min-h-11 min-w-0 flex-1 border border-line bg-paper px-2 text-sm text-ink"
              >
                <option value="cart">{labels.cartOption}</option>
                {offerTarget.drafts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type={target === "cart" ? "button" : "submit"}
              disabled={!v?.price && !v?.priceLeather}
              onClick={
                target === "cart"
                  ? () =>
                      toCart(
                        cur.sellableId!,
                        `${offerTarget.productName} — ${cur.label}`,
                        v?.price ?? null,
                      )
                  : undefined
              }
              className="min-h-12 w-full bg-ink text-sm tracking-widest text-ivory hover:bg-bronze-dark disabled:opacity-50"
            >
              {labels.addToOffer}
            </button>
            {setPrice?.sellableId && (
              <button
                type={target === "cart" ? "button" : "submit"}
                disabled={!set?.price}
                name="setId"
                value={setPrice.sellableId}
                onClick={
                  target === "cart"
                    ? () =>
                        toCart(
                          setPrice.sellableId!,
                          `${offerTarget.productName} — ${setPrice.label}`,
                          set?.price ?? null,
                        )
                    : undefined
                }
                className="min-h-11 w-full border border-ink text-sm tracking-wide hover:border-bronze hover:text-bronze-dark disabled:opacity-50"
              >
                {labels.addSet} ({setPrice.label})
              </button>
            )}
            {added && (
              <p role="status" className="text-center text-sm text-moss">
                {added}{" "}
                <a href={offerTarget.cartHref} className="text-ink underline">
                  {labels.goToCart}
                </a>
              </p>
            )}
          </form>
        ) : (
          <>
            <button
              type="button"
              disabled
              className="mt-3 min-h-12 w-full bg-ink text-sm tracking-widest text-ivory disabled:opacity-60"
            >
              {labels.addToOffer}
            </button>
            <p className="mt-1.5 text-center text-xs text-stone">{labels.addToOfferSoon}</p>
          </>
        )}
      </div>
    </div>
  );
}
