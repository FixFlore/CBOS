import { describe, expect, it } from "vitest";
import {
  approvalReasons,
  exportPrice,
  lineAmounts,
  offerTotals,
} from "@/server/domain/offers/totals";

describe("offer totals (ADR-029)", () => {
  it("line % discount, extra € discount, VAT included, 70 % advance", () => {
    // The real offer: 705 € bed, 10 % discount, extra 5 € discount.
    const line = {
      kind: "variant" as const,
      groupLabel: "Dhoma e gjumit",
      ...lineAmounts(70500, 1000, 1000),
    };
    expect(line).toMatchObject({ grossMinor: 70500, discountMinor: 7050, netMinor: 63450 });
    const t = offerTotals([line], {
      extraDiscountMinor: 500,
      vatRateBp: 1800,
      advanceBp: 7000,
      export: false,
    });
    expect(t).toMatchObject({
      subtotalMinor: 63450,
      totalMinor: 62950,
      vatMinor: 9603, // 62950 − round(62950 / 1.18)
      advanceMinor: 44065,
      remainingMinor: 18885,
      effectiveDiscountBp: 1071, // (705 − 629,50) / 705 — line % and extra € together
      groups: [{ label: "Dhoma e gjumit", netMinor: 63450 }],
    });
    expect(approvalReasons([line], t.effectiveDiscountBp, false)).toEqual(["discount"]);
  });

  it("exactly 5 % needs no approval; custom lines and export always do", () => {
    const line = { kind: "bundle" as const, groupLabel: null, ...lineAmounts(100000, 1000, 500) };
    const t = offerTotals([line], {
      extraDiscountMinor: 0,
      vatRateBp: 1800,
      advanceBp: 7000,
      export: false,
    });
    expect(t.effectiveDiscountBp).toBe(500);
    expect(approvalReasons([line], 500, false)).toEqual([]);
    const custom = { kind: "custom" as const, groupLabel: null, ...lineAmounts(9900, 2000, 0) };
    expect(approvalReasons([line, custom], 500, true)).toEqual(["custom", "export"]);
    // Custom lines do not count toward the catalog discount.
    expect(
      offerTotals([line, custom], {
        extraDiscountMinor: 0,
        vatRateBp: 1800,
        advanceBp: 7000,
        export: true,
      }),
    ).toMatchObject({ totalMinor: 114800, vatMinor: 0, effectiveDiscountBp: 500 });
  });

  it("export price = local ÷ 1.18, half-up to the cent", () => {
    expect(exportPrice(318000)).toBe(269492); // 3180 € → 2694,92 €
    expect(exportPrice(118)).toBe(100);
  });
});
