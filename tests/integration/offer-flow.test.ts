import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Principal } from "@/server/context";
import { offerLines, offerRevisions } from "@/server/db/schema";
import { localDate } from "@/server/domain/offers/content-hash";
import { importCatalog, type CatalogSeed } from "@/server/usecases/catalog";
import {
  decideApproval,
  decideOffer,
  reviseOffer,
  sendOffer,
  submitForApproval,
} from "@/server/usecases/offer-flow";
import {
  addCatalogLine,
  createClient,
  createOffer,
  discardDraft,
  getOffer,
  listOfferCatalog,
  updateLine,
  updateOfferDetails,
} from "@/server/usecases/offers";
import { getBrand, setCompanyImage, updateCompanySettings } from "@/server/usecases/company";
import { ForbiddenError } from "@/server/errors";
import { createUser } from "@/server/usecases/users";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";

let env: TestEnv;
let config: ReturnType<typeof testConfig>;
let owner: Principal;
let sales: Principal;
const as = (p: Principal) => ctxFor(env.db, config, p);
const year = localDate().slice(0, 4);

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

beforeEach(async () => {
  env = await createTestDb();
  config = testConfig(env.dataDir);
  const u = await seedUsers(env.db, config);
  owner = u.ownerP;
  sales = u.salesP;
  importCatalog(as(owner), seed);
});
afterEach(() => env.cleanup());

const v = (id: number) => getOffer(as(owner), id).revision.version;
/** A draft with one sofa at 1000 € and the given line discount (basis points). */
function draft(discountBp = 0, kind: "domestic" | "export" = "domestic") {
  const c = createClient(as(sales), { type: "individual", name: "Klient" });
  const id = createOffer(as(sales), { clientId: c.id, kind }).offerId;
  const sellableId = listOfferCatalog(as(sales))[0]!.items[0]!.sellableId;
  addCatalogLine(as(sales), {
    offerId: id,
    version: v(id),
    sellableId,
    material: "fabric",
    qty: 1,
    discountBp,
  });
  return id;
}

describe("offer lifecycle (ADR-013, ADR-023)", () => {
  it("without approval reasons: send gives OF-YYYY-NNNN, freezes the revision; numbers have no gaps", () => {
    const discarded = draft();
    discardDraft(as(sales), { offerId: discarded, version: v(discarded) });
    const a = draft();
    expect(getOffer(as(sales), a).can.send).toBe(true);
    expect(sendOffer(as(sales), { offerId: a })).toEqual({ number: `OF-${year}-0001` });
    expect(sendOffer(as(sales), { offerId: draft() })).toEqual({ number: `OF-${year}-0002` });

    const o = getOffer(as(sales), a);
    expect(o).toMatchObject({ number: `OF-${year}-0001`, canEdit: false });
    expect(o.revision).toMatchObject({ status: "sent", sentBy: sales.userId });
    expect(o.revision.validUntil! > localDate()).toBe(true);
    // Frozen: no edits through the use cases nor directly in the database.
    expect(() =>
      updateOfferDetails(as(sales), { offerId: a, version: o.revision.version }),
    ).toThrow(expect.objectContaining({ code: "conflict" }));
    expect(() => env.db.update(offerRevisions).set({ notes: "changed" }).run()).toThrow(/frozen/);
    expect(() => env.db.update(offerLines).set({ qtyMilli: 2000 }).run()).toThrow(/draft/);
  });

  it("above the discount limit: submit → owner approves the exact content → send", () => {
    const id = draft(1000); // 10 % > 5 %
    let o = getOffer(as(sales), id);
    expect(o.approval.state).toBe("required");
    expect(() => sendOffer(as(sales), { offerId: id })).toThrow(
      expect.objectContaining({ details: { reason: "approval_needed" } }),
    );
    submitForApproval(as(sales), { offerId: id });
    o = getOffer(as(sales), id);
    expect(o.approval.state).toBe("pending");
    // Only the owner approves; a stale hash is refused.
    expect(() =>
      decideApproval(as(sales), { offerId: id, decision: "approved", hash: o.approval.hash }),
    ).toThrow(expect.objectContaining({ code: "forbidden" }));
    expect(() =>
      decideApproval(as(owner), { offerId: id, decision: "approved", hash: "0".repeat(64) }),
    ).toThrow(expect.objectContaining({ code: "conflict" }));
    decideApproval(as(owner), { offerId: id, decision: "approved", hash: o.approval.hash });
    expect(getOffer(as(sales), id).approval.state).toBe("approved");

    // Any change voids the approval (approval_invalidated) — then a fresh approval is needed.
    const line = getOffer(as(sales), id).lines[0]!;
    updateLine(as(sales), {
      offerId: id,
      version: v(id),
      lineId: line.id,
      qty: 2,
      discountBp: 1000,
    });
    o = getOffer(as(sales), id);
    expect(o.approval.state).toBe("required");
    decideApproval(as(owner), { offerId: id, decision: "approved", hash: o.approval.hash });
    expect(sendOffer(as(sales), { offerId: id }).number).toMatch(/^OF-\d{4}-0001$/);
  });

  it("owner rejection is bound to the content; export offers always need approval", () => {
    const id = draft(1000);
    const h = getOffer(as(owner), id).approval.hash;
    decideApproval(as(owner), { offerId: id, decision: "rejected", hash: h, note: "max 7 %" });
    expect(getOffer(as(sales), id).approval).toMatchObject({ state: "rejected", note: "max 7 %" });
    expect(getOffer(as(sales), id).can.submit).toBe(false);

    const ex = draft(0, "export");
    expect(getOffer(as(sales), ex).approval.state).toBe("required");
  });

  it("client accepts; a revision supersedes the sent one with the same number", () => {
    const a = draft();
    sendOffer(as(sales), { offerId: a });
    decideOffer(as(sales), { offerId: a, decision: "accepted" });
    expect(getOffer(as(sales), a).revision.status).toBe("accepted");
    expect(() => reviseOffer(as(sales), { offerId: a })).toThrow(
      expect.objectContaining({ code: "conflict" }),
    );

    const b = draft();
    const { number } = sendOffer(as(sales), { offerId: b });
    expect(reviseOffer(as(sales), { offerId: b })).toEqual({ revisionNo: 2 });
    let o = getOffer(as(sales), b);
    expect(o.revision).toMatchObject({ revisionNo: 2, status: "draft" });
    expect(o.lines).toHaveLength(1);
    sendOffer(as(sales), { offerId: b });
    o = getOffer(as(sales), b);
    expect(o.number).toBe(number);
    expect(o.revisions.map((r) => [r.revisionNo, r.status])).toEqual([
      [1, "superseded"],
      [2, "sent"],
    ]);
  });

  it("other showrooms cannot send or decide; a colleague cannot send my offer", async () => {
    const id = draft();
    const mk = async (email: string, showroomIds: number[]) => {
      const u = await createUser(as(owner), {
        name: email,
        email,
        password: "long-password-123",
        role: "sales",
        showroomIds,
      });
      return {
        userId: u.id,
        role: "sales",
        name: email,
        email,
        sessionTokenHash: null,
      } as Principal;
    };
    const vushtrri = await mk("v@example.test", [2]);
    const colleague = await mk("c@example.test", [1]);
    expect(() => sendOffer(as(vushtrri), { offerId: id })).toThrow(
      expect.objectContaining({ code: "not_found" }),
    );
    expect(() => sendOffer(as(colleague), { offerId: id })).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
  });
});

