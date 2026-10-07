import { Badge, Button, Card, Field, SectionTitle, inputClass } from "@/components/ui/primitives";
import { t, type Dictionary, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import {
  recordInvoiceAction,
  recordPaymentAction,
  reversePaymentAction,
  voidInvoiceAction,
} from "@/server/actions/offers";
import type { getOfferFinance } from "@/server/usecases/finance";

type Finance = NonNullable<ReturnType<typeof getOfferFinance>>;

export const paymentTone = (s: Finance["status"]) =>
  s === "paid" ? "good" : s === "unpaid" ? "bad" : s === "advance" ? "accent" : "warn";

const date = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

/** Payments and invoice records of an accepted offer (ADR-032). */
export function FinancePanel({
  f,
  dict,
  locale,
}: {
  f: Finance;
  dict: Dictionary;
  locale: Locale;
}) {
  const today = f.today;
  const fmt = (minor: number) => formatMoney(money(minor, f.currency), 2, locale);
  const base = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="offerId" value={f.offerId} />
    </>
  );
  const input = `${inputClass} min-w-0`;

  return (
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
      <Card id="payments" className="scroll-mt-24">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <SectionTitle>{t(dict, "finance.payments")}</SectionTitle>
          <Badge tone={paymentTone(f.status)}>{t(dict, `finance.status_${f.status}`)}</Badge>
        </div>
        <dl className="mb-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
          <dt>{t(dict, "finance.total")}</dt>
          <dd className="text-right tabular-nums">{fmt(f.totalMinor)}</dd>
          <dt className="text-stone">
            {t(dict, "finance.advance_due", { pct: String(f.advanceBp / 100) })}
          </dt>
          <dd className="text-right text-stone tabular-nums">{fmt(f.advanceMinor)}</dd>
          <dt>{t(dict, "finance.paid")}</dt>
          <dd className="text-right tabular-nums">{fmt(f.paidMinor)}</dd>
          <dt className="border-t border-line pt-2 font-medium">{t(dict, "finance.balance")}</dt>
          <dd className="border-t border-line pt-2 text-right font-medium tabular-nums">
            {fmt(f.balanceMinor)}
          </dd>
        </dl>

        {f.payments.length === 0 ? (
          <p className="mb-4 text-sm text-stone">{t(dict, "finance.no_payments")}</p>
        ) : (
          <ul className="mb-4 flex flex-col gap-2 text-sm">
            {f.payments.map((p) => (
              <li key={p.id} className="border-b border-line/60 pb-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span>
                    {date(p.paidOn)} · {t(dict, `finance.method_${p.method}`)}
                    {p.bankAccount ? ` · ${p.bankAccount}` : ""}
                  </span>
                  <span
                    className={`tabular-nums ${p.reversed ? "text-stone line-through" : p.amountMinor < 0 ? "text-rust" : ""}`}
                  >
                    {fmt(p.amountMinor)}
                  </span>
                </div>
                <p className="text-xs text-stone">
                  {p.reversesId !== null && `${t(dict, "finance.reversal_of")} #${p.reversesId} · `}
                  {p.reversed && `${t(dict, "finance.reversed")} · `}#{p.id} ·{" "}
                  {t(dict, "finance.recorded_by")}: {p.recordedBy}
                  {p.note ? ` · ${p.note}` : ""}
                </p>
                {f.can.reverse && !p.reversed && p.reversesId === null && (
                  <form action={reversePaymentAction} className="mt-2 flex gap-2">
                    {base}
                    <input type="hidden" name="paymentId" value={p.id} />
                    <input
                      name="note"
                      required
                      placeholder={t(dict, "finance.reverse_note")}
                      aria-label={t(dict, "finance.reverse_note")}
                      className={`${input} flex-1`}
                    />
                    <Button type="submit" variant="secondary">
                      {t(dict, "finance.reverse")}
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}

        {f.can.record && f.balanceMinor > 0 && (
          <form
            action={recordPaymentAction}
            className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t border-line pt-4 sm:grid-cols-2"
          >
            {base}
            <Field label={t(dict, "finance.amount")}>
              <input name="amount" required inputMode="decimal" className={input} />
            </Field>
            <Field label={t(dict, "finance.date")}>
              <input
                name="paidOn"
                type="date"
                required
                defaultValue={today}
                max={today}
                className={input}
              />
            </Field>
            <Field label={t(dict, "finance.method")}>
              <select name="method" className={input} defaultValue="cash">
                {(["cash", "bank_transfer", "card"] as const).map((m) => (
                  <option key={m} value={m}>
                    {t(dict, `finance.method_${m}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t(dict, "finance.bank_account")}>
              <input name="bankAccount" className={input} />
            </Field>
            <div className="sm:col-span-2">
              <Field label={t(dict, "finance.note")}>
                <input name="note" className={input} />
              </Field>
            </div>
            <Button type="submit" className="sm:col-span-2">
              {t(dict, "finance.record_payment")}
            </Button>
          </form>
        )}
      </Card>

      <Card id="invoices" className="scroll-mt-24">
        <SectionTitle>{t(dict, "finance.invoices")}</SectionTitle>
        {f.invoices.length === 0 ? (
          <p className="mb-4 text-sm text-stone">{t(dict, "finance.no_invoices")}</p>
        ) : (
          <ul className="mb-4 flex flex-col gap-2 text-sm">
            {f.invoices.map((i) => (
              <li key={i.id} className="border-b border-line/60 pb-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className={i.voidedAt ? "text-stone line-through" : ""}>
                    {i.number} · {date(i.issuedOn)}
                  </span>
                  <span className={`tabular-nums ${i.voidedAt ? "text-stone line-through" : ""}`}>
                    {fmt(i.amountMinor)}
                  </span>
                </div>
                <p className="text-xs text-stone">
                  {i.voidedAt && `${t(dict, "finance.voided")}: ${i.voidReason} · `}
                  {t(dict, "finance.recorded_by")}: {i.recordedBy}
                  {i.note ? ` · ${i.note}` : ""}
                </p>
                {f.can.invoice && !i.voidedAt && (
                  <form action={voidInvoiceAction} className="mt-2 flex gap-2">
                    {base}
                    <input type="hidden" name="invoiceId" value={i.id} />
                    <input
                      name="reason"
                      required
                      placeholder={t(dict, "finance.void_reason")}
                      aria-label={t(dict, "finance.void_reason")}
                      className={`${input} flex-1`}
                    />
                    <Button type="submit" variant="secondary">
                      {t(dict, "finance.void")}
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {f.can.invoice && f.uninvoicedMinor > 0 && (
          <form
            action={recordInvoiceAction}
            className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t border-line pt-4 sm:grid-cols-2"
          >
            {base}
            <Field label={t(dict, "finance.invoice_number")}>
              <input name="number" required className={input} />
            </Field>
            <Field label={t(dict, "finance.issued_on")}>
              <input
                name="issuedOn"
                type="date"
                required
                defaultValue={today}
                max={today}
                className={input}
              />
            </Field>
            <Field label={t(dict, "finance.amount")}>
              <input
                name="amount"
                required
                inputMode="decimal"
                defaultValue={`${Math.floor(f.uninvoicedMinor / 100)},${String(f.uninvoicedMinor % 100).padStart(2, "0")}`}
                className={input}
              />
            </Field>
            <Field label={t(dict, "finance.note")}>
              <input name="note" className={input} />
            </Field>
            <p className="text-xs text-stone sm:col-span-2">{t(dict, "finance.invoice_hint")}</p>
            <Button type="submit" className="sm:col-span-2">
              {t(dict, "finance.record_invoice")}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
