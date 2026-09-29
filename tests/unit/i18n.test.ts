import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getDictionary, t } from "@/lib/shared/i18n";

function keys(obj: unknown, prefix = ""): string[] {
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    typeof v === "string" ? [`${prefix}${k}`] : keys(v, `${prefix}${k}.`),
  );
}
const load = (p: string) => JSON.parse(fs.readFileSync(path.resolve(p), "utf8"));

describe("i18n dictionaries", () => {
  it("UI sq and en have identical keys", () => {
    expect(keys(load("src/i18n/ui/en.json")).sort()).toEqual(
      keys(load("src/i18n/ui/sq.json")).sort(),
    );
  });
  it("document dictionaries sq, en, de have identical keys", () => {
    const sq = keys(load("src/i18n/documents/sq.json")).sort();
    expect(keys(load("src/i18n/documents/en.json")).sort()).toEqual(sq);
    expect(keys(load("src/i18n/documents/de.json")).sort()).toEqual(sq);
  });
  it("interpolates parameters", () => {
    expect(t(getDictionary("en"), "media.results", { count: 3 })).toBe("3 images");
    expect(t(getDictionary("sq"), "media.results", { count: 3 })).toBe("3 imazhe");
  });
});
