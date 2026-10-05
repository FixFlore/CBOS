import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { login, resolveSession } from "@/server/usecases/auth";
import {
  changeOwnPassword,
  createUser,
  getOwnAccount,
  listUsers,
  setUserStatus,
} from "@/server/usecases/users";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, OWNER_PASSWORD, SALES_PASSWORD, seedUsers, testConfig } from "../helpers/context";

let env: TestEnv;
let config: ReturnType<typeof testConfig>;
beforeEach(async () => {
  env = await createTestDb();
  config = testConfig(env.dataDir, { LOGIN_MAX_FAILURES: "3" });
});
afterEach(() => env.cleanup());

const deps = () => ({ db: env.db, config });

describe("user management (owner)", () => {
  it("lists users without password hashes, active first", async () => {
    const { ownerP, sales } = await seedUsers(env.db, config);
    const owner = ctxFor(env.db, config, ownerP);
    setUserStatus(owner, { userId: sales.id, version: sales.version, status: "disabled" });
    await createUser(owner, {
      name: "Arta Sales",
      email: "arta@example.test",
      password: "arta-password-123",
      role: "sales",
      showroomIds: [1],
    });
    const list = listUsers(owner);
    expect(list.map((u) => u.email)).toEqual([
      "arta@example.test",
      "owner@example.test",
      "sales@example.test",
    ]);
    expect(list.at(-1)!.status).toBe("disabled");
    expect(JSON.stringify(list)).not.toMatch(/argon2|passwordHash/);
  });

  it("rejects listing for sales and anonymous users", async () => {
    const { salesP } = await seedUsers(env.db, config);
    expect(() => listUsers(ctxFor(env.db, config, salesP))).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    expect(() => listUsers(ctxFor(env.db, config, null))).toThrow(
      expect.objectContaining({ code: "unauthenticated" }),
    );
  });

  it("rejects duplicate emails (case-insensitive)", async () => {
    const { ownerP } = await seedUsers(env.db, config);
    await expect(
      createUser(ctxFor(env.db, config, ownerP), {
        name: "Dup",
        email: "SALES@example.test",
        password: "long-enough-password",
        role: "sales",
        showroomIds: [1],
      }),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("an owner cannot deactivate their own account", async () => {
    const { ownerP, owner } = await seedUsers(env.db, config);
    await createUser(ctxFor(env.db, config, ownerP), {
      name: "Second Owner",
      email: "owner2@example.test",
      password: "owner2-password-1",
      role: "owner",
    });
    expect(() =>
      setUserStatus(ctxFor(env.db, config, ownerP), {
        userId: owner.id,
        version: owner.version,
        status: "disabled",
      }),
    ).toThrow(expect.objectContaining({ details: { reason: "self_deactivate" } }));
  });
});

describe("own password change (any signed-in user)", () => {
  it("requires the current password, then revokes every session including the current one", async () => {
    await seedUsers(env.db, config);
    const s = await login(
      deps(),
      { email: "sales@example.test", password: SALES_PASSWORD },
      { ip: "1.1.1.1" },
    );
    const s2 = await login(
      deps(),
      { email: "sales@example.test", password: SALES_PASSWORD },
      { ip: "1.1.1.2" },
    );
    const ctx = ctxFor(env.db, config, s.principal);
    expect(getOwnAccount(ctx)).toMatchObject({ email: "sales@example.test", role: "sales" });

    await changeOwnPassword(ctx, {
      currentPassword: SALES_PASSWORD,
      newPassword: "brand-new-password-1",
    });
    expect(resolveSession(deps(), s.token)).toBeNull();
    expect(resolveSession(deps(), s2.token)).toBeNull();
    await expect(
      login(deps(), { email: "sales@example.test", password: SALES_PASSWORD }, { ip: "1.1.1.1" }),
    ).rejects.toMatchObject({ code: "invalid_credentials" });
    await login(
      deps(),
      { email: "sales@example.test", password: "brand-new-password-1" },
      { ip: "1.1.1.1" },
    );
  });

  it("rejects a wrong current password, a weak new one, and reusing the same one", async () => {
    const { ownerP } = await seedUsers(env.db, config);
    const ctx = ctxFor(env.db, config, ownerP);
    await expect(
      changeOwnPassword(ctx, {
        currentPassword: "wrong-password-xx",
        newPassword: "brand-new-password-1",
      }),
    ).rejects.toMatchObject({ code: "invalid_credentials" });
    await expect(
      changeOwnPassword(ctx, { currentPassword: OWNER_PASSWORD, newPassword: "short" }),
    ).rejects.toMatchObject({ details: { reason: "password_policy" } });
    await expect(
      changeOwnPassword(ctx, { currentPassword: OWNER_PASSWORD, newPassword: OWNER_PASSWORD }),
    ).rejects.toMatchObject({ details: { reason: "same_password" } });
  });

  it("wrong current passwords count toward the login lockout", async () => {
    const { ownerP } = await seedUsers(env.db, config);
    const ctx = ctxFor(env.db, config, ownerP);
    for (let i = 0; i < 3; i++) {
      await expect(
        changeOwnPassword(ctx, {
          currentPassword: "wrong-password-xx",
          newPassword: "brand-new-password-1",
        }),
      ).rejects.toMatchObject({ code: "invalid_credentials" });
    }
    await expect(
      changeOwnPassword(ctx, {
        currentPassword: OWNER_PASSWORD,
        newPassword: "brand-new-password-1",
      }),
    ).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("requires a signed-in user", async () => {
    await expect(
      changeOwnPassword(ctxFor(env.db, config, null), {
        currentPassword: "x",
        newPassword: "brand-new-password-1",
      }),
    ).rejects.toMatchObject({ code: "unauthenticated" });
  });
});
