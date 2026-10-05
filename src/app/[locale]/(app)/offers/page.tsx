import { notFound } from "next/navigation";
import { Flash } from "@/components/offers/shared";
import { Badge, EmptyState, PageHeader } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { listOffers } from "@/server/usecases/offers";

export default async function OffersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "offers.view")) notFound();
  const dict = getDictionary(locale);
  const offers = listOffers(ctx);
  const { ok, error } = await searchParams;

  return (
    <>
      <PageHeader
        title={t(dict, "offers.title")}
        subtitle={t(dict, "offers.subtitle")}
        actions={
          can(ctx, "offers.create") && (
            <a
              href={`/${locale}/offers/new`}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-card)] bg-ink px-5 text-sm tracking-wide text-ivory hover:bg-bronze-dark"
            >
              {t(dict, "offers.new")}
            </a>
          )
        }
      />
      <Flash dict={dict} ok={ok} error={error} />
      {offers.length === 0 ? (
        <EmptyState title={t(dict, "offers.empty")} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="eyebrow text-left">
              <tr className="border-b border-line">
                <th className="py-3 pr-4 font-normal">#</th>
                <th className="py-3 pr-4 font-normal">{t(dict, "offers.client")}</th>
                <th className="py-3 pr-4 font-normal">{t(dict, "offers.salesperson")}</th>
                <th className="py-3 pr-4 font-normal">{t(dict, "offers.status")}</th>
                <th className="py-3 pr-4 text-right font-normal">{t(dict, "offers.total")}</th>
                <th className="py-3 font-normal">{t(dict, "offers.updated")}</th>
              </tr>
            </thead>
            <tbody>
              {offers.map((o) => (
                <tr key={o.id} className="border-b border-line/60 hover:bg-sand/40">
                  <td className="py-3 pr-4">
                    <a
                      href={`/${locale}/offers/${o.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {o.number ?? t(dict, "offers.draft_label", { id: o.id })}
                    </a>
                    {o.kind === "export" && (
                      <span className="ml-2">
                        <Badge tone="accent">{t(dict, "offers.export")}</Badge>
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-4">{o.clientName}</td>
                  <td className="py-3 pr-4">
                    {o.salespersonName}
                    {o.mine && (
                      <span className="text-xs text-stone"> ({t(dict, "offers.mine")})</span>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <Badge
                      tone={
                        o.expired || o.status === "rejected"
                          ? "bad"
                          : o.status === "accepted"
                            ? "good"
                            : o.status === "sent"
                              ? "accent"
                              : o.status === "draft"
                                ? "warn"
                                : "neutral"
                      }
                    >
                      {t(dict, o.expired ? "offers.status_expired" : `offers.status_${o.status}`)}
                    </Badge>
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    {formatMoney(money(o.totalMinor, o.currency), 2, locale)}
                  </td>
                  <td className="py-3 text-stone">{o.updatedAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
