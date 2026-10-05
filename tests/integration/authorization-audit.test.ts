import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditLog } from "@/server/db/schema";
import { listAudit } from "@/server/usecases/audit";
import { createUser, updateUserProfile } from "@/server/usecases/users";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";

let env: TestEnv;
let config: ReturnType<typeof testConfig>;
beforeEach(async () => {
  env = await createTestDb();
  config = testConfig(env.dataDir);
});
afterEach(() => env.cleanup());

describe("authorization foundation", () => {
  it("rejects unauthenticated access to use cases", async () => {
    const anon = ctxFor(env.db, config, null);
    expect(() => listAudit(anon)).toThrow(expect.objectContaining({ code: "unauthenticated" }));
    await expect(
      createUser(anon, {
        name: "X",
        email: "x@example.test",
        password: "long-enough-password",
        role: "sales",
      }),
    ).rejects.toMatchObject({
      code: "unauthenticated",
    });
  });

  it("rejects sales users for owner-only use cases", async () => {
    const { salesP, owner } = await seedUsers(env.db, config);
    const sales = ctxFor(env.db, config, salesP);
    // Sales see only their own actions in the audit log (scope "own", ADR-031).
    expect(listAudit(sales).every((e) => e.userName === "Sales One")).toBe(true);
    expect(() =>
      updateUserProfile(sales, {
        userId: owner.id,
        version: owner.version,
        name: "x",
        role: "sales",
        showroomIds: [1],
      }),
    ).toThrow(expect.objectContaining({ code: "forbidden" }));
    await expect(
      createUser(sales, {
        name: "X",
        email: "x@example.test",
        password: "long-enough-password",
        role: "owner",
      }),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});

describe("audit infrastructure", () => {
  it("records commands with actor and masks personal data", async () => {
    const { ownerP } = await seedUsers(env.db, config);
    const entries = listAudit(ctxFor(env.db, config, ownerP));
    const created = entries.find((e) => e.action === "user.created");
    expect(created).toMatchObject({ userId: ownerP.userId, entity: "user" });
    expect(created!.changes).toMatchObject({
      role: "sales",
      email: "[changed]",
      name: "[changed]",
    });
    expect(JSON.stringify(entries)).not.toContain("sales@example.test");
  });

  it("is append-only: updates and deletes are rejected by the database", async () => {
    await seedUsers(env.db, config);
    expect(() => env.db.update(auditLog).set({ action: "tampered" }).run()).toThrow(/append-only/);
    expect(() => env.db.delete(auditLog).run()).toThrow(/append-only/);
  });
});
