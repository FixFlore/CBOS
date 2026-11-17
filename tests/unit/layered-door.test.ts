import { describe, expect, it } from "vitest";
import { plan } from "@/components/catalog/layered-door";

describe("door layer slicing", () => {
  it("gives the extra length only to the stretch zones, in proportion", () => {
    const segs = plan(
      84,
      [
        [0.5, 14.5],
        [25.25, 58.75],
        [69.5, 83.5],
      ],
      30,
    );
    const total = segs.reduce((s, x) => s + x.out, 0);
    expect(total).toBeCloseTo(114);
    expect(segs.filter((s) => !s.stretch).every((s) => s.out === s.to - s.from)).toBe(true);
    const z = segs.filter((s) => s.stretch).map((s) => s.out - (s.to - s.from));
    expect(z[0]).toBeCloseTo((30 * 14) / 61.5);
    expect(z[1]).toBeCloseTo((30 * 33.5) / 61.5);
  });
  it("shrinks too, never below 1 cm per zone", () => {
    const segs = plan(84, [[0.5, 14.5]], -100);
    expect(segs.find((s) => s.stretch)!.out).toBe(1);
  });
});
