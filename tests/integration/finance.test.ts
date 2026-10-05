import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Principal } from "@/server/context";
import { invoices, payments } from "@/server/db/schema";
import { localDate } from "@/server/domain/offers/content-hash";
import { importCatalog, type CatalogSeed } from "@/server/usecases/catalog";
import {
  financeReport,
  getOfferFinance,
  listReceivables,
  recordInvoice,
  recordPayment,
  reversePayment,
  voidInvoice,
} from "@/server/usecases/finance";
import { decideOffer, sendOffer } from "@/server/usecases/offer-flow";
import {
  addCatalogLine,
  createClient,
  createOffer,
  getOffer,
  listOfferCatalog,
} from "@/server/usecases/offers";
import { createUser } from "@/server/usecases/users";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";

let env: TestEnv;
let config: ReturnType<typeof testConfig>;
let owner: Principal;
let sales: Principal;
const as = (p: Principal) => ctxFor(env.db, config, p);
const today = localDate();

const seed: CatalogSeed = {
  sourceRef: "test",
  products: [
    {
      name: "Noah",
      kind: "sofa",
      photoFolder: null,
      details: [],
      notes: [],
      pieces: [
        {
          labelSq: "Divan 3-vendësh",
          labelEn: "3-seat sofa",
          code: "1",
          widthCm: 210,
          depthCm: 90,
          heightCm: 75,
          priceEur: 1000,
        },
      ],
      sets: [],
    },
  ],
};

async function user(email: string, role: string, showroomIds: number[]): Promise<Principal> {
  const u = await createUser(as(owner), {
    name: email,
    email,
    password: "long-password-123",
    role,
    showroomIds,
  });
  return { userId: u.id, role, name: email, email, sessionTokenHash: null };
}

beforeEach(async () => {
  env = await createTestDb();
  config = testConfig(env.dataDir);
  const u = await seedUsers(env.db, config);
  owner = u.ownerP;
  sales = u.salesP;
  importCatalog(as(owner), seed);
});
afterEach(() => env.cleanup());

/** A sent offer of 1000 € (Prishtina, by `sales`); accepted unless told otherwise. */
function offer(accept = true) {
  const c = createClient(as(sales), { type: "individual", name: "Klient" });
  const id = createOffer(as(sales), { clientId: c.id, kind: "domestic" }).offerId;
  addCatalogLine(as(sales), {
    offerId: id,
    version: getOffer(as(sales), id).revision.version,
    sellableId: listOfferCatalog(as(sales))[0]!.items[0]!.sellableId,
    material: "fabric",
    qty: 1,
  });
  sendOffer(as(sales), { offerId: id });
  if (accept) decideOffer(as(sales), { offerId: id, decision: "accepted" });
  return id;
}

const pay = (p: Principal, offerId: number, amountMinor: number, method = "cash") =>
  recordPayment(as(p), { offerId, amountMinor, method, paidOn: today });

