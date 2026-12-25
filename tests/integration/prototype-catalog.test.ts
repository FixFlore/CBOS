import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mediaAssets, mediaSources } from "@/server/db/schema";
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

describe("showroom folder of a category", () => {
  it("bedrooms: Showroom/Dhoma Gjumi/<model> replaces the library photos, price tag left out", async () => {
    const lib = path.join(env.dir, "Produkts");
    await makeJpeg(path.join(lib, "Bedroom", "Stina", "old.jpg"), { seed: 51 });
    await ingestFolder(owner(), { rootPath: lib });
    const show = path.join(env.dir, "Showroom");
    await makeJpeg(path.join(show, "Dhoma Gjumi", "Stina", "Bed.jpeg"), { seed: 52 });
    await makeJpeg(path.join(show, "Dhoma Gjumi", "Stina", "Cover.jpeg"), { seed: 53 });
    await makeJpeg(path.join(show, "Dhoma Gjumi", "Stina", "price.JPG"), { seed: 54 });
    await makeJpeg(path.join(show, "Dhoma Gjumi", "Stina", "1.jpg"), { seed: 59 }); // not a gallery photo
    await makeJpeg(path.join(show, "Dhoma Gjumi", "Nova", "n.jpg"), { seed: 55 });
    await makeJpeg(path.join(show, "Dhoma Gjumi", "Berto", "Drawer and Wardrobe.jpeg"), {
      seed: 56,
    });
    await makeJpeg(path.join(show, "Dhoma Gjumi", "Berto", "Night Stand.jpeg"), { seed: 57 });
    await makeJpeg(path.join(show, "Dhoma Gjumi", "Luna", "Bed and nightstand.jpeg"), {
      seed: 58,
    });
    await ingestFolder(owner(), { rootPath: show });
    const idOf = (file: string) =>
      env.db
        .select()
        .from(mediaSources)
        .all()
        .find((x) => x.fileName === file)!.assetId;

    const cards = listCatalogCategory(sales(), "bedroom").products;
    const stina = cards.find((c) => c.name === "Stina")!;
    expect(stina).toMatchObject({ photos: 2, coverAssetId: idOf("Cover.jpeg") });
    expect(stina.setPriceEur).toBe(6025);
    expect(cards.some((c) => c.name === "Nova")).toBe(true);
    expect(getCatalogProduct(sales(), "bedroom", stina.slug).photoIds).toEqual([
      idOf("Cover.jpeg"),
      idOf("Bed.jpeg"),
    ]);
    // Each piece shows its own photo, matched by name (Shtrati ↔ "Bed").
    expect(getCatalogProduct(sales(), "bedroom", stina.slug).variantPhotoIds).toEqual([
      idOf("Bed.jpeg"),
      null,
      null,
      null,
      null,
    ]);
    // "Drawer and Wardrobe" belongs to both pieces; alternative sizes stay out of the set.
    const berto = cards.find((c) => c.name === "Berto")!;
    expect(berto.setPriceEur).toBe(2760);
    const pics = getCatalogProduct(sales(), "bedroom", berto.slug).variantPhotoIds;
    expect(pics.slice(0, 5)).toEqual([
      null,
      idOf("Drawer and Wardrobe.jpeg"),
      idOf("Drawer and Wardrobe.jpeg"),
      idOf("Night Stand.jpeg"),
      null,
    ]);
    // "nightstand" written together still finds "Night stands".
    const luna = cards.find((c) => c.name === "Luna")!;
    const lunaPics = getCatalogProduct(sales(), "bedroom", luna.slug).variantPhotoIds;
    expect([lunaPics[0], lunaPics[3]]).toEqual([
      idOf("Bed and nightstand.jpeg"),
      idOf("Bed and nightstand.jpeg"),
    ]);
  });
});

describe("dining tables with numbered room photos", () => {
  it("Lisa: table alone, then its views; chairs by number; price tag and sub-folder left out", async () => {
    const show = path.join(env.dir, "Showroom");
    const lisa = path.join(show, "Tryezari", "Lisa");
    const files = ["0.jpeg", "1.jpeg", "2.jpeg", "10.jpeg", "IMG_7924.JPG", "New folder/front.jpg"];
    for (const [i, f] of files.entries()) await makeJpeg(path.join(lisa, f), { seed: 70 + i });
    await ingestFolder(owner(), { rootPath: show });
    const idOf = (file: string) =>
      env.db
        .select()
        .from(mediaSources)
        .all()
        .find((x) => x.fileName === file)!.assetId;

    const cards = listCatalogCategory(sales(), "dining").products;
    expect(cards.map((c) => [c.name, c.photos, c.code, c.priceEur])).toEqual([
      ["Lisa", 5, "F21491", 813],
    ]);
    expect(["1.jpeg", "2.jpeg", "10.jpeg"].map(idOf)).toContain(cards[0]!.coverAssetId);
    const p = getCatalogProduct(sales(), "dining", "lisa");
    expect(p.photoIds).toEqual([idOf("0.jpeg"), idOf("front.jpg")]);
    const chair = (name: string) => p.chairs.find((c) => c.name === name)!.photoId;
    expect([chair("Almira"), chair("Bruno"), chair("Pandora"), chair("Santa")]).toEqual([
      idOf("1.jpeg"),
      idOf("2.jpeg"),
      idOf("10.jpeg"),
      null,
    ]);
  });
});

describe("scan started from inside the category folder", () => {
  it("still finds the models (the folder hint is only \"Nika\")", async () => {
    const dining = path.join(env.dir, "Showroom", "Tryezari");
    await makeJpeg(path.join(dining, "Nika", "0.jpeg"), { seed: 81 });
    await makeJpeg(path.join(dining, "Nika", "New folder", "front.jpg"), { seed: 82 });
    await ingestFolder(owner(), { rootPath: dining });
    const cards = listCatalogCategory(sales(), "dining").products;
    expect(cards.map((c) => [c.name, c.photos])).toEqual([["Nika", 2]]);
  });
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
    expect(nameOf("Coffee Table/Oslo M-Gold")).toBe("Oslo M-Gold");
    expect(nameOf("Coffee Table/Rio-L")).toBe("Rio-L");
    expect(slugOf("Coffee Table/C,t Giro")).toBe("c-t-giro");
    expect(slugOf("Sofa/Astana Sofa")).toBe("astana-sofa");
  });
});
