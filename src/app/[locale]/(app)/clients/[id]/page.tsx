import { notFound } from "next/navigation";
import { ClientFields, Flash, offerTone } from "@/components/offers/shared";
import { Badge, Button, Card, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { formatDay } from "@/lib/shared/dates";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { updateClientAction } from "@/server/actions/offers";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { isAppError } from "@/server/errors";
import { myShowrooms } from "@/server/usecases/access";
import { listReceivables } from "@/server/usecases/finance";
import { getClient, listOffers } from "@/server/usecases/offers";

// One client: details (editable by who may), every offer for them and what they still owe.

export default async function ClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { locale: raw, id } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  let c;
  try {
    c = getClient(ctx, Number(id));
  } catch (e) {
    if (isAppError(e) && e.code === "not_found") notFound();
    throw e;
  }
  const { ok, error } = await searchParams;
  const offers = can(ctx, "offers.view") ? listOffers(ctx).filter((o) => o.clientId === c.id) : [];
  const ids = new Set(offers.map((o) => o.id));
  const owed = can(ctx, "finance.view")
    ? listReceivables(ctx)
        .filter((r) => ids.has(r.offerId))
        .reduce((s, r) => s + r.balanceMinor, 0)
    : 0;
  const fmt = (minor: number, currency = "EUR") => formatMoney(money(minor, currency), 2, locale);

  return (
    <>
      <PageHeader
        eyebrow={t(dict, "clients.title")}
        title={c.name}
        subtitle={[c.phone, c.address].filter(Boolean).join(" · ") || undefined}
        actions={
          can(ctx, "offers.create") && (
            <a
              href={`/${locale}/offers/cart?client=${c.id}`}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-card)] bg-ink px-5 text-sm tracking-wide text-ivory hover:bg-bronze-dark"
            >
              {t(dict, "clients.new_offer")}
            </a>
          )
        }
      />
      <Flash dict={dict} ok={ok} error={error} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <section>
          <SectionTitle>{t(dict, "clients.offers")}</SectionTitle>
          {owed > 0 && (
            <p className="mb-3 text-sm text-rust">
              {t(dict, "clients.owes", { amount: fmt(owed) })}
            </p>
          )}
          {offers.length === 0 ? (
            <p className="text-sm text-stone">{t(dict, "clients.no_offers")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line border-y border-line">
              {offers.map((o) => (
                <li key={o.id}>
                  <a
                    href={`/${locale}/offers/${o.id}`}
                    className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-2 py-3 hover:bg-sand/40"
                  >
                    <span>
                      {o.number ?? t(dict, "offers.draft_label", { id: o.id })}
                      <span className="ml-2 text-xs text-stone">
                        {o.salespersonName} · {formatDay(o.updatedAt)}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="tabular-nums">{fmt(o.totalMinor, o.currency)}</span>
                      <Badge tone={offerTone(o.status, o.expired)}>
                        {t(dict, o.expired ? "offers.status_expired" : `offers.status_${o.status}`)}
                      </Badge>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <SectionTitle>{t(dict, "clients.details")}</SectionTitle>
          <Card>
            {c.canEdit ? (
              <form action={updateClientAction} className="flex flex-col gap-4">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="version" value={c.version} />
                <ClientFields dict={dict} c={c} showrooms={myShowrooms(ctx)} />
                <Button type="submit" variant="secondary" className="self-start">
                  {t(dict, "clients.save")}
                </Button>
              </form>
            ) : (
              <>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  {(
                    [
                      ["clients.phone", c.phone],
                      ["clients.email", c.email],
                      ["clients.address", c.address],
                      ["clients.building", c.building],
                      ["clients.floor", c.floor],
                      ["clients.vat", c.vatNumber],
                    ] as const
                  )
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-stone">{t(dict, k)}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                </dl>
                <p className="mt-3 text-xs text-stone">{t(dict, "clients.read_only")}</p>
              </>
            )}
          </Card>
        </section>
      </div>
    </>
  );
}
