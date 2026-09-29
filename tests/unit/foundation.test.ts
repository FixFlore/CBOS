import { describe, expect, it } from "vitest";
import { can, PERMISSIONS } from "@/server/auth/permissions";
import { csrfTokenFor, safeEqual } from "@/server/auth/tokens";
import { loadConfig } from "@/server/config";
import { toPublicError, ValidationError } from "@/server/errors";
import { redact } from "@/server/logger";

describe("permission matrix", () => {
  it("is deny-by-default", () => {
    expect(can(null, "media.read")).toBe(false);
    expect(can(undefined, "user.manage")).toBe(false);
  });
  it("matches docs/permissions.md for implemented features", () => {
    expect(can("sales", "media.read")).toBe(true);
    expect(can("sales", "catalog.read")).toBe(true);
    expect(can("owner", "catalog.read")).toBe(true);
    for (const p of [
      "media.ingest",
      "media.review",
      "media.link",
      "media.original.download",
      "media.location.read",
      "media.archive",
      "user.manage",
      "audit.read",
    ] as const) {
      expect(can("owner", p)).toBe(true);
      expect(can("sales", p)).toBe(false);
    }
    expect(Object.keys(PERMISSIONS).sort()).toMatchSnapshot();
  });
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
