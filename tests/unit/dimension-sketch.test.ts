import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DimensionSketch, type Sketch } from "@/components/catalog/dimension-sketch";

const render = (sketch: Sketch) =>
  renderToStaticMarkup(createElement(DimensionSketch, { sketch, ariaLabel: "sketch" }));

describe("dimension sketch", () => {
  it("labels printed sizes and marks unknown ones with ?", () => {
    const svg = render({ kind: "straight", w: 330, h: 100, d: null });
    expect(svg).toContain(">330 cm<");
    expect(svg).toContain(">100 cm<");
    expect(svg).toContain(">?<");
    expect(svg).not.toContain("NaN");
  });

  it("draws corners and very narrow armchairs without broken geometry", () => {
    const corner = render({ kind: "corner", a: 345, b: 290, h: null });
    expect(corner).toContain(">345 cm<");
    expect(corner).toContain(">290 cm<");
    expect(render({ kind: "straight", w: 72, h: 100, d: null })).not.toMatch(/NaN|Infinity/);
    expect(corner).not.toMatch(/NaN|Infinity/);
  });
});
