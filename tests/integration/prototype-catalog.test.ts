import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mediaAssets } from "@/server/db/schema";
import { nameOf, slugOf } from "@/server/prototype/catalog-data";
import { ingestFolder } from "@/server/usecases/media/ingest";
import { setUsageStatus } from "@/server/usecases/media/review";
import {
  colourOf,
  getCatalogProduct,
  listCatalogCategories,
  listCatalogCategory,
  resolveUpholstery,
} from "@/server/usecases/prototype-catalog";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";
import { makeJpeg } from "../helpers/images";

// Categories that are still a design prototype (photo folders + verified facts). Sofas moved to
// the database (ADR-028) — see catalog.test.ts.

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
  await makeJpeg(path.join(lib, "Door", "Aspen", "d1.jpg"), { seed: 31 });
  await makeJpeg(path.join(lib, "Door", "Aspen", "d2.jpg"), { seed: 32 });
  await makeJpeg(path.join(lib, "Door", "Zeta", "z1.jpg"), { seed: 33 });
  await makeJpeg(path.join(lib, "Kitchen", "Adore", "k1.jpg"), { seed: 34 });
  await ingestFolder(owner(), { rootPath: lib });
});

describe("real fabrics", () => {
  it("lists one swatch per sample photo, by collection and colour", async () => {
    const fabrics = path.join(env.dir, "Sofa Fabrics", "Davis - Coco");
    await makeJpeg(path.join(fabrics, "COCO - Coco 38b.jpg"), { seed: 41 });
    await makeJpeg(path.join(fabrics, "COCO - Coco 09.jpg"), { seed: 42 });
    await makeJpeg(path.join(fabrics, "COCO - Coco pfp.jpg"), { seed: 43 }); // not a colour
    await ingestFolder(owner(), { rootPath: path.join(env.dir, "Sofa Fabrics") });
    const coco = resolveUpholstery(sales()).filter((u) => u.collection === "Davis Coco");
    expect(coco.map((u) => [u.name.sq, u.kind, u.test])).toEqual([
      ["09", "fabric", false],
      ["38b", "fabric", false],
    ]);
    expect(colourOf("VIBE - Vibe 70.png", "Davis Vibe")).toBe("70");
    expect(colourOf("MATT VELVET - Matt Velvet 12.jpg", "Davis Matt Velvet")).toBe("12");
    expect(colourOf("odd name.jpg", "Davis Coco")).toBe("odd name");
  });
});
afterEach(() => env.cleanup());

describe("prototype catalog (photo folders + verified facts)", () => {
  it("groups photos into products per category, with verified facts only", () => {
    // Doors moved to the database (ADR-030): no longer a prototype tile (the folder logic below
    // still works for the categories that remain prototypes).
    expect(listCatalogCategories(owner()).map((c) => [c.key, c.products])).toEqual([
      ["kitchen", 1],
    ]);
    const doors = listCatalogCategory(owner(), "door").products;
    expect(doors.map((p) => [p.name, p.photos])).toEqual([
      ["Aspen", 2],
      ["Zeta", 1],
    ]);
    expect(doors[0]).toMatchObject({ code: "021", priceEur: 590 });
    // No facts known for Zeta → nothing invented.
    expect(doors[1]).toMatchObject({ code: null, priceEur: null });
  });

  it("shows a product page with its photos, facts and related products", () => {
    const p = getCatalogProduct(owner(), "door", "aspen");
    expect(p.name).toBe("Aspen");
    expect(p.photoIds).toHaveLength(2);
    expect(p.facts?.variants?.map((v) => v.code)).toEqual(["021"]);
    expect(p.related.map((r) => r.slug)).toEqual(["zeta"]);
    expect(() => getCatalogProduct(owner(), "door", "nope")).toThrow(
      expect.objectContaining({ code: "not_found" }),
    );
    expect(() => listCatalogCategory(owner(), "nope")).toThrow(
      expect.objectContaining({ code: "not_found" }),
    );
  });

  it("hides do-not-use photos from sales and requires sign-in", () => {
    const zeta = env.db
      .select()
      .from(mediaAssets)
      .all()
      .find((a) => getCatalogProduct(owner(), "door", "zeta").photoIds.includes(a.id))!;
    setUsageStatus(owner(), { assetId: zeta.id, version: zeta.version, usageStatus: "do_not_use" });
    expect(listCatalogCategory(sales(), "door").products.map((p) => p.slug)).toEqual(["aspen"]);
    expect(listCatalogCategory(owner(), "door").products).toHaveLength(2);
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
