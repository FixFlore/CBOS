import { notFound } from "next/navigation";
import { Breadcrumb, PrototypeBanner, ProductTile } from "@/components/catalog/shared";
import { EmptyState } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { requirePrincipal } from "@/server/auth/request-context";
import { isAppError } from "@/server/errors";
import { listCatalogCategories, listCatalogCategory } from "@/server/usecases/prototype-catalog";

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ locale: string; category: string }>;
}) {
  const { locale: raw, category } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  let data;
  try {
    data = listCatalogCategory(ctx, category);
  } catch (e) {
    if (isAppError(e) && e.code === "not_found") notFound();
    throw e;
  }
  const categories = listCatalogCategories(ctx);
  const eur = (p: number) => formatMoney(money(p * 100, "EUR"), 2, locale);

  return (
    <>
      <Breadcrumb
        items={[
          { label: t(dict, "catalog.title"), href: `/${locale}/catalog` },
          { label: data.label[locale] },
        ]}
      />
      <h1 className="display mb-6 text-3xl">{data.label[locale]}</h1>
      <PrototypeBanner text={t(dict, "catalog.prototype_banner")} />

      <nav aria-label={t(dict, "catalog.all_categories")} className="mb-8 flex flex-wrap gap-2">
        {categories.map((c) => (
          <a
            key={c.key}
            href={`/${locale}/catalog/${c.key}`}
            aria-current={c.key === data.key ? "true" : undefined}
            className="min-h-10 border border-line px-4 py-2 text-xs tracking-wide text-stone hover:border-ink hover:text-ink aria-[current=true]:border-ink aria-[current=true]:text-ink"
          >
            {c.label[locale]}
          </a>
        ))}
      </nav>

      <p className="eyebrow mb-4">
        {t(dict, "catalog.products_count", { count: data.products.length })}
      </p>
      {data.products.length === 0 ? (
        <EmptyState title={t(dict, "catalog.empty")} />
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-3 2xl:grid-cols-4">
          {data.products.map((p) => (
            <li key={p.slug}>
              <ProductTile
                href={`/${locale}/catalog/${data.key}/${p.slug}`}
                assetId={p.coverAssetId}
                name={p.name}
              >
                <p className="mt-1 text-sm">
                  {p.priceEur !== null ? (
                    p.variantCount > 1 ? (
                      t(dict, "catalog.price_from", { price: eur(p.priceEur) })
                    ) : (
                      eur(p.priceEur)
                    )
                  ) : p.setPriceEur !== null ? (
                    t(dict, "catalog.set_price", {
                      set: p.set ?? "",
                      price: eur(p.setPriceEur),
                    })
                  ) : (
                    <span className="text-xs text-stone">{t(dict, "catalog.price_awaiting")}</span>
                  )}
                </p>
                <p className="mt-1 text-xs text-stone">
                  {p.code ? `${t(dict, "catalog.code")} ${p.code} · ` : ""}
                  {t(dict, "catalog.photos_count", { count: p.photos })}
                </p>
              </ProductTile>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
