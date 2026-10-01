import { describe, expect, it } from "vitest";
import { optionPriceMinor, sizeSurchargeMinor } from "@/lib/shared/door-pricing";

const base = { widthMm: 900, heightMm: 2000 };

describe("door pricing (owner, 2026-10-01; ADR-030)", () => {
  it("every started 10 cm above the standard size, in width or height, adds 10 €", () => {
    expect(sizeSurchargeMinor(base, base)).toBe(0);
    expect(sizeSurchargeMinor(base, { widthMm: 900, heightMm: 2100 })).toBe(1000);
    expect(sizeSurchargeMinor(base, { widthMm: 1000, heightMm: 2100 })).toBe(2000); // owner's example
    expect(sizeSurchargeMinor(base, { widthMm: 910, heightMm: 2000 })).toBe(1000); // started step
    expect(sizeSurchargeMinor(base, { widthMm: 800, heightMm: 1900 })).toBe(0); // smaller: no reduction
  });

  it("the standard handle/hinge is included; another adds its full price; no price = not choosable", () => {
    expect(optionPriceMinor(7, 7, null)).toBe(0);
    expect(optionPriceMinor(8, 7, 2000)).toBe(2000);
    expect(optionPriceMinor(8, 7, null)).toBeNull();
    expect(optionPriceMinor(8, null, 1500)).toBe(1500); // no standard recorded yet
  });
});
