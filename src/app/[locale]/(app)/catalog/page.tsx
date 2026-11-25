import { Breadcrumb, PrototypeBanner, ProductTile } from "@/components/catalog/shared";
import { EmptyState } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { requirePrincipal } from "@/server/auth/request-context";
import { listCategories } from "@/server/usecases/catalog";
import { listKitchenDesigns } from "@/server/usecases/kitchens";

export default async function CatalogPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const categories = listCategories(ctx);
  const kitchens3d = listKitchenDesigns(ctx)[0]?.slug ?? null; // the button opens it

  return (
    <>
      <Breadcrumb items={[{ label: t(dict, "catalog.title") }]} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="display text-3xl">{t(dict, "catalog.title")}</h1>
        <div className="flex flex-wrap gap-2">
          {kitchens3d && (
            <a
              href={`/${locale}/catalog/kitchen/${kitchens3d}`}
              className="inline-flex min-h-11 items-center bg-ink px-5 text-sm tracking-wide text-ivory hover:bg-bronze-dark"
            >
              {t(dict, "kitchens.button")}
            </a>
          )}
          <a
            href={`/${locale}/catalog/document`}
            className="inline-flex min-h-11 items-center border border-ink px-5 text-sm tracking-wide hover:bg-ink hover:text-ivory"
          >
            {t(dict, "catalog_doc.button")}
          </a>
        </div>
      </div>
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
