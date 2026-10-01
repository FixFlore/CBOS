import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "@/server/db/client";
import { checkInvariants, EXPECTED_TRIGGERS } from "@/server/db/invariants";
import { runMigrations } from "@/server/db/migrate";
import { createTestDb, testKey, type TestEnv } from "../helpers/db";

let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
});

describe("database connection and migrations", () => {
  it("connects with the required pragmas", async () => {
    env = await createTestDb();
    const s = env.db.$client;
    expect(s.pragma("journal_mode", { simple: true })).toBe("wal");
    expect(s.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(s.pragma("busy_timeout", { simple: true })).toBe(5000);
    expect(s.prepare("SELECT 1 AS ok").get()).toEqual({ ok: 1 });
  });

  it("migrates from zero and every expected trigger exists", async () => {
    env = await createTestDb();
    const report = checkInvariants(env.db.$client);
    expect(report.missingTriggers).toEqual([]);
    expect(report.foreignKeyViolations).toBe(0);
    expect(report.integrity).toBe("ok");
    const names = (
      env.db.$client.prepare("SELECT name FROM sqlite_master WHERE type='trigger'").all() as {
        name: string;
      }[]
    ).map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining([...EXPECTED_TRIGGERS]));
  });

  it("has the catalog (sofas, doors, options) and offer tables but no inventory tables yet", async () => {
    env = await createTestDb();
    const tables = (
      env.db.$client.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as {
        name: string;
      }[]
    ).map((r) => r.name);
    expect(tables).toEqual(
      expect.arrayContaining([
        "products",
        "sellables",
        "bundle_components",
        "price_lists",
        "price_list_items",
        "clients",
        "offers",
        "offer_revisions",
        "offer_lines",
        "offer_events",
        "option_values",
        "option_prices",
        "product_option_defaults",
      ]),
    );
    // No warehouse stock in V1 (ADR-029); sofa options and suppliers not built yet.
    for (const notYet of ["stock_movements", "supplier_item_costs"]) {
      expect(tables).not.toContain(notYet);
    }
  });

  it("is idempotent: re-running migrations applies nothing and takes no backup", async () => {
    env = await createTestDb();
    env.db.$client.close();
    const r = await runMigrations({
      databasePath: env.dbPath,
      backupDir: path.join(env.dataDir, "backups"),
      backupKey: testKey(),
    });
    expect(r).toEqual({ applied: 0, backupFile: null });
  });

  it("detects a missing trigger (e.g. dropped by a table rebuild)", async () => {
    env = await createTestDb();
    env.db.$client.exec("DROP TRIGGER audit_log_no_update");
    expect(checkInvariants(env.db.$client).missingTriggers).toEqual(["audit_log_no_update"]);
  });

  it("refuses to migrate an existing database without a backup key", async () => {
    env = await createTestDb();
    env.db.$client.close();
    // Simulate an existing database with a pending migration.
    const db = openDatabase(env.dbPath);
    // (Drizzle's bookkeeping table keeps id NULL; the newest row is identified by created_at.)
    db.$client.exec(
      "DELETE FROM __drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM __drizzle_migrations)",
    );
    db.$client.close();
    await expect(
      runMigrations({
        databasePath: env.dbPath,
        backupDir: path.join(env.dataDir, "backups"),
        backupKey: null,
      }),
    ).rejects.toThrow(/Refusing to migrate/);
  });

  it("takes an encrypted pre-migration backup of an existing database", async () => {
    env = await createTestDb();
    env.db.$client.close();
    const tmpMigrations = path.join(env.dir, "migrations");
    fs.cpSync(path.resolve("drizzle"), tmpMigrations, { recursive: true });
    // Add a harmless extra migration to the copied folder so one is pending.
    const journalPath = path.join(tmpMigrations, "meta", "_journal.json");
    const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
    const last = journal.entries.at(-1);
    journal.entries.push({
      ...last,
      idx: last.idx + 1,
      when: last.when + 1,
      tag: "9999_test_extra",
    });
    fs.writeFileSync(journalPath, JSON.stringify(journal));
    fs.writeFileSync(
      path.join(tmpMigrations, "9999_test_extra.sql"),
      "CREATE TABLE `test_extra` (`id` integer);",
    );
    const r = await runMigrations({
      databasePath: env.dbPath,
      backupDir: path.join(env.dataDir, "backups"),
      backupKey: testKey(),
      migrationsFolder: tmpMigrations,
    });
    expect(r.applied).toBe(1);
    expect(r.backupFile).toMatch(/pre-migration\.db\.enc$/);
    expect(fs.existsSync(r.backupFile!)).toBe(true);
  });
});
