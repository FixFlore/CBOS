import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Principal } from "@/server/context";
import {
  listAuditLog,
  listRolesWithPermissions,
  setRolePermissions,
} from "@/server/usecases/access";
import { login } from "@/server/usecases/auth";
import { listSofaCatalog } from "@/server/usecases/catalog";
import {
  createClient,
  createOffer,
  getOffer,
  listClients,
  listOffers,
  updateClient,
  updateOfferDetails,
} from "@/server/usecases/offers";
import { createUser, listUsers, setUserStatus, updateUserProfile } from "@/server/usecases/users";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";

// ADR-031: roles are data, scope is enforced in the use cases (not the UI).
const PRISHTINA = 1;
const VUSHTRRI = 2;

let env: TestEnv;
let config: ReturnType<typeof testConfig>;
let owner: Principal;
let people: Record<"salesP" | "salesP2" | "salesV" | "managerP" | "admin", Principal>;
const as = (p: Principal) => ctxFor(env.db, config, p);

async function person(name: string, role: string, showroomIds: number[]): Promise<Principal> {
  const email = `${name.toLowerCase().replace(/\s/g, "")}@example.test`;
  const u = await createUser(as(owner), {
    name,
    email,
    password: "long-password-123",
    role,
    showroomIds,
  });
  return { userId: u.id, role, name, email, sessionTokenHash: null };
}

beforeEach(async () => {
  env = await createTestDb();
  config = testConfig(env.dataDir);
  owner = (await seedUsers(env.db, config)).ownerP;
  people = {
    salesP: await person("Ardit", "sales", [PRISHTINA]),
    salesP2: await person("Drita", "sales", [PRISHTINA]),
    salesV: await person("Blerim", "sales", [VUSHTRRI]),
    managerP: await person("Mira", "showroom_manager", [PRISHTINA]),
    admin: await person("Tech", "system_admin", []),
  };
});
afterEach(() => env.cleanup());

const clientIn = (p: Principal, name: string) => createClient(as(p), { type: "individual", name });
const draftBy = (p: Principal) =>
  createOffer(as(p), { clientId: clientIn(p, `Klient i ${p.name}`).id, kind: "domestic" }).offerId;

describe("showroom scope (ADR-031)", () => {
  it("sales see their whole showroom, edit only their own, never another showroom", () => {
    const ardits = draftBy(people.salesP);
    const blerims = draftBy(people.salesV);

    // Drita (same showroom) sees Ardit's offer and client but cannot change them.
    const drita = as(people.salesP2);
    expect(listOffers(drita).map((o) => o.id)).toEqual([ardits]);
    expect(getOffer(drita, ardits).canEdit).toBe(false);
    expect(() =>
      updateOfferDetails(drita, {
        offerId: ardits,
        version: getOffer(drita, ardits).revision.version,
      }),
    ).toThrow(expect.objectContaining({ code: "forbidden" }));
    const c = listClients(drita)[0]!;
    expect(c.canEdit).toBe(false);
    expect(() => updateClient(drita, { ...c, name: "x" })).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );

    // Vushtrri is invisible to Prishtina staff (and vice versa): "not found", not "forbidden".
    expect(() => getOffer(drita, blerims)).toThrow(expect.objectContaining({ code: "not_found" }));
    expect(listClients(as(people.salesV)).map((x) => x.name)).toEqual(["Klient i Blerim"]);
    // A Prishtina salesperson cannot put a client in Vushtrri.
    expect(() =>
      createClient(drita, { type: "individual", name: "X", showroomId: VUSHTRRI }),
    ).toThrow(expect.objectContaining({ code: "forbidden" }));

    // The owner sees everything.
    expect(
      listOffers(as(owner))
        .map((o) => o.id)
        .sort(),
    ).toEqual([ardits, blerims].sort());
  });

  it("the showroom manager edits their showroom's offers and manages only its sales staff", async () => {
    const ardits = draftBy(people.salesP);
    const blerims = draftBy(people.salesV);
    const mira = as(people.managerP);
    expect(getOffer(mira, ardits).canEdit).toBe(true);
    expect(() => getOffer(mira, blerims)).toThrow(expect.objectContaining({ code: "not_found" }));

    // Users: sees Prishtina staff only; may create sales there, never elsewhere or an owner.
    expect(
      listUsers(mira)
        .map((u) => u.name)
        .sort(),
    ).toEqual(["Ardit", "Drita", "Mira", "Sales One"]);
    await createUser(mira, {
      name: "New",
      email: "new@example.test",
      password: "long-password-123",
      role: "sales",
      showroomIds: [PRISHTINA],
    });
    const forbidden = expect.objectContaining({ code: "forbidden" });
    await expect(
      createUser(mira, {
        name: "V",
        email: "v@example.test",
        password: "long-password-123",
        role: "sales",
        showroomIds: [VUSHTRRI],
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      createUser(mira, {
        name: "O",
        email: "o@example.test",
        password: "long-password-123",
        role: "owner",
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    // Cannot touch the owner or move someone into Vushtrri.
    const me = listUsers(as(owner)).find((u) => u.id === owner.userId)!;
    expect(() =>
      updateUserProfile(mira, {
        userId: me.id,
        version: me.version,
        name: "x",
        role: "sales",
        showroomIds: [PRISHTINA],
      }),
    ).toThrow(expect.objectContaining({ code: "not_found" }));
    const ardit = listUsers(mira).find((u) => u.name === "Ardit")!;
    expect(() =>
      updateUserProfile(mira, { ...ardit, userId: ardit.id, showroomIds: [VUSHTRRI] }),
    ).toThrow(forbidden);
    // …but can disable a salesperson who left.
    setUserStatus(mira, { userId: ardit.id, version: ardit.version, status: "disabled" });
    await expect(
      login(
        { db: env.db, config },
        { email: "ardit@example.test", password: "long-password-123" },
        { ip: "1.1.1.1" },
      ),
    ).rejects.toMatchObject({ code: "invalid_credentials" });
  });

  it("the system admin has no business access", () => {
    const admin = as(people.admin);
    const forbidden = expect.objectContaining({ code: "forbidden" });
    expect(() => listClients(admin)).toThrow(forbidden);
    expect(() => listOffers(admin)).toThrow(forbidden);
    expect(() => listSofaCatalog(admin)).toThrow(forbidden);
    expect(() => listUsers(admin)).toThrow(forbidden);
  });
});

describe("roles are data, editable by the owner (ADR-031)", () => {
  it("permission changes apply on the next request, are audited, and the owner role is locked", () => {
    draftBy(people.salesP);
    const sales = listRolesWithPermissions(as(owner)).roles.find((r) => r.key === "sales")!;
    const without = Object.entries(sales.grants)
      .filter(([p]) => p !== "offers.view")
      .map(([permission, scope]) => ({ permission, scope }));
    setRolePermissions(as(owner), { roleKey: "sales", grants: without });
    expect(() => listOffers(as(people.salesP))).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    expect(listAuditLog(as(owner), { action: "role." })[0]).toMatchObject({
      action: "role.permissions_changed",
      entityId: "sales",
    });

    expect(() => setRolePermissions(as(owner), { roleKey: "owner", grants: [] })).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    expect(() => setRolePermissions(as(people.managerP), { roleKey: "sales", grants: [] })).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
  });
});
