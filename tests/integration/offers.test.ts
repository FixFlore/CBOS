import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clients, offerEvents, offerLines, offerRevisions, offers } from "@/server/db/schema";
import { importCatalog, type CatalogSeed } from "@/server/usecases/catalog";
import {
  addCatalogLine,
  addCustomLine,
  createClient,
  createOffer,
  createOfferFromCart,
  discardDraft,
  getOffer,
  listOfferCatalog,
  listOffers,
  removeLine,
  updateLine,
  updateOfferDetails,
} from "@/server/usecases/offers";
import { createUser } from "@/server/usecases/users";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";

let env: TestEnv;
let config: ReturnType<typeof testConfig>;
let users: Awaited<ReturnType<typeof seedUsers>>;
const owner = () => ctxFor(env.db, config, users.ownerP);
const sales = () => ctxFor(env.db, config, users.salesP);

const piece = (labelSq: string, labelEn: string, code: string, priceEur: number) => ({
  labelSq,
  labelEn,
  code,
  widthCm: 250,
  depthCm: 103,
  heightCm: 71,
  priceEur,
});
const seed: CatalogSeed = {
  sourceRef: "test",
  products: [
    {
      name: "Calvaro",
      kind: "sofa",
      photoFolder: null,
      details: [],
      notes: [],
      pieces: [
        piece("Divan 3-vendësh", "3-seat sofa", "F21160", 809),
        piece("Kolltuk", "Armchair", "F21161", 504),
      ],
      sets: [
        {
          labelSq: "Seti 3+3+1",
          labelEn: "Set 3+3+1",
          components: [
            [0, 2],
            [1, 1],
          ],
          priceEur: 2122,
        },
      ],
    },
  ],
};

beforeEach(async () => {
  env = await createTestDb();
  config = testConfig(env.dataDir);
  users = await seedUsers(env.db, config);
  importCatalog(owner(), seed);
});
afterEach(() => env.cleanup());

const newOffer = (kind: "domestic" | "export" = "domestic") => {
  const client = createClient(sales(), {
    type: "individual",
    name: "Klient Test",
    phone: "044 000 000",
  });
  return createOffer(sales(), { clientId: client.id, kind }).offerId;
};
const v = (id: number) => getOffer(owner(), id).revision.version;
const item = (label: string) =>
  listOfferCatalog(sales())[0]!.items.find((i) => i.label.en === label)!;

