import { describe, expect, it } from "vitest";
import {
  add,
  areaPriceEur,
  CurrencyMismatchError,
  formatMoney,
  money,
  multiplyByQuantity,
  parseAmountToMinor,
  percentOf,
} from "@/lib/shared/money";
import { format, fromMilli, of, parse, QuantityError, type UnitSpec } from "@/lib/shared/quantity";

// Units here are TEST fixtures only; the real unit list is a pending business decision.
const piece: UnitSpec = { code: "piece", maxDecimals: 0 };
const metre: UnitSpec = { code: "m", maxDecimals: 2, label: "m" };
const sqm: UnitSpec = { code: "m2", maxDecimals: 2, label: "m²" };

describe("money", () => {
  it("never mixes currencies", () => {
    expect(() => add(money(100, "EUR"), money(100, "USD"))).toThrow(CurrencyMismatchError);
  });
  it("rounds half-up at the line formula", () => {
    // 2,360.40 € × 123 (real export offer line) = 290,329.20 €
    expect(multiplyByQuantity(money(236_040, "EUR"), 123_000).amountMinor).toBe(29_032_920);
    // 0.05 € × 1.5 = 0.075 → 0.08
    expect(multiplyByQuantity(money(5, "EUR"), 1_500).amountMinor).toBe(8);
    expect(percentOf(money(10_001, "EUR"), 1_000).amountMinor).toBe(1_000); // 1000.1 → 1000
    expect(percentOf(money(10_005, "EUR"), 1_000).amountMinor).toBe(1_001); // 1000.5 → 1001
  });
  it("rejects unsafe amounts", () => {
    expect(() => money(Number.MAX_SAFE_INTEGER + 2, "EUR")).toThrow(RangeError);
  });
});

describe("quantity (thousandths)", () => {
  it("stores 1 piece = 1000, 1.5 m = 1500, 2.25 m² = 2250", () => {
    expect(of(1, piece).milli).toBe(1000);
    expect(parse("1,5", metre, "sq").milli).toBe(1500);
    expect(parse("2.25", sqm, "en").milli).toBe(2250);
  });
  it("rejects — never rounds — precision the unit does not allow", () => {
    expect(() => parse("1,5", piece, "sq")).toThrow(QuantityError);
    expect(() => parse("1,255", metre, "sq")).toThrow(QuantityError);
    expect(() => fromMilli(1500, piece)).toThrow(QuantityError);
  });
  it("rejects ambiguous separators and invalid values", () => {
    expect(() => parse("1.500", metre, "sq")).toThrow(QuantityError);
    expect(() => parse("1,5", metre, "en")).toThrow(QuantityError);
    expect(() => parse("0", piece, "sq")).toThrow(QuantityError);
    expect(() => parse("-2", piece, "sq")).toThrow(QuantityError);
  });
  it("formats without ever showing the scaled integer", () => {
    expect(format(of(2, piece), "sq")).toBe("2");
    expect(format(parse("1,5", metre, "sq"), "sq")).toBe("1,5 m");
    expect(format(parse("2,25", sqm, "sq"), "sq")).toBe("2,25 m²");
    expect(format(parse("2.25", sqm, "en"), "en")).toBe("2.25 m²");
  });
});

describe("typed amounts (price form)", () => {
  it("accepts Albanian/English formats and never uses float cents", () => {
    expect(parseAmountToMinor("3180")).toBe(318000);
    expect(parseAmountToMinor("1.250,50")).toBe(125050);
    expect(parseAmountToMinor("1250.5")).toBe(125050);
    expect(parseAmountToMinor("1,250.05 €")).toBe(125005);
    expect(parseAmountToMinor("0,1")).toBe(10);
    for (const bad of ["", "abc", "-5", "12.345", "1e3"]) expect(parseAmountToMinor(bad)).toBeNaN();
  });
});

describe("leather price rule (ADR-028)", () => {
  it("is 2 × the fabric price, exactly", async () => {
    const { leatherPrice } = await import("@/server/domain/catalog/pricing");
    expect(leatherPrice(money(318000, "EUR"))).toEqual(money(636000, "EUR"));
    expect(leatherPrice(money(80950, "EUR"))).toEqual(money(161900, "EUR"));
  });
});

describe("formatMoney (EUR without Intl, equal to Node's sq-AL / en-GB)", () => {
  it("matches Intl for typical amounts", () => {
    for (const minor of [0, 50, 44000, 318000, 1234550, 123456789])
      for (const locale of ["sq", "en"] as const)
        expect(formatMoney(money(minor, "EUR"), 2, locale)).toBe(
          new Intl.NumberFormat(locale === "sq" ? "sq-AL" : "en-GB", {
            style: "currency",
            currency: "EUR",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }).format(minor / 100),
        );
  });
});

describe("areaPriceEur (custom dining table size)", () => {
  it("matches the showroom tags", () => {
    expect(areaPriceEur(200, 110, 457)).toBe(1005); // Era 110x200
    expect(areaPriceEur(180, 110, 457)).toBe(905); // tag 904
    expect(areaPriceEur(160, 90, 440)).toBe(634); // Ada tag 633
    expect(areaPriceEur(180, 90, 827)).toBe(1340); // Mea La Te
    expect(areaPriceEur(160, 90, 642)).toBe(924); // Valerie K tag 925
  });
  it("rounds half up to whole euros", () => {
    expect(areaPriceEur(100, 50, 1)).toBe(1); // 0.5 → 1
    expect(areaPriceEur(100, 49, 1)).toBe(0); // 0.49 → 0
  });
});
