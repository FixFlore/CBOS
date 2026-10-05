import { describe, expect, it } from "vitest";
import en from "@/i18n/ui/en.json";
import sq from "@/i18n/ui/sq.json";
import { PERMISSION_KEYS } from "@/server/auth/permissions";
import { csrfTokenFor, safeEqual } from "@/server/auth/tokens";
import { loadConfig } from "@/server/config";
import { toPublicError, ValidationError } from "@/server/errors";
import { redact } from "@/server/logger";

describe("permission catalogue (ADR-031)", () => {
  it("is fixed in code; every permission has a label in both languages", () => {
    expect(PERMISSION_KEYS.slice().sort()).toMatchSnapshot();
    for (const dict of [sq, en])
      for (const k of PERMISSION_KEYS)
        expect((dict.perms as Record<string, string>)[k.replaceAll(".", "_")]).toBeTruthy();
  });
  // Role → permission behaviour (deny by default, scopes, owner = all) is tested against a real
  // database in tests/integration/access.test.ts.
});

describe("configuration", () => {
  it("refuses to start without APP_SECRET", () => {
    expect(() => loadConfig({ NODE_ENV: "test" })).toThrow(/APP_SECRET/);
  });
  it("rejects a malformed backup key", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "test",
        APP_SECRET: "x".repeat(40),
        BACKUP_ENCRYPTION_KEY: "dG9vLXNob3J0",
      }),
    ).toThrow(/32 bytes/);
  });
});

describe("logging redaction", () => {
  it("redacts secrets, tokens, contact data and cost values", () => {
    const out = redact({
      password: "p",
      sessionToken: "t",
      nested: { email: "a@b.c", costMinor: 5, ok: "fine" },
      gps: { latitude: 1 },
    }) as Record<string, unknown>;
    expect(JSON.stringify(out)).not.toMatch(/"p"|"t"|a@b\.c|:5/);
    expect(out.nested).toMatchObject({ ok: "fine" });
  });
});

describe("errors and CSRF helpers", () => {
  it("never exposes internal error details", () => {
    expect(toPublicError(new Error("db path /secret"))).toEqual({
      code: "internal",
      message: "Unexpected error",
    });
    expect(toPublicError(new ValidationError("bad", [{ path: ["x"] }]))).toMatchObject({
      code: "validation",
      details: [{ path: ["x"] }],
    });
  });
  it("derives stable per-session CSRF tokens", () => {
    const a = csrfTokenFor("hash-a", "s".repeat(40));
    expect(a).toBe(csrfTokenFor("hash-a", "s".repeat(40)));
    expect(a).not.toBe(csrfTokenFor("hash-b", "s".repeat(40)));
    expect(safeEqual(a, a)).toBe(true);
    expect(safeEqual(a, a + "x")).toBe(false);
  });
});
