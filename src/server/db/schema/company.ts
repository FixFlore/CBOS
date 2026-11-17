import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// The company that runs this install (ADR-035): one row, validated by src/server/domain/company.ts.
// Every install (BertoOS, BOLD OS customers) has its own; sent offers snapshot the document part.
export const companySettings = sqliteTable(
  "company_settings",
  {
    id: integer("id").primaryKey(),
    dataJson: text("data_json").notNull(),
    version: integer("version").notNull().default(1),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [check("company_settings_single_row", sql`${t.id} = 1`)],
);
