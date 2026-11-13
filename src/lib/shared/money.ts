// Money (ADR-010): integer minor units + ISO 4217 currency. No floats, no silent conversion.
// Currency minor digits are passed in by the caller (the currencies table arrives with the phase
// that first needs it). Rounding is half-up and happens only in this module.

export type Money = { readonly amountMinor: number; readonly currency: string };

export class CurrencyMismatchError extends Error {
  constructor(a: string, b: string) {
    super(`Currency mismatch: ${a} vs ${b}`);
  }
}

function assertSafe(n: number | bigint): number {
  const v = typeof n === "bigint" ? Number(n) : n;
  if (!Number.isSafeInteger(v)) throw new RangeError("Amount outside the safe integer range");
  return v;
}

export function money(amountMinor: number, currency: string): Money {
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error(`Invalid currency code: ${currency}`);
  return { amountMinor: assertSafe(amountMinor), currency };
}

function same(a: Money, b: Money) {
  if (a.currency !== b.currency) throw new CurrencyMismatchError(a.currency, b.currency);
}

export function add(a: Money, b: Money): Money {
  same(a, b);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function subtract(a: Money, b: Money): Money {
  same(a, b);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

/** Half-up division of non-negative BigInts. */
export function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n || numerator < 0n)
    throw new RangeError("divRoundHalfUp expects numerator ≥ 0, denominator > 0");
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/** amount × quantity (in thousandths), rounded half-up to minor units — ADR-022 line formula. */
export function multiplyByQuantity(price: Money, qtyMilli: number): Money {
  if (price.amountMinor < 0 || qtyMilli < 0)
    throw new RangeError("Negative values are not supported");
  return money(
    assertSafe(divRoundHalfUp(BigInt(price.amountMinor) * BigInt(qtyMilli), 1000n)),
    price.currency,
  );
}

/** amount × basis points / 10000, rounded half-up (discounts, VAT on net). */
export function percentOf(price: Money, bp: number): Money {
  if (!Number.isInteger(bp) || bp < 0 || bp > 10_000)
    throw new RangeError("Basis points must be 0..10000");
  return money(
    assertSafe(divRoundHalfUp(BigInt(price.amountMinor) * BigInt(bp), 10_000n)),
    price.currency,
  );
}

const NBSP = " ";

/**
 * "3180,00 €" (sq) / "€3,180.00" (en). EUR is formatted here, without Intl, because browsers
 * without Albanian locale data would print the English form; the output equals Node's sq-AL /
 * en-GB formatting (sq groups thousands only from 5 integer digits, with no-break spaces).
 */
export function formatMoney(m: Money, minorDigits: number, locale: "sq" | "en"): string {
  const factor = 10 ** minorDigits;
  if (m.currency === "EUR" && m.amountMinor >= 0) {
    const whole = String(Math.floor(m.amountMinor / factor));
    const frac = String(m.amountMinor % factor).padStart(minorDigits, "0");
    const group = (sep: string) => whole.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    return locale === "sq"
      ? `${whole.length >= 5 ? group(NBSP) : whole}${minorDigits ? `,${frac}` : ""}${NBSP}€`
      : `€${group(",")}${minorDigits ? `.${frac}` : ""}`;
  }
  return new Intl.NumberFormat(locale === "sq" ? "sq-AL" : "en-GB", {
    style: "currency",
    currency: m.currency,
    minimumFractionDigits: minorDigits,
    maximumFractionDigits: minorDigits,
  }).format(m.amountMinor / factor);
}

/**
 * A typed 2-decimal amount ("1.250,50", "1250.5", "1 250", "1250 €") → minor units; anything else → NaN.
 * No floats reach the result: the digits are joined as integers.
 */
export function parseAmountToMinor(raw: string): number {
  const s = raw.trim().replace(/[\s€]/g, "");
  const normalized = /,\d{1,2}$/.test(s)
    ? s.replace(/\./g, "").replace(",", ".")
    : s.replace(/,/g, "");
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!m) return Number.NaN;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

/** Dining table of a custom size: whole euros = length × width (cm) × €/m², rounded half-up. */
export function areaPriceEur(lengthCm: number, widthCm: number, eurPerM2: number): number {
  return Number(divRoundHalfUp(BigInt(lengthCm * widthCm * eurPerM2), 10_000n));
}
