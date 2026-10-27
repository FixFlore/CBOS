import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mediaAssets, mediaSources, priceListItems, products } from "@/server/db/schema";
import { ingestFolder } from "@/server/usecases/media/ingest";
import { setUsageStatus } from "@/server/usecases/media/review";
import {
  getSofaPrices,
  getSofaProduct,
  importCatalog,
  listSofaCatalog,
  setProductCover,
  setSellablePrice,
  syncSofaCatalog,
  type CatalogSeed,
} from "@/server/usecases/catalog";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";
import { makeJpeg } from "../helpers/images";

let env: TestEnv;
let config: ReturnType<typeof testConfig>;
let users: Awaited<ReturnType<typeof seedUsers>>;
const owner = () => ctxFor(env.db, config, users.ownerP);
const sales = () => ctxFor(env.db, config, users.salesP);

const seed: CatalogSeed = {
  sourceRef: "test sheet",
  products: [
    {
      name: "Noah",
      kind: "sofa",
      photoFolder: null,
      details: [],
      notes: [{ sq: "shënim", en: "note" }],
      pieces: [
        {
          labelSq: "Divan 3-vendësh",
          labelEn: "3-seat sofa",
          code: "10213",
          widthCm: 210,
          depthCm: 90,
          heightCm: 75,
          priceEur: 1050,
        },
        {
          labelSq: "Kolltuk",
          labelEn: "Armchair",
          code: "10214",
          widthCm: 95,
          depthCm: 90,
          heightCm: 75,
          priceEur: 580,
        },
      ],
      sets: [
        {
          labelSq: "Seti 3+3+1",
          labelEn: "Set 3+3+1",
          components: [
            [0, 2],
            [1, 1],
          ],
          priceEur: 2680,
        },
      ],
    },
    {
      name: "Petra",
      kind: "corner",
      photoFolder: null,
      details: [],
      notes: [],
      pieces: [
        {
          labelSq: "Kënd",
          labelEn: "Corner",
          code: "9187",
          widthCm: null,
          depthCm: null,
          heightCm: null,
          dimensionsText: "290x290",
          priceEur: null,
        },
      ],
      sets: [],
    },
  ],
};

beforeEach(async () => {
  env = await createTestDb();
  config = testConfig(env.dataDir);
  users = await seedUsers(env.db, config);
});
afterEach(() => env.cleanup());

