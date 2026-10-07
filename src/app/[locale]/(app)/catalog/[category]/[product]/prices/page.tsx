import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/catalog/shared";
import { Button, Card, inputClass, PageHeader } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale, type MessageKey } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { setPriceAction } from "@/server/actions/catalog";
import { requirePrincipal } from "@/server/auth/request-context";
import { isAppError } from "@/server/errors";
import { getSofaPrices } from "@/server/usecases/catalog";

// Owner: change the price of every piece and set of one model. A change is a new dated row;
// the history below is never edited (ADR-016, ADR-028).

const ERRORS = ["invalid", "same_price", "forbidden", "not_found", "internal"] as const;

export default async function PricesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; category: string; product: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { locale: raw, category, product } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  if (category !== "sofa" && category !== "door") notFound();
  let data;
  try {
    data = getSofaPrices(ctx, product);
  } catch (e) {
    if (isAppError(e) && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const { ok, error } = await searchParams;
  const err = ERRORS.find((x) => x === error);
  const fmt = (minor: number | null) =>
    minor === null
      ? t(dict, "catalog.awaiting_short")
      : formatMoney(money(minor, data.currency), 2, locale);
  const date = (iso: string) => iso.slice(0, 16).replace("T", " ");
  const name = data.kind === "corner" ? `${data.name} — ${t(dict, "catalog.corner")}` : data.name;

  return (
    <>
      <Breadcrumb
        items={[
          { label: t(dict, "catalog.title"), href: `/${locale}/catalog` },
          {
            label: t(dict, category === "door" ? "catalog.door_category" : "catalog.sofa_category"),
            href: `/${locale}/catalog/${category}`,
          },
          { label: name, href: `/${locale}/catalog/${category}/${product}` },
          { label: t(dict, "catalog.prices_title") },
        ]}
      />
      <PageHeader
        title={`${t(dict, "catalog.prices_title")} — ${name}`}
        subtitle={t(dict, "catalog.prices_subtitle")}
      />
      {ok === "saved" && (
        <p
          role="status"
          className="flash-out mb-6 rounded-[var(--radius-card)] bg-moss/10 px-4 py-3 text-sm text-moss"
        >
          {t(dict, "catalog.price_saved")}
        </p>
      )}
      {err && (
        <p
          role="alert"
          className="mb-6 rounded-[var(--radius-card)] border border-rust/30 bg-rust/10 px-4 py-3 text-sm text-rust"
        >
          {t(dict, `catalog.price_error_${err}` as MessageKey)}
        </p>
      )}

      <div className="flex flex-col gap-4">
        {data.items.map((item) => (
          <Card
            key={item.id}
            className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between"
          >
            <div className="min-w-0">
              <p className="font-medium">{item.label[locale]}</p>
              <p className="text-xs text-stone">
                {item.code ? `${t(dict, "catalog.code")} ${item.code}` : t(dict, "catalog.set")}
              </p>
              <p className="mt-2 text-sm">
                {data.kind === "door" ? (
                  <strong>{fmt(item.priceMinor)}</strong>
                ) : data.leatherOnly ? (
                  <>
                    {t(dict, "catalog.leather")}: <strong>{fmt(item.leatherMinor)}</strong> ·{" "}
                    {t(dict, "catalog.leather_only_short")}
                  </>
                ) : (
                  <>
                    {t(dict, "catalog.fabric")}: <strong>{fmt(item.priceMinor)}</strong> ·{" "}
                    {t(dict, "catalog.leather")}: {fmt(item.leatherMinor)}
                  </>
                )}
              </p>
              {item.history.length > 0 && (
                <details className="mt-2 text-xs text-stone">
                  <summary className="cursor-pointer">
                    {t(dict, "catalog.price_history", { count: item.history.length })}
                  </summary>
                  <ul className="mt-2 flex flex-col gap-1">
                    {item.history.map((h) => (
                      <li key={h.validFrom}>
                        {date(h.validFrom)} — {fmt(h.amountMinor)} · {h.sourceRef}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            <form action={setPriceAction} className="flex items-end gap-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="slug" value={product} />
              <input type="hidden" name="category" value={category} />
              <input type="hidden" name="sellableId" value={item.id} />
              <label className="flex flex-col gap-1 text-xs text-stone">
                {t(dict, data.leatherOnly ? "catalog.new_price_leather" : "catalog.new_price")}
                <input
                  name="amount"
                  placeholder={t(dict, "offers.amount_hint")}
                  inputMode="decimal"
                  required
                  autoComplete="off"
                  aria-label={`${t(dict, data.leatherOnly ? "catalog.new_price_leather" : "catalog.new_price")} — ${item.label[locale]}`}
                  className={`${inputClass} w-32`}
                />
              </label>
              <Button type="submit">{t(dict, "catalog.save_price")}</Button>
            </form>
          </Card>
        ))}
      </div>
    </>
  );
}
