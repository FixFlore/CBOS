import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import {
  clients,
  invoices,
  offerRevisions,
  offers,
  payments,
  showrooms,
  users,
} from "../db/schema";

// Query-only data access for payments and invoice records (ADR-032). Imported only by use cases.
type Tx = Pick<Db, "select" | "insert" | "update" | "all">;

export type ReceivableRow = {
  offerId: number;
  number: string | null;
  kind: "domestic" | "export";
  currency: string;
  clientName: string;
  salespersonId: number;
  salespersonName: string;
  showroomId: number | null;
  showroomName: string | null;
  decidedAt: string;
  advanceBp: number;
  totalMinor: number;
  paidMinor: number;
  invoicedMinor: number;
};

/** Offers whose latest revision is accepted, with what was paid and invoiced so far. */
export function listReceivableRows(db: Pick<Db, "all">, offerId?: number) {
  return db.all<ReceivableRow>(sql`
    SELECT o.id AS offerId, o.number, o.kind, o.currency, c.name AS clientName,
           o.salesperson_id AS salespersonId, u.name AS salespersonName,
           o.showroom_id AS showroomId, s.name AS showroomName,
           r.decided_at AS decidedAt, r.advance_bp AS advanceBp,
           coalesce((SELECT sum(l.net_minor) FROM offer_lines l WHERE l.revision_id = r.id), 0)
             - r.extra_discount_minor AS totalMinor,
           coalesce((SELECT sum(p.amount_minor) FROM ${payments} p WHERE p.offer_id = o.id), 0)
             AS paidMinor,
           coalesce((SELECT sum(i.amount_minor) FROM ${invoices} i
                     WHERE i.offer_id = o.id AND i.voided_at IS NULL), 0) AS invoicedMinor
    FROM ${offers} o
    JOIN ${clients} c ON c.id = o.client_id
    JOIN ${users} u ON u.id = o.salesperson_id
    LEFT JOIN ${showrooms} s ON s.id = o.showroom_id
    JOIN ${offerRevisions} r ON r.id = (
      SELECT r2.id FROM offer_revisions r2 WHERE r2.offer_id = o.id
      ORDER BY r2.revision_no DESC LIMIT 1)
    WHERE r.status = 'accepted' ${offerId === undefined ? sql`` : sql`AND o.id = ${offerId}`}
    ORDER BY r.decided_at DESC, o.id DESC`);
}

export function listPaymentRows(db: Tx, offerId: number) {
  return db
    .select({
      id: payments.id,
      amountMinor: payments.amountMinor,
      currency: payments.currency,
      method: payments.method,
      bankAccount: payments.bankAccount,
      paidOn: payments.paidOn,
      note: payments.note,
      reversesId: payments.reversesId,
      recordedBy: users.name,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .innerJoin(users, eq(users.id, payments.recordedBy))
    .where(eq(payments.offerId, offerId))
    .orderBy(asc(payments.paidOn), asc(payments.id))
    .all();
}

export function findPayment(db: Tx, id: number) {
  return db.select().from(payments).where(eq(payments.id, id)).get();
}

export function insertPayment(db: Tx, v: typeof payments.$inferInsert) {
  return db.insert(payments).values(v).returning().get();
}

/** Payments with the paid offer's showroom and salesperson, for reports. */
export function listPaymentsBetween(db: Pick<Db, "all">, from: string, to: string) {
  return db.all<{
    paidOn: string;
    method: "cash" | "bank_transfer" | "card";
    amountMinor: number;
    currency: string;
    showroomId: number | null;
    salespersonId: number;
  }>(sql`
    SELECT p.paid_on AS paidOn, p.method, p.amount_minor AS amountMinor, p.currency,
           o.showroom_id AS showroomId, o.salesperson_id AS salespersonId
    FROM ${payments} p JOIN ${offers} o ON o.id = p.offer_id
    WHERE p.paid_on BETWEEN ${from} AND ${to}
    ORDER BY p.paid_on`);
}

export function listInvoiceRows(db: Tx, offerId: number) {
  return db
    .select({
      id: invoices.id,
      number: invoices.number,
      issuedOn: invoices.issuedOn,
      amountMinor: invoices.amountMinor,
      currency: invoices.currency,
      note: invoices.note,
      recordedBy: users.name,
      voidedAt: invoices.voidedAt,
      voidReason: invoices.voidReason,
    })
    .from(invoices)
    .innerJoin(users, eq(users.id, invoices.recordedBy))
    .where(eq(invoices.offerId, offerId))
    .orderBy(asc(invoices.issuedOn), asc(invoices.id))
    .all();
}

export function findInvoice(db: Tx, id: number) {
  return db.select().from(invoices).where(eq(invoices.id, id)).get();
}

export function findActiveInvoiceByNumber(db: Tx, number: string) {
  return db
    .select({ id: invoices.id })
    .from(invoices)
    .where(and(eq(invoices.number, number), isNull(invoices.voidedAt)))
    .get();
}

export function insertInvoice(db: Tx, v: typeof invoices.$inferInsert) {
  return db.insert(invoices).values(v).returning().get();
}

export function voidInvoiceRow(
  db: Tx,
  id: number,
  v: { voidedAt: string; voidedBy: number; voidReason: string },
) {
  return db
    .update(invoices)
    .set(v)
    .where(and(eq(invoices.id, id), isNull(invoices.voidedAt)))
    .returning()
    .get();
}
