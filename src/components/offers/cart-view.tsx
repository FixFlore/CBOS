"use client";

import { useEffect, useState } from "react";
import { onCartChange, readCart, setTargetOffer, writeCart, type CartItem } from "./cart";

type Labels = {
  empty: string;
  remove: string;
  decrease: string;
  increase: string;
  fabric: string;
  leather: string;
};

/** The cart's items with quantity and remove; the list goes to the server as a hidden field. */
export function CartView({ labels, catalogHref }: { labels: Labels; catalogHref: string }) {
  const [items, setItems] = useState<CartItem[]>([]);
  useEffect(() => {
    const load = () => setItems(readCart());
    load();
    return onCartChange(load);
  }, []);
  const change = (i: number, qty: number) =>
    writeCart(
      qty < 1
        ? items.filter((_, k) => k !== i)
        : items.map((x, k) => (k === i ? { ...x, qty } : x)),
    );

  if (!items.length)
    return (
      <p className="text-sm text-stone">
        {labels.empty}{" "}
        <a href={catalogHref} className="text-ink underline">
          →
        </a>
      </p>
    );
  return (
    <>
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(
          items.map(({ sellableId, material, materialText, door, qty }) => ({
            sellableId,
            material,
            materialText,
            door: door ?? null,
            qty,
          })),
        )}
      />
      <ul className="flex flex-col divide-y divide-line">
        {items.map((x, i) => (
          <li
            key={`${x.sellableId}-${x.material}-${x.materialText}-${JSON.stringify(x.door ?? null)}`}
            className="flex items-center gap-3 py-3"
          >
            <div className="min-w-0 flex-1">
              <p className="font-medium">{x.name}</p>
              <p className="text-xs text-stone">
                {[
                  x.material && (x.material === "leather" ? labels.leather : labels.fabric),
                  x.materialText,
                  x.price,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="flex items-center">
              <button
                type="button"
                aria-label={labels.decrease}
                onClick={() => change(i, x.qty - 1)}
                className="size-11 text-lg"
              >
                −
              </button>
              <span className="flex size-11 items-center justify-center border border-line bg-paper text-sm">
                {x.qty}
              </span>
              <button
                type="button"
                aria-label={labels.increase}
                onClick={() => change(i, x.qty + 1)}
                className="size-11 text-lg"
              >
                +
              </button>
            </div>
            <button
              type="button"
              onClick={() => change(i, 0)}
              className="min-h-11 text-xs text-rust"
            >
              {labels.remove}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Empties the cart once its offer exists (rendered on the new offer's page). */
export function ClearCart() {
  useEffect(() => writeCart([]), []);
  return null;
}

/** "Shporta (3)" in the menu. */
export function CartCount() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const load = () => setN(readCart().reduce((s, x) => s + x.qty, 0));
    load();
    return onCartChange(load);
  }, []);
  return n ? (
    <span className="ml-2 rounded-full bg-bronze px-2 text-xs text-ivory">{n}</span>
  ) : null;
}

/** "+ Shto produkt": open the catalog with this draft preselected as where products go. */
export function AddFromCatalog({
  offerId,
  href,
  label,
}: {
  offerId: number;
  href: string;
  label: string;
}) {
  return (
    <a
      href={href}
      onClick={() => setTargetOffer(offerId)}
      className="inline-flex min-h-11 items-center rounded-[var(--radius-card)] bg-ink px-5 text-sm tracking-wide text-ivory hover:bg-bronze-dark"
    >
      + {label}
    </a>
  );
}