describe("payments (ADR-032)", () => {
  it("advance, then the rest: status and balance follow the payments", () => {
    const id = offer();
    expect(getOfferFinance(as(sales), id)).toMatchObject({
      totalMinor: 100_000,
      advanceMinor: 70_000,
      balanceMinor: 100_000,
      status: "unpaid",
    });
    pay(sales, id, 30_000);
    expect(getOfferFinance(as(sales), id)!.status).toBe("partial");
    pay(sales, id, 40_000, "bank_transfer");
    expect(getOfferFinance(as(sales), id)!.status).toBe("advance");
    // Never more than the balance (typo guard); never in the future.
    expect(() => pay(sales, id, 30_001)).toThrow(
      expect.objectContaining({ details: { reason: "above_balance" } }),
    );
    expect(() =>
      recordPayment(as(sales), {
        offerId: id,
        amountMinor: 100,
        method: "card",
        paidOn: "2999-01-01",
      }),
    ).toThrow(expect.objectContaining({ details: { reason: "future_date" } }));
    pay(sales, id, 30_000, "card");
    expect(getOfferFinance(as(sales), id)).toMatchObject({ status: "paid", balanceMinor: 0 });
  });

  it("only accepted offers take payments — in the use case and in the database", () => {
    const id = offer(false);
    expect(getOfferFinance(as(sales), id)).toBeNull();
    expect(() => pay(sales, id, 100)).toThrow(expect.objectContaining({ code: "not_found" }));
    expect(() =>
      env.db
        .insert(payments)
        .values({
          offerId: id,
          amountMinor: 100,
          currency: "EUR",
          method: "cash",
          paidOn: today,
          recordedBy: owner.userId,
          createdAt: today,
        })
        .run(),
    ).toThrow(/accepted/);
  });

  it("a mistake is reversed, never edited; reversal needs the permission", async () => {
    const id = offer();
    const p = pay(sales, id, 50_000);
    expect(() => reversePayment(as(sales), { paymentId: p.id, note: "typo" })).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    expect(() => env.db.update(payments).set({ amountMinor: 1 }).run()).toThrow(/append-only/);
    expect(() => env.db.delete(payments).run()).toThrow(/append-only/);

    const fin = await user("fin@example.test", "finance", []);
    reversePayment(as(fin), { paymentId: p.id, note: "typo" });
    const f = getOfferFinance(as(fin), id)!;
    expect(f).toMatchObject({ paidMinor: 0, status: "unpaid" });
    expect(f.payments.map((x) => [x.amountMinor, x.reversed])).toEqual([
      [50_000, true],
      [-50_000, false],
    ]);
    expect(() => reversePayment(as(fin), { paymentId: p.id, note: "again" })).toThrow(
      expect.objectContaining({ code: "conflict" }),
    );
  });

  it("scope: other showrooms see nothing; finance sees all", async () => {
    const id = offer();
    const vushtrri = await user("v@example.test", "sales", [2]);
    expect(getOfferFinance(as(vushtrri), id)).toBeNull();
    expect(listReceivables(as(vushtrri))).toEqual([]);
    expect(() => pay(vushtrri, id, 100)).toThrow(expect.objectContaining({ code: "not_found" }));
    const fin = await user("fin@example.test", "finance", []);
    expect(listReceivables(as(fin)).map((r) => r.offerId)).toEqual([id]);
    // Sales may not see reports.
    expect(() => financeReport(as(sales), {})).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
  });
});

describe("invoice records and reports (ADR-032)", () => {
  it("invoice numbers are unique while valid; void frees the number; sales cannot record", async () => {
    const a = offer();
    const b = offer();
    const fin = await user("fin@example.test", "finance", []);
    expect(() =>
      recordInvoice(as(sales), { offerId: a, number: "F-1", issuedOn: today, amountMinor: 100 }),
    ).toThrow(expect.objectContaining({ code: "forbidden" }));
    const inv = recordInvoice(as(fin), {
      offerId: a,
      number: "F-1",
      issuedOn: today,
      amountMinor: 100_000,
    });
    expect(listReceivables(as(fin)).find((r) => r.offerId === a)!.uninvoicedMinor).toBe(0);
    expect(() =>
      recordInvoice(as(fin), { offerId: b, number: "F-1", issuedOn: today, amountMinor: 100 }),
    ).toThrow(expect.objectContaining({ details: { reason: "invoice_number_taken" } }));
    expect(() => env.db.update(invoices).set({ number: "X" }).run()).toThrow(/voiding/);
    voidInvoice(as(fin), { invoiceId: inv.id, reason: "wrong client" });
    recordInvoice(as(fin), { offerId: b, number: "F-1", issuedOn: today, amountMinor: 100 });
  });

  it("report: sales by month and showroom, payments by method, open balances", async () => {
    const a = offer();
    offer();
    pay(sales, a, 70_000, "bank_transfer");
    const fin = await user("fin@example.test", "finance", []);
    const r = financeReport(as(fin), {});
    const month = today.slice(0, 7);
    expect(r.sales).toEqual([{ month, showroom: "Prishtina", count: 2, totalMinor: 200_000 }]);
    expect(r.payments).toEqual([{ month, method: "bank_transfer", amountMinor: 70_000 }]);
    expect(r.openTotalMinor).toBe(130_000);
  });
});