describe("company settings (ADR-035)", () => {
  it("a fresh install is BOLD OS; only the owner edits; the brand follows the settings", () => {
    expect(getBrand(env)).toMatchObject({ productName: "BOLD OS", name: "BOLD OS", logo: "" });
    expect(() => updateCompanySettings(as(sales), { name: "X" })).toThrow(ForbiddenError);
    updateCompanySettings(as(owner), { productName: "BertoOS", name: "Demo Mobilieri" });
    expect(getBrand(env)).toMatchObject({ productName: "BertoOS", name: "Demo Mobilieri" });
    expect(() => updateCompanySettings(as(owner), { accent: "red;}" })).toThrow(/invalid/i);
  });

  it("logos: SVG/PNG accepted by content, anything else refused; removing falls back", () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>');
    setCompanyImage(as(owner), { field: "logo", bytes: svg });
    expect(getBrand(env).logo).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(getBrand(env).documentLogo).toBe(getBrand(env).logo);
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    expect(() => setCompanyImage(as(owner), { field: "logo", bytes: html })).toThrow(/invalid/i);
    expect(() => setCompanyImage(as(owner), { field: "name", bytes: svg })).toThrow(/invalid/i);
    setCompanyImage(as(owner), { field: "logo", bytes: null });
    expect(getBrand(env).logo).toBe("");
  });

  it("a sent offer keeps the company details it was sent with (ADR-013)", () => {
    updateCompanySettings(as(owner), {
      legalName: "Old Sh.p.k",
      banks: [{ bank: "A", iban: "XK1" }],
    });
    const sent = draft();
    sendOffer(as(sales), { offerId: sent });
    updateCompanySettings(as(owner), { legalName: "New Sh.p.k", banks: [] });
    expect(getOffer(as(owner), sent).company).toMatchObject({
      name: "Old Sh.p.k",
      signatureName: "Old Sh.p.k",
      banks: [{ bank: "A", iban: "XK1" }],
    });
    expect(getOffer(as(owner), draft()).company).toMatchObject({ name: "New Sh.p.k", banks: [] });
  });
});
