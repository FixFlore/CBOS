import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { users, sessions } from "@/server/db/schema";
import { login, logout, resolveSession } from "@/server/usecases/auth";
import {
  createFirstOwner,
  recoverOwnerPasswordLocal,
  resetUserPassword,
  setUserStatus,
  updateUserProfile,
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

describe("authentication foundation", () => {
  it("stores only argon2id hashes, never plaintext passwords", async () => {
    await seedUsers(env.db, config);
    const rows = env.db.select().from(users).all();
    for (const u of rows) {
      expect(u.passwordHash).toMatch(/^\$argon2id\$/);
      expect(u.passwordHash).not.toContain(OWNER_PASSWORD);
    }
  });

  it("logs in with correct credentials (case-insensitive email) and resolves the session", async () => {
    await seedUsers(env.db, config);
    const r = await login(
      deps(),
      { email: "OWNER@example.test", password: OWNER_PASSWORD },
      { ip: "1.2.3.4" },
    );
    expect(r.token).toHaveLength(43);
    // Only the hash of the token is stored.
    const stored = env.db.select().from(sessions).all();
    expect(stored).toHaveLength(1);
    expect(stored[0]!.tokenHash).not.toBe(r.token);
    const p = resolveSession(deps(), r.token);
    expect(p).toMatchObject({ role: "owner", email: "owner@example.test" });
  });

  it("uses one generic error for unknown email, wrong password and inactive user", async () => {
    const { sales, ownerP } = await seedUsers(env.db, config);
    const bad = [
      { email: "nobody@example.test", password: "whatever-password" },
      { email: "owner@example.test", password: "wrong-password-xx" },
    ];
    for (const b of bad)
      await expect(login(deps(), b, { ip: "9.9.9.9" })).rejects.toMatchObject({
        code: "invalid_credentials",
      });
    setUserStatus(ctxFor(env.db, config, ownerP), {
      userId: sales.id,
      version: sales.version,
      status: "disabled",
    });
    await expect(
      login(deps(), { email: "sales@example.test", password: SALES_PASSWORD }, { ip: "8.8.8.8" }),
    ).rejects.toMatchObject({
      code: "invalid_credentials",
    });
  });

  it("rate-limits repeated failures for an account", async () => {
    await seedUsers(env.db, config);
    for (let i = 0; i < 3; i++) {
      await expect(
        login(
          deps(),
          { email: "owner@example.test", password: "wrong-password-xx" },
          { ip: `10.0.0.${i}` },
        ),
      ).rejects.toMatchObject({
        code: "invalid_credentials",
      });
    }
    await expect(
      login(deps(), { email: "owner@example.test", password: OWNER_PASSWORD }, { ip: "10.0.0.9" }),
    ).rejects.toMatchObject({
      code: "rate_limited",
    });
  });

  it("expires sessions after idle and absolute timeouts", async () => {
    await seedUsers(env.db, config);
    const r = await login(
      deps(),
      { email: "owner@example.test", password: OWNER_PASSWORD },
      { ip: "1.1.1.1" },
    );
    const idleLater = new Date(Date.now() + (config.session.idleMinutes + 1) * 60_000);
    expect(resolveSession(deps(), r.token, idleLater)).toBeNull();
    // Expired sessions are deleted.
    expect(env.db.select().from(sessions).all()).toHaveLength(0);

    const r2 = await login(
      deps(),
      { email: "owner@example.test", password: OWNER_PASSWORD },
      { ip: "1.1.1.1" },
    );
    env.db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000).toISOString() })
      .run();
    expect(resolveSession(deps(), r2.token)).toBeNull();
  });

  it("rejects garbage tokens", async () => {
    expect(resolveSession(deps(), "not-a-real-token")).toBeNull();
    expect(resolveSession(deps(), "")).toBeNull();
    expect(resolveSession(deps(), "x".repeat(500))).toBeNull();
  });

  it("logout deletes the session", async () => {
    await seedUsers(env.db, config);
    const r = await login(
      deps(),
      { email: "owner@example.test", password: OWNER_PASSWORD },
      { ip: "1.1.1.1" },
    );
    logout(deps(), r.token);
    expect(resolveSession(deps(), r.token)).toBeNull();
  });

  it("revokes all sessions on role change, deactivation and password reset", async () => {
    const { ownerP, sales } = await seedUsers(env.db, config);
    const ownerCtx = ctxFor(env.db, config, ownerP);
    const loginSales = () =>
      login(deps(), { email: "sales@example.test", password: SALES_PASSWORD }, { ip: "2.2.2.2" });

    let s = await loginSales();
    let u = updateUserProfile(ownerCtx, {
      userId: sales.id,
      version: sales.version,
      name: "Sales One",
      role: "showroom_manager",
      showroomIds: [1],
    });
    expect(resolveSession(deps(), s.token)).toBeNull();

    s = await loginSales();
    u = await resetUserPassword(ownerCtx, {
      userId: sales.id,
      version: u.version,
      password: "new-sales-password-1",
    });
    expect(resolveSession(deps(), s.token)).toBeNull();

    s = await login(
      deps(),
      { email: "sales@example.test", password: "new-sales-password-1" },
      { ip: "2.2.2.2" },
    );
    setUserStatus(ownerCtx, { userId: sales.id, version: u.version, status: "disabled" });
    expect(resolveSession(deps(), s.token)).toBeNull();
  });

  it("detects concurrent edits with optimistic locking", async () => {
    const { ownerP, sales } = await seedUsers(env.db, config);
    const ownerCtx = ctxFor(env.db, config, ownerP);
    const edit = { userId: sales.id, version: sales.version, name: "S", showroomIds: [1] };
    updateUserProfile(ownerCtx, { ...edit, role: "sales" });
    expect(() => updateUserProfile(ownerCtx, { ...edit, role: "showroom_manager" })).toThrow(
      /Changed by someone else/,
    );
  });

  it("never leaves the system without an active owner", async () => {
    const { ownerP, owner } = await seedUsers(env.db, config);
    // Nobody changes their own role (so the owner cannot demote themselves); the last-owner rule
    // in the use cases is a second line of defence.
    expect(() =>
      updateUserProfile(ctxFor(env.db, config, ownerP), {
        userId: owner.id,
        version: owner.version,
        name: owner.name,
        role: "sales",
        showroomIds: [1],
      }),
    ).toThrow(expect.objectContaining({ details: { reason: "self_role" } }));
    // Self-deactivation is refused separately (see users.test.ts).
    expect(() =>
      setUserStatus(ctxFor(env.db, config, ownerP), {
        userId: owner.id,
        version: owner.version,
        status: "disabled",
      }),
    ).toThrow(expect.objectContaining({ details: { reason: "self_deactivate" } }));
  });

  it("allows the first-owner bootstrap only once and enforces the password policy", async () => {
    await expect(
      createFirstOwner(deps(), { name: "A", email: "a@example.test", password: "short" }),
    ).rejects.toMatchObject({
      code: "validation",
    });
    await seedUsers(env.db, config);
    await expect(
      createFirstOwner(deps(), {
        name: "B",
        email: "b@example.test",
        password: "long-enough-password",
      }),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("owner recovery via local CLI resets the password and revokes sessions", async () => {
    await seedUsers(env.db, config);
    const r = await login(
      deps(),
      { email: "owner@example.test", password: OWNER_PASSWORD },
      { ip: "1.1.1.1" },
    );
    await recoverOwnerPasswordLocal(deps(), {
      email: "owner@example.test",
      password: "recovered-password-1",
    });
    expect(resolveSession(deps(), r.token)).toBeNull();
    await expect(
      recoverOwnerPasswordLocal(deps(), {
        email: "sales@example.test",
        password: "recovered-password-1",
      }),
    ).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("users cannot be hard-deleted", async () => {
    const { sales } = await seedUsers(env.db, config);
    expect(() => env.db.delete(users).where(eq(users.id, sales.id)).run()).toThrow(/never deleted/);
  });
});
