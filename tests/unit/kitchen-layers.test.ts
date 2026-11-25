import { describe, expect, it } from "vitest";
import { KITCHEN_GROUPS } from "@/lib/shared/kitchen-options";
import { kitchenViewLayers } from "@/server/usecases/kitchens";

describe("kitchen 3D layers", () => {
  it("maps bg.png plus <group>_<id>.png files; without a background there is no view", () => {
    const files = new Map([
      ["bg.png", 1],
      ["front_white.png", 2],
      ["handle_black.png", 3],
      ["notes.txt", 4],
    ]);
    expect(kitchenViewLayers(files)).toEqual({
      bg: 1,
      layers: { front_white: 2, handle_black: 3 },
    });
    expect(kitchenViewLayers(new Map([["front_white.png", 2]]))).toBeNull();
  });

  it("every group has options and the handleless option draws no layer", () => {
    for (const g of KITCHEN_GROUPS) expect(g.options.length).toBeGreaterThan(0);
    expect(KITCHEN_GROUPS.find((g) => g.key === "handle")!.empty).toBe("gola");
  });
});
