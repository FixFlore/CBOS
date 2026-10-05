import { describe, expect, it } from "vitest";
import { freeSize, optionPriceMinor, sizeSurchargeMinor } from "@/lib/shared/door-pricing";

const base = { widthMm: 900, heightMm: 2000 };

describe("door pricing (owner, 2026-10-01; ADR-030)", () => {
  it("single doors are free up to 100 cm wide and their own height; then +10 € per started 10 cm", () => {
    // ABSTRACT 90×200 (owner, 2026-10-05)
    expect(sizeSurchargeMinor(base, base)).toBe(0);
    expect(sizeSurchargeMinor(base, { widthMm: 1000, heightMm: 2000 })).toBe(0);
    expect(sizeSurchargeMinor(base, { widthMm: 1010, heightMm: 2000 })).toBe(1000);
    expect(sizeSurchargeMinor(base, { widthMm: 1000, heightMm: 2010 })).toBe(1000);
    expect(sizeSurchargeMinor(base, { widthMm: 1100, heightMm: 2000 })).toBe(1000);
    expect(sizeSurchargeMinor(base, { widthMm: 1110, heightMm: 2100 })).toBe(3000); // 590 €
    expect(sizeSurchargeMinor(base, { widthMm: 800, heightMm: 1900 })).toBe(0); // smaller: no reduction
  });

  it("1.5- and 2-leaf doors are free only up to their own width", () => {
    expect(freeSize({ widthMm: 1400, heightMm: 2000 })).toEqual({ widthMm: 1400, heightMm: 2000 });
    expect(
      sizeSurchargeMinor({ widthMm: 2000, heightMm: 2000 }, { widthMm: 2010, heightMm: 2000 }),
    ).toBe(1000);
  });

  it("the standard handle/hinge is included; another adds its full price; no price = not choosable", () => {
    expect(optionPriceMinor(7, 7, null)).toBe(0);
    expect(optionPriceMinor(8, 7, 2000)).toBe(2000);
    expect(optionPriceMinor(8, 7, null)).toBeNull();
    expect(optionPriceMinor(8, null, 1500)).toBe(1500); // no standard recorded yet
  });
});
