import { z } from "zod";
import { authorize, can, inScope, type Permission } from "../auth/permissions";
import type { Context } from "../context";
import { nowIso } from "../db/client";
import { localDate } from "../domain/offers/content-hash";
import { advanceOf } from "../domain/offers/totals";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import {
  findActiveInvoiceByNumber,
  findInvoice,
  findPayment,
  insertInvoice,
  insertPayment,
  listInvoiceRows,
  listPaymentRows,
  listPaymentsBetween,
  listReceivableRows,
  voidInvoiceRow,
  type ReceivableRow,
} from "../repositories/finance";
import { recordAudit } from "./audit";

// Payments and invoice records on accepted offers (ADR-032). Not accounting: the official invoice
// comes from the accounting program on the PC. Scope = the offer's showroom / salesperson.

function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const r = schema.safeParse(raw);
  if (!r.success) throw new ValidationError("Invalid input");
  return r.data;
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s === "" ? null : s))
    .nullable()
    .default(null);
const amount = z.number().int().positive().max(1_000_000_000);

export type PaymentStatus = "unpaid" | "partial" | "advance" | "paid";

const scopeRow = (r: { showroomId: number | null; salespersonId: number }) => ({
  showroomId: r.showroomId,
  ownerId: r.salespersonId,
});

function receivable(r: ReceivableRow) {
  const advanceMinor = advanceOf(r.totalMinor, r.advanceBp);
  const balanceMinor = r.totalMinor - r.paidMinor;
  const status: PaymentStatus =
    r.paidMinor <= 0
      ? "unpaid"
      : balanceMinor <= 0
        ? "paid"
        : r.paidMinor >= advanceMinor
          ? "advance"
          : "partial";
  return {
    ...r,
    acceptedOn: localDate(new Date(r.decidedAt)),
    advanceMinor,
    balanceMinor,
    status,
    uninvoicedMinor: r.totalMinor - r.invoicedMinor,
  };
}

/** Accepted offers in scope with total, paid, balance and invoiced amounts. */
export function listReceivables(ctx: Context) {
  authorize(ctx, "finance.view");
  return listReceivableRows(ctx.db)
    .filter((r) => inScope(ctx, "finance.view", scopeRow(r)))
    .map(receivable);
}

/** One accepted offer's money: payments, invoices and what the user may do (null if not accepted). */
export function getOfferFinance(ctx: Context, offerId: number) {
  if (!can(ctx, "finance.view")) return null;
  const row = listReceivableRows(ctx.db, offerId)[0];
  if (!row || !inScope(ctx, "finance.view", scopeRow(row))) return null;
  const allowed = (p: Permission) => can(ctx, p) && inScope(ctx, p, scopeRow(row));
  const payments = listPaymentRows(ctx.db, offerId);
  const reversed = new Set(payments.map((p) => p.reversesId).filter((id) => id !== null));
  return {
    ...receivable(row),
    payments: payments.map((p) => ({ ...p, reversed: reversed.has(p.id) })),
    invoices: listInvoiceRows(ctx.db, offerId),
    today: localDate(),
    can: {
      record: allowed("finance.payments.record"),
      reverse: allowed("finance.payments.reverse"),
      invoice: allowed("finance.invoices.record"),
    },
  };
}

/** Loads an accepted offer for a finance command the actor may perform on it. */
function loadAccepted(ctx: Context, offerId: number, permission: Permission) {
  const p = authorize(ctx, permission);
  const row = listReceivableRows(ctx.db, offerId)[0];
  if (!row || !inScope(ctx, "finance.view", scopeRow(row))) throw new NotFoundError();
  if (!inScope(ctx, permission, scopeRow(row))) throw new ForbiddenError();
  return { p, row: receivable(row) };
}

const paymentInput = z.object({
  offerId: z.number().int().positive(),
  amountMinor: amount,
  method: z.enum(["cash", "bank_transfer", "card"]),
  bankAccount: optText(120),
  paidOn: day,
  note: optText(500),
});

