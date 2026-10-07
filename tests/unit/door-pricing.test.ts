import { describe, expect, it } from "vitest";
import {
  configProblem,
  normalize,
  optionPriceMinor,
  priceDoor,
  standardConfig,
  type DoorSpec,
} from "@/lib/shared/door-pricing";

const single: DoorSpec = { leaf: 1, glass: 0 };
const std = { widthCm: 90, heightCm: 200 };
const price = (s: DoorSpec, c: Partial<ReturnType<typeof standardConfig>>, st = std) =>
  priceDoor(s, st, 44000, { ...standardConfig(s, st), ...c });

describe("door configurator rules (ADR-030, amended 2026-10-07)", () => {
  it("the catalogue price holds up to 100 × 200; +40 € wider, +40 € taller, +40 € above 240", () => {
    expect(price(single, {}).unitMinor).toBe(44000);
    expect(price(single, { widthCm: 60, heightCm: 190 }).unitMinor).toBe(44000); // smaller: same
    expect(price(single, { widthCm: 101 }).unitMinor).toBe(48000);
    expect(price(single, { heightCm: 201 }).unitMinor).toBe(48000);
    expect(price(single, { heightCm: 241 }).unitMinor).toBe(52000);
    expect(price(single, { widthCm: 110, heightCm: 250 }).lines.map((l) => l.key)).toEqual([
      "base",
      "wide",
      "tall",
    ]);
  });

  it("a door whose standard is 250 cm high is free up to its own height", () => {
    const tall = { widthCm: 90, heightCm: 250 };
    expect(price(single, {}, tall).unitMinor).toBe(44000);
    expect(price(single, { heightCm: 260 }, tall).unitMinor).toBe(48000);
  });

  it("double and 1.5-leaf doors: judged per leaf, surcharges × 2; visible hinges −20 € each", () => {
    const double: DoorSpec = { leaf: 2, glass: "i" };
    const d = { widthCm: 200, heightCm: 200 };
    expect(price(double, {}, d).unitMinor).toBe(44000); // 2 × 100 cm leaves
    expect(price(double, { heightCm: 210 }, d).unitMinor).toBe(52000);
    expect(price(double, { hinge: "visible" }, d).unitMinor).toBe(44000 - 6 * 2000);
    expect(price(single, { hinge: "visible" }).unitMinor).toBe(44000 - 3 * 2000);
  });

  it("tubular core +30 €; fanlight in proportion to its height; no fanlight on built-in or sliding", () => {
    expect(price(single, { core: "tubular" }).unitMinor).toBe(47000);
    // (440 + 40) × 40 / 210 = 91,43 €
    expect(price(single, { heightCm: 210, transom: true, transomCm: 40 }).unitMinor).toBe(
      48000 + 9143,
    );
    const slide: DoorSpec = { leaf: "s", glass: 0 };
    expect(normalize(slide, { ...standardConfig(slide, std), transom: true }).transom).toBe(false);
  });

  it("blocked choices fall back: veneer stays original, full glass gets visible hinges", () => {
    const veneer: DoorSpec = { leaf: 1, glass: 0, veneer: true };
    expect(normalize(veneer, { ...standardConfig(veneer, std), color: "navy" }).color).toBe("orig");
    const glass: DoorSpec = { leaf: 1, glass: "f" };
    expect(standardConfig(glass, std).hinge).toBe("visible");
    expect(price(glass, {}).unitMinor).toBe(44000); // no discount: glass hinges are the only kind
    const entry: DoorSpec = { leaf: 1, glass: 0, entry: true };
    expect(normalize(entry, { ...standardConfig(entry, std), lock: "wc" }).lock).toBe("key");
  });

  it("sizes and measures outside production are refused", () => {
    expect(configProblem(single, std, standardConfig(single, std))).toBeNull();
    expect(configProblem(single, std, { ...standardConfig(single, std), widthCm: 130 })).toBe(
      "size_range",
    );
    expect(configProblem(single, std, { ...standardConfig(single, std), wallCm: 60 })).toBe(
      "wall_range",
    );
  });

  it("a handle: the standard is included; another adds its full price; no price = not choosable", () => {
    expect(optionPriceMinor(7, 7, null)).toBe(0);
    expect(optionPriceMinor(8, 7, 2000)).toBe(2000);
    expect(optionPriceMinor(8, 7, null)).toBeNull();
  });
});
