import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { optionPrices, optionValues } from "@/server/db/schema";
import {
  getDoorProduct,
  importDoors,
  listDoorCatalog,
  syncDoorHandles,
  type DoorsSeed,
} from "@/server/usecases/doors";
import {
  addCatalogLine,
  addDoorWithHandle,
  createClient,
  createOffer,
  createOfferFromCart,
  getOffer,
} from "@/server/usecases/offers";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";
import { makePng } from "../helpers/images";
import { ingestFolder } from "@/server/usecases/media/ingest";

let env: TestEnv;
let config: ReturnType<typeof testConfig>;
let users: Awaited<ReturnType<typeof seedUsers>>;
const owner = () => ctxFor(env.db, config, users.ownerP);
const sales = () => ctxFor(env.db, config, users.salesP);

const opt = (group: "handle" | "hinge", code: string, priceEur: number | null) => ({
  group,
  code,
  labelSq: `${group} ${code}`,
  labelEn: `${group} ${code}`,
  photoFolder: null,
  priceEur,
});
const seed: DoorsSeed = {
  sourceRef: "test door sheet",
  options: [
    opt("handle", "001", null),
    opt("handle", "002", 35),
    opt("hinge", "H11", null),
    opt("hinge", "H12", 20),
  ],
  doors: [
    {
      name: "RIGA",
      code: "1010",
      priceEur: 440,
      widthCm: 90,
      heightCm: 200,
      photoFolder: null,
      details: [{ sq: "1 krah", en: "Single leaf" }],
      standardHandle: "001",
      standardHinge: "H11",
    },
    {
      name: "MOREA",
      code: "2211",
      priceEur: 330,
      widthCm: 90,
      heightCm: 250,
      photoFolder: null,
      details: [],
      standardHandle: null, // not given yet
      standardHinge: "H11",
    },
  ],
};

beforeEach(async () => {
  env = await createTestDb();
  config = testConfig(env.dataDir);
  users = await seedUsers(env.db, config);
});
afterEach(() => env.cleanup());

const slugOf = (name: string) => listDoorCatalog(sales()).find((d) => d.name === name)!.slug;
const draft = (kind: "domestic" | "export" = "domestic") => {
  const c = createClient(sales(), { type: "individual", name: "Klient" });
  return createOffer(sales(), { clientId: c.id, kind }).offerId;
};
const v = (id: number) => getOffer(sales(), id).revision.version;