/** A payment received (Sales and Finance record it; no confirmation step — owner, 2026-10-05). */
export function recordPayment(ctx: Context, raw: unknown) {
  const input = parse(paymentInput, raw);
  if (input.paidOn > localDate()) throw new ValidationError("future", { reason: "future_date" });
  return ctx.db.transaction(() => {
    const { p, row } = loadAccepted(ctx, input.offerId, "finance.payments.record");
    // Never more than what is still owed (typos); a refund is a reversal.
    if (input.amountMinor > row.balanceMinor)
      throw new ValidationError("above balance", { reason: "above_balance" });
    const pay = insertPayment(ctx.db, {
      ...input,
      bankAccount: input.method === "bank_transfer" ? input.bankAccount : null,
      currency: row.currency,
      recordedBy: p.userId,
      createdAt: nowIso(),
    });
    recordAudit(ctx.db, {
      userId: p.userId,
      action: "payment.recorded",
      entity: "offer",
      entityId: row.offerId,
      changes: { payment: pay.id, amountMinor: pay.amountMinor, method: pay.method },
    });
    return pay;
  });
}

/** Cancels a wrongly recorded payment with a reversal row (the original stays). */
export function reversePayment(ctx: Context, raw: unknown) {
  const input = parse(
    z.object({ paymentId: z.number().int().positive(), note: z.string().trim().min(1).max(500) }),
    raw,
  );
  return ctx.db.transaction(() => {
    const pay = findPayment(ctx.db, input.paymentId);
    if (!pay) throw new NotFoundError();
    const { p } = loadAccepted(ctx, pay.offerId, "finance.payments.reverse");
    if (pay.reversesId !== null) throw new ConflictError("is_reversal");
    if (listPaymentRows(ctx.db, pay.offerId).some((x) => x.reversesId === pay.id))
      throw new ConflictError("already_reversed");
    const rev = insertPayment(ctx.db, {
      offerId: pay.offerId,
      amountMinor: -pay.amountMinor,
      currency: pay.currency,
      method: pay.method,
      bankAccount: pay.bankAccount,
      paidOn: localDate(),
      note: input.note,
      reversesId: pay.id,
      recordedBy: p.userId,
      createdAt: nowIso(),
    });
    recordAudit(ctx.db, {
      userId: p.userId,
      action: "payment.reversed",
      entity: "offer",
      entityId: pay.offerId,
      changes: { payment: pay.id, reversal: rev.id, amountMinor: pay.amountMinor },
    });
    return rev;
  });
}

const invoiceInput = z.object({
  offerId: z.number().int().positive(),
  number: z.string().trim().min(1).max(60),
  issuedOn: day,
  amountMinor: amount,
  note: optText(500),
});

/** Records an invoice issued in the accounting program (number exactly as printed there). */
export function recordInvoice(ctx: Context, raw: unknown) {
  const input = parse(invoiceInput, raw);
  if (input.issuedOn > localDate()) throw new ValidationError("future", { reason: "future_date" });
  return ctx.db.transaction(() => {
    const { p, row } = loadAccepted(ctx, input.offerId, "finance.invoices.record");
    if (findActiveInvoiceByNumber(ctx.db, input.number))
      throw new ValidationError("duplicate number", { reason: "invoice_number_taken" });
    if (input.amountMinor > row.uninvoicedMinor)
      throw new ValidationError("above total", { reason: "above_total" });
    const inv = insertInvoice(ctx.db, {
      ...input,
      currency: row.currency,
      recordedBy: p.userId,
      createdAt: nowIso(),
    });
    recordAudit(ctx.db, {
      userId: p.userId,
      action: "invoice.recorded",
      entity: "offer",
      entityId: row.offerId,
      changes: { invoice: inv.id, number: inv.number, amountMinor: inv.amountMinor },
    });
    return inv;
  });
}

