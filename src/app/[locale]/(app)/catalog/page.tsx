import { Breadcrumb, PrototypeBanner, ProductTile } from "@/components/catalog/shared";
import { EmptyState } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { requirePrincipal } from "@/server/auth/request-context";
import { listCatalogCategories } from "@/server/usecases/prototype-catalog";

export default async function CatalogPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const categories = listCatalogCategories(ctx);

  return (
    <>
      <Breadcrumb items={[{ label: t(dict, "catalog.title") }]} />
      <h1 className="display mb-6 text-3xl">{t(dict, "catalog.title")}</h1>
      <PrototypeBanner text={t(dict, "catalog.prototype_banner")} />
      {categories.length === 0 ? (
        <EmptyState title={t(dict, "catalog.empty")} />
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-3 2xl:grid-cols-4">
          {categories.map((c) => (
            <li key={c.key}>
              <ProductTile
                href={`/${locale}/catalog/${c.key}`}
                assetId={c.coverAssetId}
                name={c.label[locale]}
              >
                <p className="mt-1 text-xs text-stone">
                  {t(dict, "catalog.products_count", { count: c.products })}
                </p>
              </ProductTile>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
