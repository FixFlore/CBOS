"use client";

// The offer cart ("Shporta"): products picked on catalog pages before an offer exists.
// Kept in this browser only (a showroom tablet keeps its cart); prices are shown for orientation —
// the server prices every line again when the offer is made.
// ponytail: per-device cart; move to a table if sales need the same cart on several devices.

export type CartDoor = {
  widthCm: number | null;
  heightCm: number | null;
  handleId: number | null;
  hingeId: number | null;
};

export type CartItem = {
  sellableId: number;
  material: "fabric" | "leather" | null; // sofas
  materialText: string;
  door?: CartDoor | null; // doors: size, handle, hinges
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
