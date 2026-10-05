import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import { users } from "./auth";
import { offers } from "./offers";

// Payments and invoice records on accepted offers (ADR-032). Not accounting: the official invoice
// is issued in the accounting program on the PC; BertoOS records its number, date and amount.

export const PAYMENT_METHODS = ["cash", "bank_transfer", "card"] as const;

/**
 * Append-only. A mistake is corrected by a reversal row (negative amount, `reverses_id`), never by
 * editing or deleting the payment.
 */
export const payments = sqliteTable(
  "payments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    offerId: integer("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "restrict" }),
    amountMinor: integer("amount_minor").notNull(), // > 0; reversal: the original's negative
    currency: text("currency").notNull(),
    method: text("method", { enum: PAYMENT_METHODS }).notNull(),
    bankAccount: text("bank_account"), // transfers: which bank / account received it
    paidOn: text("paid_on").notNull(), // YYYY-MM-DD (Kosovo local date)
    note: text("note"),
    reversesId: integer("reverses_id").references((): AnySQLiteColumn => payments.id, {
      onDelete: "restrict",
    }),
    recordedBy: integer("recorded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    check("payments_method_check", sql`${t.method} IN ('cash','bank_transfer','card')`),
    check(
      "payments_amount_check",
      sql`(${t.reversesId} IS NULL AND ${t.amountMinor} > 0) OR (${t.reversesId} IS NOT NULL AND ${t.amountMinor} < 0)`,
    ),
    uniqueIndex("payments_reverses_unique").on(t.reversesId),
    index("payments_offer_idx").on(t.offerId),
    index("payments_paid_on_idx").on(t.paidOn),
  ],
);

/** Invoice records. Only the void columns may be set, once (a wrong record is voided). */
export const invoices = sqliteTable(
  "invoices",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    offerId: integer("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "restrict" }),
    number: text("number").notNull(), // exactly as in the accounting program
    issuedOn: text("issued_on").notNull(), // YYYY-MM-DD
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    note: text("note"),
    recordedBy: integer("recorded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: text("created_at").notNull(),
    voidedAt: text("voided_at"),
    voidedBy: integer("voided_by").references(() => users.id, { onDelete: "restrict" }),
    voidReason: text("void_reason"),
  },
  (t) => [
    check("invoices_amount_check", sql`${t.amountMinor} > 0`),
    uniqueIndex("invoices_number_unique")
      .on(t.number)
      .where(sql`${t.voidedAt} IS NULL`),
    index("invoices_offer_idx").on(t.offerId),
  ],
);
