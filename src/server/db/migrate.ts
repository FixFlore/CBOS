import fs from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { backupDatabase } from "../backup/backup";
import { logger } from "../logger";
import { openDatabase, closeDatabase, nowIso } from "./client";
import { assertInvariants } from "./invariants";
import { auditLog } from "./schema";

export const MIGRATIONS_FOLDER = path.resolve(process.cwd(), "drizzle");

function journalCount(migrationsFolder: string): number {
  const journal = JSON.parse(
    fs.readFileSync(path.join(migrationsFolder, "meta", "_journal.json"), "utf8"),
  ) as {
    entries: unknown[];
  };
  return journal.entries.length;
}

function appliedCount(sqlite: import("better-sqlite3").Database): number {
  const exists = sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='__drizzle_migrations'")
    .get();
  if (!exists) return 0;
  return (sqlite.prepare("SELECT count(*) AS n FROM __drizzle_migrations").get() as { n: number })
    .n;
}

function hasUserTables(sqlite: import("better-sqlite3").Database): boolean {
  return !!sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' LIMIT 1")
    .get();
}

export type MigrationResult = { applied: number; backupFile: string | null };

/**
 * Safe migration runner (docs/database.md § Migrations):
 * 1. If an existing database has pending migrations, take an encrypted backup first — and refuse to
 *    continue without a backup key.
 * 2. Apply committed migrations.
 * 3. Verify triggers, foreign keys and integrity; fail loudly if any invariant disappeared.
 */
export async function runMigrations(opts: {
  databasePath: string;
  backupDir: string;
  backupKey: Buffer | null;
  migrationsFolder?: string;
}): Promise<MigrationResult> {
  const folder = opts.migrationsFolder ?? MIGRATIONS_FOLDER;
  const existed = fs.existsSync(opts.databasePath);
  const db = openDatabase(opts.databasePath);
  try {
    const sqlite = db.$client;
    const before = appliedCount(sqlite);
    const pending = journalCount(folder) - before;
    let backupFile: string | null = null;
    if (pending > 0 && existed && hasUserTables(sqlite)) {
      if (!opts.backupKey) {
        throw new Error(
          "Refusing to migrate an existing database without BACKUP_ENCRYPTION_KEY (pre-migration backup).",
        );
      }
      const { file } = await backupDatabase(sqlite, {
        outDir: opts.backupDir,
        key: opts.backupKey,
        label: "pre-migration",
      });
      backupFile = file;
      logger.info("pre-migration backup created", { file });
    }
    // Table rebuilds (SQLite cannot alter a CHECK) need foreign keys off; the PRAGMA is ignored
    // inside the migrator's transaction, so it is set around it. assertInvariants then verifies
    // every reference (foreign_key_check) before anything is used.
    sqlite.pragma("foreign_keys = OFF");
    try {
      migrate(db, { migrationsFolder: folder });
    } finally {
      sqlite.pragma("foreign_keys = ON");
    }
    assertInvariants(sqlite);
    const applied = appliedCount(sqlite) - before;
    if (applied > 0) {
      db.insert(auditLog)
        .values({
          userId: null,
          action: "db.migrated",
          entity: "database",
          entityId: null,
          changesJson: JSON.stringify({
            applied,
            backupFile: backupFile ? path.basename(backupFile) : null,
          }),
          createdAt: nowIso(),
        })
        .run();
    }
    return { applied, backupFile };
  } finally {
    closeDatabase(db);
  }
}
