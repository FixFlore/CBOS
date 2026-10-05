import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { optionPrices, optionValues } from "@/server/db/schema";
import {
  getDoorProduct,
  importDoors,
  listDoorCatalog,
  type DoorsSeed,
} from "@/server/usecases/doors";
import {
  addCatalogLine,
  createClient,
  createOffer,
  createOfferFromCart,
  getOffer,
} from "@/server/usecases/offers";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";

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
    expect(riga.options.map((o) => [o.code, o.priceMinor, o.standard])).toEqual([
      ["001", null, true],
      ["002", 3500, false],
      ["H11", null, true],
      ["H12", 2000, false],
    ]);
    // Option prices are history: never rewritten.
    expect(() => env.db.update(optionPrices).set({ amountMinor: 1 }).run()).toThrow(/append-only/);
    expect(() => env.db.delete(optionValues).run()).toThrow(/never deleted/);
  });

  it("prices a door line: standard included, size steps, other options at full price", () => {
    importDoors(owner(), seed);
    const riga = getDoorProduct(sales(), slugOf("RIGA"));
    const [h002, h12] = [riga.options[1]!, riga.options[3]!];
    const id = draft();
    addCatalogLine(sales(), { offerId: id, version: v(id), sellableId: riga.sellableId, qty: 1 });
    addCatalogLine(sales(), {
      offerId: id,
      version: v(id),
      sellableId: riga.sellableId,
      qty: 2,
      door: { widthCm: 100, heightCm: 210, handleId: h002.id, hingeId: h12.id },
    });
    const [std, custom] = getOffer(sales(), id).lines;
    expect(std).toMatchObject({
      name: "Derë RIGA",
      unitPriceMinor: 44000,
      dimensionsText: "90 × 200 cm",
    });
    // 440 + 10 (100×210: free up to 100×200) + 35 (handle 002) + 20 (H12) = 505 €
    expect(custom).toMatchObject({
      unitPriceMinor: 50500,
      netMinor: 101000,
      dimensionsText: "100 × 210 cm",
    });
    expect(custom!.options.map((o) => [o.group, o.code, o.priceMinor, o.standard])).toEqual([
      ["size", null, 1000, false],
      ["handle", "002", 3500, false],
      ["hinge", "H12", 2000, false],
    ]);
  });

  it("an option without a price cannot be chosen unless it is the standard; export = ÷ 1.18", () => {
    importDoors(owner(), seed);
    const morea = getDoorProduct(sales(), slugOf("MOREA"));
    const h001 = morea.options[0]!; // no price, and MOREA has no standard handle yet
    const id = draft();
    expect(() =>
      addCatalogLine(sales(), {
        offerId: id,
        version: v(id),
        sellableId: morea.sellableId,
        qty: 1,
        door: { widthCm: null, heightCm: null, handleId: h001.id, hingeId: null },
      }),
    ).toThrow(expect.objectContaining({ details: { reason: "option_no_price" } }));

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
          door: { widthCm: 90, heightCm: 260, handleId: null, hingeId: null },
          qty: 1,
        },
      ],
    });
    expect(getOffer(sales(), offerId).lines[0]).toMatchObject({ unitPriceMinor: 34000 }); // +10 €
  });
});
