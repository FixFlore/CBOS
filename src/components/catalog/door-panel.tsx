"use client";

import { useState, useSyncExternalStore } from "react";
import { addToCart, noSubscribe, readTargetOffer } from "@/components/offers/cart";
import { AssetThumb } from "@/components/ui/asset-thumb";
import { cx } from "@/components/ui/primitives";
import { freeSize, optionPriceMinor, sizeSurchargeMinor } from "@/lib/shared/door-pricing";
import { formatMoney, money } from "@/lib/shared/money";
import { addFromCatalogAction } from "@/server/actions/offers";
import type { PanelOfferTarget } from "./types";

// Door configurator: size, handle, hinges → live price (same rule as the server, ADR-030);
// then into the cart or a draft offer. The server prices the line again when it is added.

export type DoorPanelOption = {
  id: number;
  group: "handle" | "hinge";
  code: string | null;
  label: string;
  priceMinor: number | null;
  photoAssetId: number | null;
  standard: boolean;
};

type Labels = {
  code: string;
  vatNote: string;
  stepSize: string;
  width: string;
  height: string;
  sizeRule: string; // "Price valid up to {size}; every started 10 cm more: +10 €"
  stepHandle: string;
  stepHinge: string;
  handleExtra: string;
  hingeExtra: string;
  standard: string;
  noStandard: string;
  awaiting: string;
  doorPrice: string;
  sizeExtra: string;
  total: string;
  quantity: string;
  decrease: string;
  increase: string;
  chooseOffer: string;
  cartOption: string;
  addToOffer: string;
  addedToCart: string;
  goToCart: string;
  priceAwaiting: string;
};

