import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { backupDatabase, backupManagedOriginals, restoreDatabase } from "@/server/backup/backup";
import { openDatabase, nowIso } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { createTestDb, testKey, type TestEnv } from "../helpers/db";

let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
});

describe("backup and restore", () => {
  it("round-trips an encrypted database backup", async () => {
    env = await createTestDb();
    const t = nowIso();
    env.db
      .insert(users)
      .values({
        name: "Owner",
        email: "owner@example.test",
        passwordHash: "x",
        role: "owner",
        createdAt: t,
        updatedAt: t,
      })
      .run();
    const outDir = path.join(env.dataDir, "backups");
    const { file, manifest } = await backupDatabase(env.db.$client, {
      outDir,
      key: testKey(),
      label: "test",
    });

    // Encrypted: the plaintext SQLite header must not appear in the file.
    expect(fs.readFileSync(file).includes(Buffer.from("SQLite format 3"))).toBe(false);
    expect(manifest.plaintextSha256).toMatch(/^[a-f0-9]{64}$/);

    const target = path.join(env.dir, "restored", "bertoos.db");
    const r = await restoreDatabase({ encryptedFile: file, key: testKey(), targetPath: target });
    expect(r.verifiedAgainstManifest).toBe(true);
    const restored = openDatabase(target, { readonly: true });
    expect(restored.select().from(users).all()).toHaveLength(1);
    restored.$client.close();
  });

  it("never overwrites an existing file on restore", async () => {
    env = await createTestDb();
    const { file } = await backupDatabase(env.db.$client, {
      outDir: path.join(env.dataDir, "backups"),
      key: testKey(),
    });
    fs.writeFileSync(path.join(env.dir, "live.db"), "live");
    await expect(
      restoreDatabase({
        encryptedFile: file,
        key: testKey(),
        targetPath: path.join(env.dir, "live.db"),
      }),
    ).rejects.toThrow(/Refusing to overwrite/);
    expect(fs.readFileSync(path.join(env.dir, "live.db"), "utf8")).toBe("live");
  });

  it("rejects a wrong key", async () => {
    env = await createTestDb();
    const { file } = await backupDatabase(env.db.$client, {
      outDir: path.join(env.dataDir, "backups"),
      key: testKey(),
    });
    await expect(
      restoreDatabase({
        encryptedFile: file,
        key: Buffer.alloc(32, 1),
        targetPath: path.join(env.dir, "x.db"),
      }),
    ).rejects.toThrow();
  });

  it("backs up managed originals incrementally and verifies their hash", async () => {
    env = await createTestDb();
    const f = path.join(env.dir, "orig.bin");
    fs.writeFileSync(f, "original-bytes");
    const sha = crypto.createHash("sha256").update("original-bytes").digest("hex");
    const outDir = path.join(env.dataDir, "backups");
    const first = await backupManagedOriginals({
      originals: [{ sha256: sha, absolutePath: f }],
      outDir,
      key: testKey(),
    });
    const second = await backupManagedOriginals({
      originals: [{ sha256: sha, absolutePath: f }],
      outDir,
      key: testKey(),
    });
    expect(first).toEqual({ copied: 1, skipped: 0 });
    expect(second).toEqual({ copied: 0, skipped: 1 });
    await expect(
      backupManagedOriginals({
        originals: [{ sha256: "0".repeat(64), absolutePath: f }],
        outDir,
        key: testKey(),
      }),
    ).rejects.toThrow(/changed on disk/);
  });
});
