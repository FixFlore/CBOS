import { notFound } from "next/navigation";
import { Badge, EmptyState, PageHeader } from "@/components/ui/primitives";
import { formatDay } from "@/lib/shared/dates";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { listReceivables } from "@/server/usecases/finance";
import { paymentTone } from "../offers/[id]/finance-panel";

// Accepted offers with what is paid, owed and invoiced (ADR-032).

const FILTERS = ["all", "open", "uninvoiced"] as const;

export default async function FinancePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ f?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "finance.view")) notFound();
  const dict = getDictionary(locale);
  const { f: rawFilter } = await searchParams;
  const filter = FILTERS.find((x) => x === rawFilter) ?? "all";
  const rows = listReceivables(ctx).filter((r) =>
    filter === "open" ? r.balanceMinor > 0 : filter === "uninvoiced" ? r.uninvoicedMinor > 0 : true,
  );
  const fmt = (minor: number, currency: string) => formatMoney(money(minor, currency), 2, locale);

  return (
    <>
      <PageHeader
        title={t(dict, "finance.title")}
        subtitle={t(dict, "finance.subtitle")}
        actions={
          can(ctx, "finance.reports.view") && (
            <a
              href={`/${locale}/finance/reports`}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-card)] border border-line bg-paper px-5 text-sm tracking-wide hover:border-bronze hover:text-bronze-dark"
            >
              {t(dict, "finance.reports")}
            </a>
          )
        }
      />
      <nav className="mb-6 flex flex-wrap gap-2 text-sm">
        {FILTERS.map((x) => (
          <a
            key={x}
            href={`/${locale}/finance${x === "all" ? "" : `?f=${x}`}`}
            aria-current={x === filter ? "page" : undefined}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-card)] border border-line px-4 aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-ivory"
          >
            {t(dict, `finance.filter_${x}`)}
          </a>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState title={t(dict, "finance.empty")} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="eyebrow text-left">
              <tr className="border-b border-line">
                <th className="py-3 pr-4 font-normal">#</th>
                <th className="py-3 pr-4 font-normal">{t(dict, "offers.client")}</th>
                <th className="py-3 pr-4 font-normal">{t(dict, "finance.showroom")}</th>
                <th className="py-3 pr-4 font-normal">{t(dict, "finance.accepted_on")}</th>
                <th className="py-3 pr-4 text-right font-normal">{t(dict, "finance.total")}</th>
                <th className="py-3 pr-4 text-right font-normal">{t(dict, "finance.paid")}</th>
                <th className="py-3 pr-4 text-right font-normal">{t(dict, "finance.balance")}</th>
                <th className="py-3 pr-4 text-right font-normal">{t(dict, "finance.invoiced")}</th>
                <th className="py-3 font-normal" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.offerId} className="border-b border-line/60 hover:bg-sand/40">
                  <td className="py-3 pr-4">
                    <a
                      href={`/${locale}/offers/${r.offerId}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {r.number}
                    </a>
                  </td>
                  <td className="py-3 pr-4">
                    {r.clientName}
                    <span className="block text-xs text-stone">{r.salespersonName}</span>
                  </td>
                  <td className="py-3 pr-4">{r.showroomName ?? "—"}</td>
                  <td className="py-3 pr-4 text-stone">{formatDay(r.acceptedOn)}</td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    {fmt(r.totalMinor, r.currency)}
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    {fmt(r.paidMinor, r.currency)}
                  </td>
                  <td className="py-3 pr-4 text-right font-medium tabular-nums">
                    {fmt(r.balanceMinor, r.currency)}
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    {fmt(r.invoicedMinor, r.currency)}
                  </td>
                  <td className="py-3">
                    <Badge tone={paymentTone(r.status)}>
                      {t(dict, `finance.status_${r.status}`)}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
