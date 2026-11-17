"use client";

import type { DoorConfig } from "@/lib/shared/door-pricing";

// The offer cart ("Shporta"): products picked on catalog pages before an offer exists.
// Kept in this browser only (a showroom tablet keeps its cart); prices are shown for orientation —
// the server prices every line again when the offer is made.
// ponytail: per-device cart; move to a table if sales need the same cart on several devices.

/** A configured door: size, plus the configurator's other choices (ADR-030). */
export type CartDoor = {
  widthCm: number | null;
  heightCm: number | null;
  handleId?: number | null; // older carts only: the handle is its own cart item now
} & Partial<Omit<DoorConfig, "widthCm" | "heightCm">>;

export type CartItem = {
  sellableId: number;
  material: "fabric" | "leather" | null; // sofas
  materialText: string;
  door?: CartDoor | null; // doors: the configuration
  qty: number;
  name: string; // "Astana — Divan 4-vendësh", display only
  price: string | null; // formatted unit price, display only
};

const KEY = "bertoos.offer-cart.v1";
const EVENT = "bertoos-cart";

export function readCart(): CartItem[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? (v as CartItem[]) : [];
  } catch {
    return [];
  }
}

export function writeCart(items: CartItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // storage blocked (private mode): the cart simply stays empty
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Same product + material/door choices → quantities add up. */
export function addToCart(item: CartItem) {
  const items = readCart();
  const same = items.find(
    (i) =>
      i.sellableId === item.sellableId &&
      i.material === item.material &&
      i.materialText === item.materialText &&
      JSON.stringify(i.door ?? null) === JSON.stringify(item.door ?? null),
  );
  if (same) same.qty += item.qty;
  else items.push(item);
  writeCart(items);
}

export function onCartChange(fn: () => void) {
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", fn);
  };
}

// The draft being filled from the catalog ("+ Shto produkt" in the offer): catalog pages preselect
// it instead of the cart. Per tab; ignored when that offer is no longer one of the user's drafts.
const TARGET = "bertoos.target-offer";

export function setTargetOffer(offerId: number) {
  try {
    sessionStorage.setItem(TARGET, String(offerId));
  } catch {
    // storage blocked: the catalog simply defaults to the cart
  }
}

/** For useSyncExternalStore: the target only changes on another page. */
export const noSubscribe = () => () => {};

export function readTargetOffer(): number | null {
  try {
    return Number(sessionStorage.getItem(TARGET)) || null;
  } catch {
    return null;
  }
}
