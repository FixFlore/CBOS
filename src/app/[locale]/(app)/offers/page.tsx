import { notFound } from "next/navigation";
import { Flash, offerTone } from "@/components/offers/shared";
import { Badge, Button, EmptyState, PageHeader, inputClass } from "@/components/ui/primitives";
import { formatDay } from "@/lib/shared/dates";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { searchKey } from "@/lib/shared/search";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { listOffers } from "@/server/usecases/offers";

// Tabs by where offers are; "Në pritje" = drafts waiting for the owner.
const TABS = ["all", "draft", "pending", "sent", "accepted"] as const;
type Tab = (typeof TABS)[number];
type Row = ReturnType<typeof listOffers>[number];
const inTab: Record<Tab, (o: Row) => boolean> = {
  all: () => true,
  draft: (o) => o.status === "draft" && !o.pending,
  pending: (o) => o.pending,
  sent: (o) => o.status === "sent",
  accepted: (o) => o.status === "accepted",
};

export default async function OffersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ok?: string; error?: string; s?: string; q?: string; mine?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "offers.view")) notFound();
  const dict = getDictionary(locale);
  const { ok, error, s: rawTab, q = "", mine } = await searchParams;
  const tab = TABS.find((x) => x === rawTab) ?? "all";
  const query = searchKey(q);
  // Search and "only mine" first; the tabs then count within that.
  const found = listOffers(ctx).filter(
    (o) =>
      (!mine || o.mine) &&
      (!query ||
        searchKey(`${o.number ?? ""} ${o.clientName} ${o.salespersonName}`).includes(query)),
  );
  const offers = found.filter(inTab[tab]);
  const href = (x: Tab) => {
    const p = new URLSearchParams({
      ...(x !== "all" && { s: x }),
      ...(q && { q }),
      ...(mine && { mine }),
    });
    return `/${locale}/offers${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title={t(dict, "offers.title")}
        subtitle={t(dict, "offers.subtitle")}
        actions={
          can(ctx, "offers.create") && (
            <a
              href={`/${locale}/offers/cart`}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-card)] bg-ink px-5 text-sm tracking-wide text-ivory hover:bg-bronze-dark"
            >
              {t(dict, "offers.new")}
            </a>
          )
        }
      />
      <Flash dict={dict} ok={ok} error={error} />
      <form role="search" className="mb-4 flex flex-wrap items-center gap-3">
        {tab !== "all" && <input type="hidden" name="s" value={tab} />}
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder={t(dict, "offers.search")}
          aria-label={t(dict, "offers.search")}
          className={`${inputClass} min-w-0 basis-full sm:max-w-md sm:flex-1 sm:basis-auto`}
        />
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="mine" value="1" defaultChecked={!!mine} />
          {t(dict, "offers.only_mine")}
        </label>
        <Button type="submit" variant="secondary">
          {t(dict, "offers.search_go")}
        </Button>
      </form>
      <nav className="mb-6 flex flex-wrap gap-2 text-sm">
        {TABS.map((x) => (
          <a
            key={x}
            href={href(x)}
            aria-current={x === tab ? "page" : undefined}
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-card)] border border-line px-4 aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-ivory"
          >
            {t(dict, `offers.tab_${x}`)}
            <span className="text-xs opacity-70">{found.filter(inTab[x]).length}</span>
          </a>
        ))}
      </nav>
      {offers.length === 0 ? (
        <EmptyState
          title={t(dict, found.length || tab !== "all" ? "offers.none_here" : "offers.empty")}
        />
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
                    <Badge tone={offerTone(o.status, o.expired)}>
                      {t(
                        dict,
                        o.expired
                          ? "offers.status_expired"
                          : o.pending
                            ? "offers.status_pending"
                            : `offers.status_${o.status}`,
                      )}
                    </Badge>
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    {formatMoney(money(o.totalMinor, o.currency), 2, locale)}
                  </td>
                  <td className="py-3 text-stone">{formatDay(o.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
