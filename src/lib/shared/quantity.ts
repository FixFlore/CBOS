// Quantities (ADR-022, product-model.md § Quantities):
// stored as integer thousandths (1 unit = 1000); every unit defines maxDecimals (0–3).
// Precision beyond the unit is REJECTED, never rounded. Users never see the scaled integer.
// The list of units and their precision is a business decision (validation round 2) — callers
// pass the unit in; nothing is hard-coded here.

export type UnitSpec = { code: string; maxDecimals: 0 | 1 | 2 | 3; label?: string };
export type Quantity = { readonly milli: number; readonly unit: UnitSpec };

export const MAX_QTY_MILLI = 1_000_000_000;

export class QuantityError extends Error {}

export function stepMilli(unit: UnitSpec): number {
  return 10 ** (3 - unit.maxDecimals);
}

export function fromMilli(milli: number, unit: UnitSpec): Quantity {
  if (!Number.isInteger(milli) || milli <= 0 || milli > MAX_QTY_MILLI)
    throw new QuantityError("Quantity out of range");
  if (milli % stepMilli(unit) !== 0)
    throw new QuantityError(`At most ${unit.maxDecimals} decimals allowed for ${unit.code}`);
  return { milli, unit };
}

/** Quantity.of(2, piece) — whole units, the common case stays simple. */
export function of(whole: number, unit: UnitSpec): Quantity {
  if (!Number.isInteger(whole)) throw new QuantityError("Use parse() for decimal quantities");
  return fromMilli(whole * 1000, unit);
}

const DECIMAL_SEPARATOR: Record<"sq" | "en" | "de", string> = { sq: ",", en: ".", de: "," };

/**
 * Parses user input in the given locale. Only the locale's decimal separator is accepted and
 * thousands separators are rejected (avoids "1.500" meaning 1500 vs 1.5).
 */
export function parse(input: string, unit: UnitSpec, locale: "sq" | "en" | "de"): Quantity {
  const sep = DECIMAL_SEPARATOR[locale];
  const s = input.trim();
  const re = sep === "," ? /^(\d+)(?:,(\d+))?$/ : /^(\d+)(?:\.(\d+))?$/;
  const m = re.exec(s);
  if (!m) throw new QuantityError("Invalid quantity");
  const intPart = m[1]!;
  const frac = m[2] ?? "";
  if (frac.length > unit.maxDecimals)
    throw new QuantityError(`At most ${unit.maxDecimals} decimals allowed for ${unit.code}`);
  const milli = Number(intPart) * 1000 + Number((frac + "000").slice(0, 3));
  return fromMilli(milli, unit);
}

/** "2", "1,5 m", "2,25 m²" — trailing zeros trimmed, never more decimals than the unit allows. */
export function format(q: Quantity, locale: "sq" | "en" | "de", withUnit = true): string {
  const sep = DECIMAL_SEPARATOR[locale];
  const whole = Math.floor(q.milli / 1000);
  const frac = String(q.milli % 1000)
    .padStart(3, "0")
    .slice(0, q.unit.maxDecimals)
    .replace(/0+$/, "");
  const number = frac ? `${whole}${sep}${frac}` : String(whole);
  return withUnit && q.unit.label ? `${number} ${q.unit.label}` : number;
}
