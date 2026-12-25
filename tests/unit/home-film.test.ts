import { expect, it } from "vitest";
import { parseFilmTime } from "@/lib/shared/home-film";

it("reads the saved film time and ignores anything else", () => {
  expect(parseFilmTime("12.3")).toBe(12.3);
  expect(parseFilmTime("0.0")).toBe(0);
  for (const bad of [undefined, "", "-1", "NaN", "1e9", '5"onerror=x']) {
    expect(parseFilmTime(bad)).toBeNull();
  }
});