describe("sofa catalog (ADR-028)", () => {
  it("imports once; re-import skips existing models instead of overwriting", () => {
    expect(importCatalog(owner(), seed)).toMatchObject({
      created: ["Noah (sofa)", "Petra (corner)"],
      prices: 3,
    });
    expect(importCatalog(owner(), seed)).toMatchObject({
      created: [],
      skipped: ["Noah (sofa)", "Petra (corner)"],
      prices: 0,
    });
    expect(() => importCatalog(sales(), seed)).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
  });

  it("shows fabric prices, derives leather = 2 × fabric, and keeps sets as compositions", () => {
    importCatalog(owner(), seed);
    const noah = listSofaCatalog(sales()).find((c) => c.name === "Noah")!;
    expect(noah).toMatchObject({
      setPriceMinor: 268000,
      priceFromMinor: 58000,
      pieces: 2,
      currency: "EUR",
    });

    const p = getSofaProduct(sales(), noah.slug);
    expect(
      p.pieces.map((x) => [x.code, x.widthCm, x.depthCm, x.heightCm, x.priceMinor, x.leatherMinor]),
    ).toEqual([
      ["10213", 210, 90, 75, 105000, 210000],
      ["10214", 95, 90, 75, 58000, 116000],
    ]);
    expect(p.sets[0]).toMatchObject({ priceMinor: 268000, leatherMinor: 536000 });
    expect(p.sets[0]!.components).toEqual([
      { pieceId: p.pieces[0]!.id, qty: 2 },
      { pieceId: p.pieces[1]!.id, qty: 1 },
    ]);
    expect(p.notes).toEqual([{ sq: "shënim", en: "note" }]);

    const petra = getSofaProduct(
      sales(),
      listSofaCatalog(sales()).find((c) => c.kind === "corner")!.slug,
    );
    expect(petra.pieces[0]).toMatchObject({
      dimensionsText: "290x290",
      priceMinor: null,
      leatherMinor: null,
    });
    // Slugs carry the internal id because names are not unique; a wrong name is not found.
    expect(() => getSofaProduct(sales(), `astana-${p.id}`)).toThrow(
      expect.objectContaining({ code: "not_found" }),
    );
    expect(() => listSofaCatalog(ctxFor(env.db, config, null))).toThrow(
      expect.objectContaining({ code: "unauthenticated" }),
    );
  });

  it("shows the model's photos, and showroom photos only as 360° frames in their order", async () => {
    const lib = path.join(env.dir, "Produkts");
    await makeJpeg(path.join(lib, "Sofa", "Astana Sofa", "a1.jpg"), { seed: 31 });
    const frames = ["IMG_6885.JPG", "IMG_6892.JPG", "IMG_6891.JPG"];
    for (const [i, f] of frames.entries())
      await makeJpeg(path.join(lib, "Sofa", "Astana", f), { seed: 40 + i });
    await ingestFolder(owner(), { rootPath: lib });
    importCatalog(owner(), {
      sourceRef: "test",
      products: [{ ...seed.products[0]!, name: "Astana", photoFolder: "Sofa/Astana Sofa" }],
    });
    const card = listSofaCatalog(owner())[0]!;
    expect(card).toMatchObject({ name: "Astana", photos: 1 });
    expect(card.coverAssetId).not.toBeNull();
    const p = getSofaProduct(owner(), card.slug);
    expect(p.photoIds).toHaveLength(1);
    expect(p.drawing).toMatchObject({ arm: "pillow", base: "plinth" });
    const byName = new Map(
      env.db
        .select()
        .from(mediaSources)
        .all()
        .map((s) => [s.fileName, s.assetId]),
    );
    expect(p.spins.map((s) => [s.label.en, s.frameIds])).toEqual([
      ["Armchair", frames.map((f) => byName.get(f))],
    ]);
  });

  it("adds the showroom folder Sofa/<name> to the gallery and lists pieces by seats", async () => {
    const lib = path.join(env.dir, "Showroom");
    await makeJpeg(path.join(lib, "Sofa", "Noah", "front.jpg"), { seed: 7 });
    await makeJpeg(path.join(lib, "Sofa", "Petra Corner", "c.jpg"), { seed: 8 });
    await ingestFolder(owner(), { rootPath: lib });
    const [three, arm] = seed.products[0]!.pieces;
    const four = { ...three!, labelSq: "Divan 4-vendësh", labelEn: "4-seat sofa", code: "4" };
    importCatalog(owner(), {
      ...seed,
      products: [
        { ...seed.products[0]!, pieces: [arm!, three!, four], sets: [] },
        seed.products[1]!,
      ],
    });
    const cards = listSofaCatalog(sales());
    expect(cards.map((c) => [c.name, c.photos])).toEqual([
      ["Noah", 1],
      ["Petra", 1],
    ]);
    const noah = getSofaProduct(sales(), cards[0]!.slug);
    expect(noah.photoIds).toEqual([cards[0]!.coverAssetId]);
    expect(noah.pieces.map((x) => x.label.en)).toEqual(["4-seat sofa", "3-seat sofa", "Armchair"]);
  });

  it("a photo named Cover / Main leads until the owner chooses a cover", async () => {
    const lib = path.join(env.dir, "Showroom");
    await makeJpeg(path.join(lib, "Sofa", "Noah", "a front.jpg"), { seed: 80 });
    await makeJpeg(path.join(lib, "Sofa", "Noah", "Main Cover.jpg"), { seed: 81 });
    await ingestFolder(owner(), { rootPath: lib });
    importCatalog(owner(), seed);
    const card = listSofaCatalog(sales()).find((c) => c.name === "Noah")!;
    const named = env.db
      .select()
      .from(mediaSources)
      .all()
      .find((s) => s.fileName === "Main Cover.jpg")!.assetId;
    expect(card.coverAssetId).toBe(named);
    expect(getSofaProduct(sales(), card.slug).photoIds[0]).toBe(named);
  });

  it("owner chooses the cover among the product's photos; it leads the gallery and the tile", async () => {
    const lib = path.join(env.dir, "Showroom");
    for (const [i, f] of ["a.jpg", "b.jpg", "c.jpg"].entries())
      await makeJpeg(path.join(lib, "Sofa", "Noah", f), { seed: 60 + i });
    await makeJpeg(path.join(lib, "Sofa", "Other", "x.jpg"), { seed: 70 });
    await ingestFolder(owner(), { rootPath: lib });
    importCatalog(owner(), seed);
    const slug = listSofaCatalog(owner()).find((c) => c.name === "Noah")!.slug;
    const [first, , third] = getSofaProduct(owner(), slug).photoIds;

    setProductCover(owner(), { slug, assetId: third! });
    expect(getSofaProduct(sales(), slug).photoIds[0]).toBe(third);
    expect(listSofaCatalog(sales()).find((c) => c.slug === slug)!.coverAssetId).toBe(third);

    // Only owners; only the product's own photos.
    expect(() => setProductCover(sales(), { slug, assetId: first! })).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    const other = env.db
      .select()
      .from(mediaAssets)
      .all()
      .find((a) => !getSofaProduct(owner(), slug).photoIds.includes(a.id))!;
    expect(() => setProductCover(owner(), { slug, assetId: other.id })).toThrow(
      expect.objectContaining({ code: "validation" }),
    );

    // A cover later marked do-not-use is not shown to sales: the automatic one is used.
    const a = env.db
      .select()
      .from(mediaAssets)
      .all()
      .find((x) => x.id === third)!;
    setUsageStatus(owner(), { assetId: a.id, version: a.version, usageStatus: "do_not_use" });
    expect(listSofaCatalog(sales()).find((c) => c.slug === slug)!.coverAssetId).not.toBe(third);

    setProductCover(owner(), { slug, assetId: null }); // back to automatic
    expect(getSofaProduct(owner(), slug).chosenCoverId).toBeNull();
  });

  it("syncs an approved list: adds, updates codes/prices with history, archives missing sofas", () => {
    importCatalog(owner(), {
      ...seed,
      products: [...seed.products, { ...seed.products[0]!, name: "Zeta" }],
    });
    const noahPiece = { ...seed.products[0]!.pieces[0]!, code: "N-NEW", priceEur: 1100 };
    const report = syncSofaCatalog(owner(), {
      sourceRef: "approved list",
      archiveMissingSofas: true,
      models: [
        {
          ...seed.products[0]!,
          kind: "sofa",
          pieces: [noahPiece, seed.products[0]!.pieces[1]!],
          notes: [],
        },
        {
          name: "Hudson",
          kind: "sofa",
          photoFolder: null,
          leatherOnly: true,
          details: [],
          pieces: [
            {
              labelSq: "Kolltuk",
              labelEn: "Armchair",
              code: "1428",
              widthCm: 95,
              depthCm: 95,
              heightCm: 76,
              priceEur: 1151,
            },
          ],
          sets: [],
        },
      ],
    });
    expect(report).toMatchObject({ created: ["Hudson"], archived: ["Zeta"] });
    expect(report.updated[0]).toMatch(/^Noah: product, Divan 3-vendësh, 1 price/);

    const names = listSofaCatalog(sales()).map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(["Noah", "Hudson", "Petra"])); // corner untouched
    expect(names).not.toContain("Zeta"); // archived, still in the database
    expect(
      env.db
        .select()
        .from(products)
        .all()
        .find((p) => p.name === "Zeta")?.status,
    ).toBe("archived");

    const noah = getSofaProduct(
      sales(),
      listSofaCatalog(sales()).find((c) => c.name === "Noah")!.slug,
    );
    expect(noah.pieces[0]).toMatchObject({
      code: "N-NEW",
      priceMinor: 110000,
      leatherMinor: 220000,
    });
    expect(noah.notes).toEqual([]);
    const history = getSofaPrices(
      owner(),
      listSofaCatalog(owner()).find((c) => c.name === "Noah")!.slug,
    ).items[0]!.history.map((h) => h.amountMinor);
    expect(history).toEqual([110000, 105000]);

    // Leather-only: the stored price IS the leather price (no × 2), and only leather is offered.
    const hudson = getSofaProduct(
      sales(),
      listSofaCatalog(sales()).find((c) => c.name === "Hudson")!.slug,
    );
    expect(hudson.pieces[0]).toMatchObject({ priceMinor: null, leatherMinor: 115100 });
    expect(hudson.upholstery.every((u) => u.kind === "leather")).toBe(true);

    // Re-applying the same list changes nothing; sales cannot sync.
    const again = syncSofaCatalog(owner(), {
      sourceRef: "approved list",
      archiveMissingSofas: true,
      models: [
        {
          ...seed.products[0]!,
          kind: "sofa",
          pieces: [noahPiece, seed.products[0]!.pieces[1]!],
          notes: [],
        },
      ],
    });
    expect(again).toMatchObject({ created: [], updated: [], prices: 0 });
    expect(() =>
      syncSofaCatalog(sales(), { sourceRef: "x", archiveMissingSofas: false, models: [] }),
    ).toThrow(expect.objectContaining({ code: "forbidden" }));
  });

  it("merges a duplicate model: archive by name, new photo folder, fabric prices (2026-10-15)", () => {
    importCatalog(owner(), {
      ...seed,
      products: [...seed.products, { ...seed.products[0]!, name: "Noah L" }],
    });
    const report = syncSofaCatalog(owner(), {
      sourceRef: "merge",
      archiveMissingSofas: false,
      archive: ["Noah L"],
      models: [{ ...seed.products[0]!, kind: "sofa", photoFolder: "Sofa/Noah" }],
    });
    expect(report.archived).toEqual(["Noah L"]);
    expect(report.updated[0]).toMatch(/^Noah: product/);
    const names = listSofaCatalog(sales()).map((c) => c.name);
    expect(names).toContain("Noah");
    expect(names).not.toContain("Noah L");
    expect(
      env.db
        .select()
        .from(products)
        .all()
        .find((p) => p.name === "Noah")?.photoFolder,
    ).toBe("Sofa/Noah");
  });

  it("syncs a corner from its price tag: code, printed dimensions and a first price", () => {
    importCatalog(owner(), seed);
    const petra = seed.products[1]!;
    const report = syncSofaCatalog(owner(), {
      sourceRef: "tag",
      archiveMissingSofas: true, // corners are never archived by the sofa list
      models: [
        {
          ...petra,
          kind: "corner",
          pieces: [
            { ...petra.pieces[0]!, code: "F11072", dimensionsText: "290x295", priceEur: 1534 },
          ],
        },
      ],
    });
    expect(report.archived).toEqual(["Noah"]); // the sofa missing from the list
    const card = listSofaCatalog(sales()).find((c) => c.name === "Petra")!;
    const piece = getSofaProduct(sales(), card.slug).pieces[0]!;
    expect([piece.code, piece.dimensionsText, piece.priceMinor]).toEqual([
      "F11072",
      "290x295",
      153400,
    ]);
  });

  it("owner changes a price by adding a row; history is kept and cannot be edited", async () => {
    importCatalog(owner(), seed);
    const slug = listSofaCatalog(owner()).find((c) => c.name === "Noah")!.slug;
    const piece = getSofaProduct(owner(), slug).pieces[0]!;

    expect(() => setSellablePrice(sales(), { sellableId: piece.id, amountMinor: 110000 })).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    expect(() => setSellablePrice(owner(), { sellableId: piece.id, amountMinor: 105000 })).toThrow(
      expect.objectContaining({ code: "conflict" }),
    );
    setSellablePrice(owner(), { sellableId: piece.id, amountMinor: 110000 });
    expect(getSofaProduct(sales(), slug).pieces[0]).toMatchObject({
      priceMinor: 110000,
      leatherMinor: 220000,
    });
    const history = getSofaPrices(owner(), slug).items.find((i) => i.id === piece.id)!.history;
    expect(history.map((h) => h.amountMinor)).toEqual([110000, 105000]);
    expect(() => getSofaPrices(sales(), slug)).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );

    // The database itself refuses to rewrite or remove prices already in effect, or to delete products.
    // (Wait a moment: SQLite's clock can be ~1 ms behind the app's, so a price added in this very
    // millisecond could still count as "future" and be deletable.)
    await new Promise((r) => setTimeout(r, 5));
    expect(() => env.db.update(priceListItems).set({ amountMinor: 1 }).run()).toThrow(
      /append-only/,
    );
    expect(() => env.db.delete(priceListItems).run()).toThrow(/never deleted/);
    expect(() => env.db.delete(products).run()).toThrow(/never deleted/);
  });
});
