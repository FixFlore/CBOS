import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { companySettings } from "../db/schema";

// Company settings (ADR-035): a single row, id = 1. Imported only by use cases.
type Tx = Pick<Db, "select" | "insert" | "update">;

export function findCompanyRow(db: Pick<Db, "select">) {
  return db.select().from(companySettings).where(eq(companySettings.id, 1)).get();
}

export function saveCompanyRow(db: Tx, dataJson: string, updatedAt: string) {
  const row = findCompanyRow(db);
  if (!row) db.insert(companySettings).values({ id: 1, dataJson, updatedAt }).run();
  else
    db.update(companySettings)
      .set({ dataJson, updatedAt, version: row.version + 1 })
      .where(eq(companySettings.id, 1))
      .run();
}