export function voidInvoice(ctx: Context, raw: unknown) {
  const input = parse(
    z.object({ invoiceId: z.number().int().positive(), reason: z.string().trim().min(1).max(500) }),
    raw,
  );
  ctx.db.transaction(() => {
    const inv = findInvoice(ctx.db, input.invoiceId);
    if (!inv) throw new NotFoundError();
    const { p } = loadAccepted(ctx, inv.offerId, "finance.invoices.record");
    if (
      !voidInvoiceRow(ctx.db, inv.id, {
        voidedAt: nowIso(),
        voidedBy: p.userId,
        voidReason: input.reason,
      })
    )
      throw new ConflictError("already_voided");
    recordAudit(ctx.db, {
      userId: p.userId,
      action: "invoice.voided",
      entity: "offer",
      entityId: inv.offerId,
      changes: { invoice: inv.id, number: inv.number },
    });
  });
}

// ---- reports -----------------------------------------------------------------------------

// Default: this month so far. Empty / invalid dates fall back to the default.
const range = z
  .object({ from: day.catch(""), to: day.catch("") })
  .transform((r) => ({
    from: r.from || `${localDate().slice(0, 8)}01`,
    to: r.to || localDate(),
  }))
  .refine((r) => r.from <= r.to, { message: "from after to" });

const add = <K>(m: Map<K, number>, k: K, v: number) => m.set(k, (m.get(k) ?? 0) + v);

/**
 * Sales (accepted offers, by acceptance date), payments by method (incl. reversals, by payment
 * date) and open balances (all time) — within the user's report scope.
 * ponytail: one currency (EUR, ADR-029); group by currency when a second one exists.
 */
export function financeReport(ctx: Context, raw: unknown) {
  const { from, to } = parse(range, raw);
  authorize(ctx, "finance.reports.view");
  const inRange = (d: string) => d >= from && d <= to;
  const all = listReceivableRows(ctx.db)
    .filter((r) => inScope(ctx, "finance.reports.view", scopeRow(r)))
    .map(receivable);
  const sold = all.filter((r) => inRange(r.acceptedOn));

  const byMonthShowroom = new Map<string, { count: number; totalMinor: number }>();
  const bySalesperson = new Map<string, { count: number; totalMinor: number }>();
  for (const r of sold) {
    for (const [m, k] of [
      [byMonthShowroom, `${r.acceptedOn.slice(0, 7)}|${r.showroomName ?? "—"}`],
      [bySalesperson, r.salespersonName],
    ] as const) {
      const e = m.get(k) ?? { count: 0, totalMinor: 0 };
      m.set(k, { count: e.count + 1, totalMinor: e.totalMinor + r.totalMinor });
    }
  }

  const byMonthMethod = new Map<string, number>();
  for (const p of listPaymentsBetween(ctx.db, from, to))
    if (inScope(ctx, "finance.reports.view", scopeRow(p)))
      add(byMonthMethod, `${p.paidOn.slice(0, 7)}|${p.method}`, p.amountMinor);

  const open = all.filter((r) => r.balanceMinor > 0);
  return {
    from,
    to,
    currency: "EUR",
    sales: [...byMonthShowroom].map(([k, v]) => {
      const [month, showroom] = k.split("|") as [string, string];
      return { month, showroom, ...v };
    }),
    salespeople: [...bySalesperson]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.totalMinor - a.totalMinor),
    payments: [...byMonthMethod].map(([k, amountMinor]) => {
      const [month, method] = k.split("|") as [string, "cash" | "bank_transfer" | "card"];
      return { month, method, amountMinor };
    }),
    open: open.map((r) => ({
      offerId: r.offerId,
      number: r.number,
      clientName: r.clientName,
      showroomName: r.showroomName,
      salespersonName: r.salespersonName,
      acceptedOn: r.acceptedOn,
      totalMinor: r.totalMinor,
      paidMinor: r.paidMinor,
      balanceMinor: r.balanceMinor,
    })),
    openTotalMinor: open.reduce((s, r) => s + r.balanceMinor, 0),
  };
}

export type FinanceReport = ReturnType<typeof financeReport>;
