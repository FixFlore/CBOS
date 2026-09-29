import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mediaAssets } from "@/server/db/schema";
import { nameOf, slugOf } from "@/server/prototype/catalog-data";
import { ingestFolder } from "@/server/usecases/media/ingest";
import { setUsageStatus } from "@/server/usecases/media/review";
import {
  getCatalogProduct,
  listCatalogCategories,
  listCatalogCategory,
} from "@/server/usecases/prototype-catalog";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";
import { makeJpeg } from "../helpers/images";

let env: TestEnv;
let config: ReturnType<typeof testConfig>;
let users: Awaited<ReturnType<typeof seedUsers>>;
const owner = () => ctxFor(env.db, config, users.ownerP);
const sales = () => ctxFor(env.db, config, users.salesP);

beforeEach(async () => {
  env = await createTestDb();
  config = testConfig(env.dataDir);
  users = await seedUsers(env.db, config);
  const lib = path.join(env.dir, "Produkts");
  await makeJpeg(path.join(lib, "Sofa", "Astana Sofa", "a1.jpg"), { seed: 31 });
  await makeJpeg(path.join(lib, "Sofa", "Astana Sofa", "a2.jpg"), { seed: 32 });
  await makeJpeg(path.join(lib, "Sofa", "Orange Sofa", "o1.jpg"), { seed: 33 });
  await makeJpeg(path.join(lib, "Door", "Aspen", "d1.jpg"), { seed: 34 });
  await ingestFolder(owner(), { rootPath: lib });
});
afterEach(() => env.cleanup());

describe("prototype catalog (photo folders + verified facts)", () => {
  it("groups photos into products per category, with verified facts only", () => {
    expect(listCatalogCategories(owner()).map((c) => [c.key, c.products])).toEqual([
      ["sofa", 2],
      ["door", 1],
    ]);
    const sofas = listCatalogCategory(owner(), "sofa").products;
    expect(sofas.map((p) => [p.name, p.photos, p.variantCount])).toEqual([
      ["Astana Sofa", 2, 3],
      ["Orange Sofa", 1, 0],
    ]);
    const door = listCatalogCategory(owner(), "door").products[0]!;
    expect(door).toMatchObject({ name: "Aspen", code: "021", priceEur: 590 });
    // No facts known for Orange → nothing invented.
    expect(sofas[1]).toMatchObject({ code: null, priceEur: null });
  });

  it("shows a product page with its photos, variants and related products", () => {
    const p = getCatalogProduct(owner(), "sofa", "astana-sofa");
    expect(p.name).toBe("Astana Sofa");
    expect(p.photoIds).toHaveLength(2);
    expect(p.facts?.variants?.map((v) => v.code)).toEqual(["30288", "30289", "30290"]);
    expect(p.related.map((r) => r.slug)).toEqual(["orange-sofa"]);
    expect(() => getCatalogProduct(owner(), "sofa", "nope")).toThrow(
      expect.objectContaining({ code: "not_found" }),
    );
    expect(() => listCatalogCategory(owner(), "nope")).toThrow(
      expect.objectContaining({ code: "not_found" }),
    );
  });

  it("hides do-not-use photos from sales and requires sign-in", () => {
    const orange = env.db
      .select()
      .from(mediaAssets)
      .all()
      .find((a) => getCatalogProduct(owner(), "sofa", "orange-sofa").photoIds.includes(a.id))!;
    setUsageStatus(owner(), {
      assetId: orange.id,
      version: orange.version,
      usageStatus: "do_not_use",
    });
    expect(listCatalogCategory(sales(), "sofa").products.map((p) => p.slug)).toEqual([
      "astana-sofa",
    ]);
    expect(listCatalogCategory(owner(), "sofa").products).toHaveLength(2);
    expect(() => listCatalogCategories(ctxFor(env.db, config, null))).toThrow(
      expect.objectContaining({ code: "unauthenticated" }),
    );
  });

  it("derives names and URLs from folder names", () => {
    expect(nameOf("Coffee Table/C,t Giro")).toBe("Giro");
    expect(nameOf("Dinning Tabble/Walnut_")).toBe("Walnut");
    expect(nameOf("Door/VenturA")).toBe("Ventura");
    expect(slugOf("Coffee Table/C,t Giro")).toBe("c-t-giro");
    expect(slugOf("Sofa/Astana Sofa")).toBe("astana-sofa");
  });
});