export function DoorPanel({
  door,
  options,
  offerTarget,
  locale,
  labels,
}: {
  door: {
    sellableId: number;
    name: string;
    code: string | null;
    priceMinor: number | null;
    widthCm: number;
    heightCm: number;
    currency: string;
  };
  options: DoorPanelOption[];
  offerTarget: PanelOfferTarget | null;
  locale: "sq" | "en";
  labels: Labels;
}) {
  const fmt = (minor: number) => formatMoney(money(minor, door.currency), 2, locale);
  const [width, setWidth] = useState(door.widthCm);
  const [height, setHeight] = useState(door.heightCm);
  const standardOf = (g: "handle" | "hinge") => options.find((o) => o.group === g && o.standard);
  const [chosen, setChosen] = useState({
    handle: standardOf("handle")?.id ?? null,
    hinge: standardOf("hinge")?.id ?? null,
  });
  const [qty, setQty] = useState(1);
  // Coming from "+ Shto produkt" in a draft: that draft is preselected (stored per tab).
  const stored = useSyncExternalStore(noSubscribe, readTargetOffer, () => null);
  const [picked, setTarget] = useState<string | null>(null);
  const target =
    picked ??
    (stored && offerTarget?.drafts.some((d) => d.id === stored) ? String(stored) : "cart");
  const [added, setAdded] = useState<string | null>(null);

  const free = freeSize({ widthMm: door.widthCm * 10, heightMm: door.heightCm * 10 });
  const sizeMinor = sizeSurchargeMinor(
    { widthMm: door.widthCm * 10, heightMm: door.heightCm * 10 },
    { widthMm: (width || door.widthCm) * 10, heightMm: (height || door.heightCm) * 10 },
  );
  const extra = (g: "handle" | "hinge") => {
    const o = options.find((x) => x.id === chosen[g]);
    return o ? optionPriceMinor(o.id, standardOf(g)?.id ?? null, o.priceMinor) : 0;
  };
  const handleMinor = extra("handle") ?? 0;
  const hingeMinor = extra("hinge") ?? 0;
  const total =
    door.priceMinor === null ? null : door.priceMinor + sizeMinor + handleMinor + hingeMinor;
  const doorFields = {
    widthCm: width === door.widthCm ? null : width,
    heightCm: height === door.heightCm ? null : height,
    handleId: chosen.handle,
    hingeId: chosen.hinge,
  };

  const optionStep = (g: "handle" | "hinge", title: string) => {
    const list = options.filter((o) => o.group === g);
    const std = standardOf(g);
    return (
      <section className="border-t border-line py-4">
        <h2 className="mb-1 font-medium">{title}</h2>
        {!std && <p className="mb-2 text-xs text-stone">{labels.noStandard}</p>}
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {list.map((o) => {
            const add = optionPriceMinor(o.id, std?.id ?? null, o.priceMinor);
            const selectable = add !== null;
            return (
              <li key={o.id}>
                <button
                  type="button"
                  disabled={!selectable}
                  aria-pressed={chosen[g] === o.id}
                  onClick={() =>
                    setChosen((c) => ({ ...c, [g]: c[g] === o.id ? (std?.id ?? null) : o.id }))
                  }
                  title={o.label}
                  className={cx(
                    "flex w-full flex-col items-center gap-1 border bg-paper p-1.5 text-center text-[11px] leading-tight disabled:opacity-50",
                    chosen[g] === o.id ? "border-ink" : "border-line hover:border-bronze",
                  )}
                >
                  <span className="block aspect-square w-full">
                    {o.photoAssetId !== null && (
                      <AssetThumb assetId={o.photoAssetId} alt={o.label} />
                    )}
                  </span>
                  <span className="font-medium">{o.code}</span>
                  <span className="text-stone">
                    {o.standard ? labels.standard : add === null ? labels.awaiting : `+${fmt(add)}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {chosen[g] !== null && (
          <p className="mt-2 text-xs text-stone">
            {options.find((o) => o.id === chosen[g])?.label}
          </p>
        )}
      </section>
    );
  };

  return (
    <div className="flex flex-col">
      <div className="pb-4">
        <p className="font-[family-name:var(--font-sans)] text-2xl">
          {total !== null ? (
            fmt(total)
          ) : (
            <span className="text-base text-stone">{labels.priceAwaiting}</span>
          )}
        </p>
        <p className="mt-1 text-xs text-stone">{labels.vatNote}</p>
        {door.code && (
          <p className="mt-3 text-sm text-stone">
            {labels.code}: <span className="text-ink">{door.code}</span>
          </p>
        )}
      </div>

      <section className="border-t border-line py-4">
        <h2 className="mb-2 font-medium">{labels.stepSize}</h2>
        <div className="flex items-end gap-3">
          {(
            [
              [labels.width, width, setWidth],
              [labels.height, height, setHeight],
            ] as const
          ).map(([label, value, set]) => (
            <label key={label} className="flex flex-col gap-1 text-xs text-stone">
              {label}
              <input
                type="number"
                min={40}
                max={400}
                step={1}
                value={value}
                onChange={(e) => set(Number(e.target.value))}
                className="min-h-11 w-24 border border-line bg-paper px-2 text-sm text-ink"
              />
            </label>
          ))}
          <span className="pb-3 text-sm text-stone">cm</span>
        </div>
        <p className="mt-2 text-xs text-stone">
          {labels.sizeRule.replace("{size}", `${free.widthMm / 10} × ${free.heightMm / 10} cm`)}
        </p>
      </section>

      {optionStep("handle", labels.stepHandle)}
      {optionStep("hinge", labels.stepHinge)}

      {total !== null && (
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-line py-4 text-sm">
          <dt>{labels.doorPrice}</dt>
          <dd className="text-right">{fmt(door.priceMinor!)}</dd>
          {sizeMinor > 0 && (
            <>
              <dt>{labels.sizeExtra}</dt>
              <dd className="text-right">+{fmt(sizeMinor)}</dd>
            </>
          )}
          {handleMinor > 0 && (
            <>
              <dt>{labels.handleExtra}</dt>
              <dd className="text-right">+{fmt(handleMinor)}</dd>
            </>
          )}
          {hingeMinor > 0 && (
            <>
              <dt>{labels.hingeExtra}</dt>
              <dd className="text-right">+{fmt(hingeMinor)}</dd>
            </>
          )}
          <dt className="font-medium">{labels.total}</dt>
          <dd className="text-right font-medium">{fmt(total)}</dd>
        </dl>
      )}

      <div className="sticky bottom-0 z-10 -mx-1 border-t border-line bg-ivory px-1 pt-3 pb-4">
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
            {total !== null ? (qty > 1 ? `${qty} × ${fmt(total)}` : fmt(total)) : ""}
          </p>
        </div>
        {offerTarget && (
          <form action={addFromCatalogAction} className="mt-3 flex flex-col gap-2">
            <input type="hidden" name="locale" value={offerTarget.locale} />
            <input type="hidden" name="sellableId" value={door.sellableId} />
            <input type="hidden" name="door" value={JSON.stringify(doorFields)} />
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
              disabled={total === null}
              onClick={
                target === "cart"
                  ? () => {
                      const name = `${door.name} — ${width} × ${height} cm`;
                      addToCart({
                        sellableId: door.sellableId,
                        material: null,
                        materialText: "",
                        door: doorFields,
                        qty,
                        name,
                        price: total === null ? null : fmt(total),
                      });
                      setAdded(labels.addedToCart.replace("{name}", name));
                    }
                  : undefined
              }
              className="min-h-12 w-full bg-ink text-sm tracking-widest text-ivory hover:bg-bronze-dark disabled:opacity-50"
            >
              {labels.addToOffer}
            </button>
            {added && (
              <p role="status" className="text-center text-sm text-moss">
                {added}{" "}
                <a href={offerTarget.cartHref} className="text-ink underline">
                  {labels.goToCart}
                </a>
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
