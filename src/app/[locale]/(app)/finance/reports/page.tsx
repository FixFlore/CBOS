import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import {
  Button,
  Card,
  Field,
  PageHeader,
  SectionTitle,
  inputClass,
} from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { financeReport } from "@/server/usecases/finance";

// Sales, payments by method and open balances, with CSV export (ADR-032).

function Table({ head, rows, empty }: { head: ReactNode[]; rows: ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-stone">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="eyebrow text-left">
          <tr className="border-b border-line">
            {head.map((h, i) => (
              <th key={i} className={`py-2 pr-4 font-normal ${i ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line/60">
              {r.map((c, j) => (
                <td key={j} className={`py-2 pr-4 ${j ? "text-right tabular-nums" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function FinanceReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "finance.reports.view")) notFound();
  const dict = getDictionary(locale);
  const q = await searchParams;
  let r;
  try {
    r = financeReport(ctx, { from: q.from, to: q.to });
  } catch {
    r = financeReport(ctx, {}); // from after to → this month
  }
  const fmt = (minor: number) => formatMoney(money(minor, r.currency), 2, locale);
  const csv = (kind: string) =>
    `/api/finance/report?kind=${kind}&from=${r.from}&to=${r.to}&locale=${locale}`;
  const csvLink = (kind: string) => (
    <a href={csv(kind)} className="text-xs tracking-wide text-bronze-dark hover:underline">
      {t(dict, "finance.csv")}
    </a>
  );
  const none = t(dict, "finance.none");

  return (
    <>
      <PageHeader
        eyebrow={t(dict, "finance.title")}
        title={t(dict, "finance.reports")}
        subtitle={t(dict, "finance.reports_subtitle")}
      />
      <form className="mb-8 flex flex-wrap items-end gap-3">
        <Field label={t(dict, "finance.from")}>
          <input name="from" type="date" defaultValue={r.from} className={inputClass} />
        </Field>
        <Field label={t(dict, "finance.to")}>
          <input name="to" type="date" defaultValue={r.to} className={inputClass} />
        </Field>
        <Button type="submit" variant="secondary">
          {t(dict, "finance.show")}
        </Button>
      </form>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-baseline justify-between gap-2">
            <SectionTitle>{t(dict, "finance.sales_by_month")}</SectionTitle>
            {csvLink("sales")}
          </div>
          <Table
            empty={none}
            head={[
              t(dict, "finance.month"),
              t(dict, "finance.showroom"),
              t(dict, "finance.count"),
              t(dict, "finance.total"),
            ]}
            rows={r.sales.map((s) => [s.month, s.showroom, s.count, fmt(s.totalMinor)])}
          />
        </Card>
        <Card>
          <SectionTitle>{t(dict, "finance.sales_by_person")}</SectionTitle>
          <Table
            empty={none}
            head={[
              t(dict, "finance.salesperson"),
              t(dict, "finance.count"),
              t(dict, "finance.total"),
            ]}
            rows={r.salespeople.map((s) => [s.name, s.count, fmt(s.totalMinor)])}
          />
        </Card>
        <Card>
          <div className="flex items-baseline justify-between gap-2">
            <SectionTitle>{t(dict, "finance.payments_by_method")}</SectionTitle>
            {csvLink("payments")}
          </div>
          <Table
            empty={none}
            head={[t(dict, "finance.month"), t(dict, "finance.method"), t(dict, "finance.amount")]}
            rows={r.payments.map((p) => [
              p.month,
              t(dict, `finance.method_${p.method}`),
              fmt(p.amountMinor),
            ])}
          />
        </Card>
        <Card>
          <div className="flex items-baseline justify-between gap-2">
            <SectionTitle>{t(dict, "finance.open_balances")}</SectionTitle>
            {csvLink("open")}
          </div>
          <p className="mb-3 text-sm">
            {t(dict, "finance.open_total", { amount: fmt(r.openTotalMinor) })}
          </p>
          <Table
            empty={none}
            head={["#", t(dict, "offers.client"), t(dict, "finance.balance")]}
            rows={r.open.map((o) => [
              <a key="n" href={`/${locale}/offers/${o.offerId}`} className="hover:underline">
                {o.number}
              </a>,
              o.clientName,
              fmt(o.balanceMinor),
            ])}
          />
        </Card>
      </div>
    </>
  );
}