describe("offers step 1 (ADR-029)", () => {
  it("sales builds a draft: set in leather, piece, custom line, discounts, groups, totals", () => {
    const id = newOffer();
    const set = item("Set 3+3+1");
    addCatalogLine(sales(), {
      offerId: id,
      version: v(id),
      sellableId: set.sellableId,
      material: "leather",
      materialText: "Konjak",
      groupLabel: "Dhoma e ndenjes",
      qty: 1,
      discountBp: 500,
    });
    addCustomLine(sales(), {
      offerId: id,
      version: v(id),
      name: "Tavolinë kafeje",
      unitPriceMinor: 15000,
      qty: 2,
    });
    updateOfferDetails(sales(), {
      offerId: id,
      version: v(id),
      designer: "Dizajner",
      deliveryText: "4-5 javë",
      extraDiscountMinor: 1000,
    });

    const o = getOffer(sales(), id);
    expect(o.salesperson).toBe("Sales One");
    expect(o.lines[0]).toMatchObject({
      kind: "bundle",
      name: "Calvaro — Seti 3+3+1",
      unitPriceMinor: 424400, // leather = 2 × 2122 €
      discountMinor: 21220,
      netMinor: 403180,
      materialText: "Konjak",
      components: [
        { code: "F21160", name: "Divan 3-vendësh", qty: 2 },
        { code: "F21161", name: "Kolltuk", qty: 1 },
      ],
    });
    expect(o.totals).toMatchObject({
      subtotalMinor: 433180,
      totalMinor: 432180,
      advanceMinor: 302526,
      groups: [{ label: "Dhoma e ndenjes", netMinor: 403180 }],
    });
    expect(o.approvalReasons).toEqual(["discount", "custom"]); // 5 % + 10 € > 5 %
    expect(o.revision).toMatchObject({ vatRateBp: 1800, advanceBp: 7000, validDays: 7 });

    // The line keeps its price snapshot when edited; removing works on drafts.
    updateLine(sales(), {
      offerId: id,
      version: v(id),
      lineId: o.lines[0]!.id,
      qty: 2,
      discountBp: 0,
    });
    expect(getOffer(sales(), id).lines[0]).toMatchObject({
      unitPriceMinor: 424400,
      netMinor: 848800,
    });
    removeLine(sales(), { offerId: id, version: v(id), lineId: o.lines[1]!.id });
    expect(getOffer(sales(), id).approvalReasons).toEqual([]);
    expect(listOffers(owner())[0]).toMatchObject({ clientName: "Klient Test", totalMinor: 847800 });
  });

  it("export lines use local ÷ 1.18 and always need approval", () => {
    const id = newOffer("export");
    addCatalogLine(sales(), {
      offerId: id,
      version: v(id),
      sellableId: item("3-seat sofa").sellableId,
      material: "fabric",
      qty: 1,
    });
    const o = getOffer(sales(), id);
    expect(o.lines[0]).toMatchObject({
      unitPriceMinor: 68559,
      dimensionsText: "250 × 103 × 71 cm",
    });
    expect(o.totals.vatMinor).toBe(0);
    expect(o.approvalReasons).toEqual(["export"]);
  });

  it("guards: own drafts only, stale versions, extra discount ≤ subtotal, discard is final", async () => {
    const id = newOffer();
    const other = await createUser(owner(), {
      name: "Sales Two",
      email: "sales2@example.test",
      password: "sales-password-456",
      role: "sales",
      showroomIds: [1],
    });
    const otherCtx = ctxFor(env.db, config, {
      userId: other.id,
      role: "sales",
      name: other.name,
      email: other.email,
      sessionTokenHash: null,
    });
    expect(getOffer(otherCtx, id).canEdit).toBe(false); // C5: sees it, cannot edit it
    expect(() => updateOfferDetails(otherCtx, { offerId: id, version: v(id) })).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    expect(() => updateOfferDetails(sales(), { offerId: id, version: 99 })).toThrow(
      expect.objectContaining({ code: "conflict" }),
    );
    expect(() =>
      updateOfferDetails(sales(), { offerId: id, version: v(id), extraDiscountMinor: 1 }),
    ).toThrow(expect.objectContaining({ code: "validation" }));

    discardDraft(sales(), { offerId: id, version: v(id) });
    expect(getOffer(owner(), id).canEdit).toBe(false);
    expect(() => updateOfferDetails(owner(), { offerId: id, version: v(id) })).toThrow(
      expect.objectContaining({ code: "conflict" }),
    );
    // The database refuses to change or delete what the rules protect.
    expect(() => env.db.update(offerRevisions).set({ notes: "x" }).run()).toThrow(/frozen/);
    expect(() => env.db.delete(offers).run()).toThrow(/never deleted/);
    expect(() => env.db.update(offers).set({ kind: "export" }).run()).toThrow(/immutable/);
    expect(() => env.db.delete(offerEvents).run()).toThrow(/append-only/);
    expect(() =>
      env.db
        .insert(offerLines)
        .values({
          revisionId: getOffer(owner(), id).revision.id,
          position: 1,
          kind: "custom",
          name: "x",
          unitCode: "piece",
          qtyMilli: 1000,
          unitPriceMinor: 1,
          grossMinor: 1,
          discountMinor: 0,
          netMinor: 1,
        })
        .run(),
    ).toThrow(/draft/);
  });

  it("the cart becomes one offer with a new client — all or nothing", () => {
    const set = item("Set 3+3+1");
    const arm = item("Armchair");
    const { offerId } = createOfferFromCart(sales(), {
      kind: "domestic",
      clientId: null,
      client: { type: "individual", name: "Nga shporta", phone: "049 000 000" },
      items: [
        { sellableId: set.sellableId, material: "fabric", materialText: "Monaco 14", qty: 1 },
        { sellableId: arm.sellableId, material: "leather", qty: 2 },
      ],
    });
    const o = getOffer(sales(), offerId);
    expect(o.client.name).toBe("Nga shporta");
    expect(o.lines.map((l) => [l.name, l.qty, l.unitPriceMinor, l.materialText])).toEqual([
      ["Calvaro — Seti 3+3+1", 1, 212200, "Monaco 14"],
      ["Calvaro — Kolltuk", 2, 100800, null],
    ]);

    // One bad item (unknown product): no client, no offer, no lines are left behind.
    const before = [clients, offers, offerLines].map((t) => env.db.select().from(t).all().length);
    expect(() =>
      createOfferFromCart(sales(), {
        kind: "domestic",
        clientId: null,
        client: { type: "individual", name: "Nuk duhet të mbetet" },
        items: [
          { sellableId: set.sellableId, material: "fabric", qty: 1 },
          { sellableId: 99999, material: "fabric", qty: 1 },
        ],
      }),
    ).toThrow(expect.objectContaining({ code: "not_found" }));
    expect([clients, offers, offerLines].map((t) => env.db.select().from(t).all().length)).toEqual(
      before,
    );

    // An empty cart for an existing client: a blank draft (for products not in the catalog).
    const blank = createOfferFromCart(sales(), {
      kind: "domestic",
      clientId: o.client.id,
      client: null,
      items: [],
    });
    expect(getOffer(sales(), blank.offerId)).toMatchObject({ lines: [], canEdit: true });
  });
});