describe("doors (ADR-030)", () => {
  it("imports doors with options and standards once; sales cannot import", () => {
    expect(importDoors(owner(), seed)).toMatchObject({ created: ["RIGA", "MOREA"], options: 4 });
    expect(importDoors(owner(), seed)).toMatchObject({
      created: [],
      skipped: ["RIGA", "MOREA"],
      options: 0,
    });
    expect(() => importDoors(sales(), seed)).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    expect(env.db.select().from(optionValues).all()).toHaveLength(4);

    const riga = getDoorProduct(sales(), slugOf("RIGA"));
    expect(riga).toMatchObject({ code: "1010", priceMinor: 44000, widthCm: 90, heightCm: 200 });
    expect(riga.handles).toEqual([]); // handles are products of their own (syncDoorHandles)
    expect(riga.spec).toEqual({ leaf: 1, glass: 0 }); // no kind recorded in the test sheet
    // Option prices are history: never rewritten.
    expect(() => env.db.update(optionPrices).set({ amountMinor: 1 }).run()).toThrow(/append-only/);
    expect(() => env.db.delete(optionValues).run()).toThrow(/never deleted/);
  });

  it("finds a door's 3D layers in <photo folder>/3D, by file name", async () => {
    const lib = path.join(env.dir, "Showroom");
    const layer = (f: string, s: number) => makePng(path.join(lib, "Dyer", "RIGA", "3D", f), s);
    await layer("leaf_orig.png", 1);
    await layer("leaf_sage.png", 2);
    await layer("frame_orig.png", 3);
    await layer("frame_shadow.png", 4);
    await layer("handle.png", 5);
    await layer("handle_5.png", 6);
    await ingestFolder(owner(), { rootPath: lib });
    importDoors(owner(), { ...seed, doors: [{ ...seed.doors[0]!, photoFolder: "Dyer/RIGA" }] });
    const riga = getDoorProduct(sales(), slugOf("RIGA"));
    expect(Object.keys(riga.layers!.leaf).sort()).toEqual(["orig", "sage"]);
    expect(Object.keys(riga.layers!.frame)).toEqual(["orig"]); // the shadow is not a colour
    expect(riga.layers).toMatchObject({ hinges: null, hingeSide: "right" });
    expect(riga.layers!.shadow).not.toBeNull();
    expect(riga.layers!.handle).not.toBeNull();
    expect(Object.keys(riga.layers!.handles)).toEqual(["5"]); // catalogue handle 5 on this door
    // The 3D renders are not catalogue photos.
    expect(riga.photoIds).toEqual([]);
  });

  it("prices a configured door line (ADR-030, 2026-10-07 rules) and snapshots every choice", () => {
    importDoors(owner(), seed);
    const riga = getDoorProduct(sales(), slugOf("RIGA"));
    const id = draft();
    addCatalogLine(sales(), { offerId: id, version: v(id), sellableId: riga.sellableId, qty: 1 });
    addCatalogLine(sales(), {
      offerId: id,
      version: v(id),
      sellableId: riga.sellableId,
      qty: 2,
      door: {
        widthCm: 110,
        heightCm: 210,
        handleId: 12345, // an older cart may still send one: ignored, the handle is its own line
        color: "navy",
        side: "right",
        hinge: "visible",
        core: "tubular",
      },
    });
    const [std, custom] = getOffer(sales(), id).lines;
    expect(std).toMatchObject({
      name: "Derë RIGA",
      unitPriceMinor: 44000,
      dimensionsText: "90 × 200 cm",
    });
    // 440 + 40 (wider than 100) + 40 (taller than 200) + 30 (tubular) − 60 (3 visible hinges)
    // = 490 € (the handle is sold separately)
    expect(custom).toMatchObject({
      unitPriceMinor: 49000,
      netMinor: 98000,
      dimensionsText: "110 × 210 cm",
    });
    expect(custom!.options.map((o) => [o.group, o.label, o.priceMinor])).toEqual([
      ["size", "110 × 210 cm", 8000],
      ["color", "Blu Notte (≈ RAL 5026)", 0],
      ["side", "Hapje djathtas", 0],
      ["core", "Pllakë e shpuar (tubolare)", 3000],
      ["hinge", "Mentesha të dukshme", -6000],
      ["lock", "Bravë me çelës", 0],
    ]);
    // Out of production range: refused.
    expect(() =>
      addCatalogLine(sales(), {
        offerId: id,
        version: v(id),
        sellableId: riga.sellableId,
        qty: 1,
        door: { widthCm: 130, heightCm: 200, handleId: null },
      }),
    ).toThrow(expect.objectContaining({ details: { reason: "door_size" } }));
  });

  it("export = ÷ 1.18; the cart carries door choices", () => {
    importDoors(owner(), seed);
    const morea = getDoorProduct(sales(), slugOf("MOREA"));

    const ex = draft("export");
    addCatalogLine(sales(), { offerId: ex, version: v(ex), sellableId: morea.sellableId, qty: 1 });
    expect(getOffer(sales(), ex).lines[0]!.unitPriceMinor).toBe(27966); // 330 / 1.18

    // The cart carries door choices too.
    const { offerId } = createOfferFromCart(sales(), {
      kind: "domestic",
      clientId: null,
      client: { type: "individual", name: "Nga shporta" },
      items: [
        {
          sellableId: morea.sellableId,
          material: null,
          door: { widthCm: 90, heightCm: 260, handleId: null },
          qty: 1,
        },
      ],
    });
    // MOREA's standard is 90 × 250: free up to 250, one step above it (+40 €).
    expect(getOffer(sales(), offerId).lines[0]).toMatchObject({ unitPriceMinor: 37000 });
  });

  it("handles are sold separately: owner's list, own prices, own offer line", () => {
    importDoors(owner(), seed);
    const h = (code: string, priceEur: number) => ({
      code,
      labelSq: `E zezë ${code}`,
      labelEn: `Black ${code}`,
      priceEur,
      photoFolder: null,
    });
    const list = { sourceRef: "test handles", handles: [h("3", 20), h("17", 40)] };
    expect(() => syncDoorHandles(sales(), list)).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    expect(syncDoorHandles(owner(), list)).toEqual({
      created: ["Doreza 3", "Doreza 17"],
      prices: 2,
      archived: [],
    });
    // Same list again: nothing new. A new price is a new dated row; a missing handle is archived.
    expect(syncDoorHandles(owner(), list)).toEqual({ created: [], prices: 0, archived: [] });
    expect(
      syncDoorHandles(owner(), { sourceRef: "test handles 2", handles: [h("3", 25)] }),
    ).toEqual({ created: [], prices: 1, archived: ["Doreza 17"] });

    const riga = getDoorProduct(sales(), slugOf("RIGA"));
    expect(riga.handles.map((x) => [x.code, x.priceMinor])).toEqual([["3", 2500]]);
    expect(listDoorCatalog(sales()).map((d) => d.name)).toEqual(["MOREA", "RIGA"]); // not a door

    // The configurator adds the door and its handle: two lines, the same quantity.
    const id = draft();
    const line = { offerId: id, version: v(id), sellableId: riga.sellableId, qty: 2 };
    addDoorWithHandle(sales(), line, riga.handles[0]!.id);
    expect(getOffer(sales(), id).lines.map((l) => [l.name, l.unitPriceMinor, l.netMinor])).toEqual(
      [
        ["Derë RIGA", 44000, 88000],
        ["Doreza 3 — E zezë 3", 2500, 5000],
      ],
    );
    // Both or neither: an unknown handle leaves the offer as it was.
    expect(() => addDoorWithHandle(sales(), { ...line, version: v(id) }, 999999)).toThrow();
    expect(getOffer(sales(), id).lines).toHaveLength(2);
  });
});
