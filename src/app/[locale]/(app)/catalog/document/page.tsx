import { Breadcrumb } from "@/components/catalog/shared";
import { AssetThumb } from "@/components/ui/asset-thumb";
import { Button } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { listCategories, listSofaCatalog } from "@/server/usecases/catalog";
import { listDoorCatalog } from "@/server/usecases/doors";
import { listCatalogCategory } from "@/server/usecases/prototype-catalog";

// Staff catalog document (owner, 2026-10-20): pick products → printable A4 catalog, with or
// without prices. Nothing is stored; the selection travels in the URL (category/slug only).

export default async function CatalogDocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const { error } = await searchParams;
  const showPrices = can(ctx, "products.prices.view");

  const groups = listCategories(ctx).map((c) => ({
    key: c.key,
    label: c.label[locale],
    products:
      c.key === "sofa"
        ? listSofaCatalog(ctx).map((p) => ({
            slug: p.slug,
            name: p.kind === "corner" ? `${p.name} — ${t(dict, "catalog.corner")}` : p.name,
            coverAssetId: p.coverAssetId,
          }))
        : c.key === "door"
          ? listDoorCatalog(ctx).map((p) => ({
              slug: p.slug,
              name: p.name,
              coverAssetId: p.coverAssetId,
            }))
          : listCatalogCategory(ctx, c.key).products.map((p) => ({
              slug: p.slug,
              name: p.name,
              coverAssetId: p.coverAssetId,
            })),
  }));

  return (
    <>
      <Breadcrumb
        items={[
          { label: t(dict, "catalog.title"), href: `/${locale}/catalog` },
          { label: t(dict, "catalog_doc.title") },
        ]}
      />
      <h1 className="display mb-3 text-3xl">{t(dict, "catalog_doc.title")}</h1>
      <p className="mb-6 max-w-2xl text-sm text-stone">{t(dict, "catalog_doc.intro")}</p>
      {error === "none" && (
        <p role="alert" className="mb-4 text-sm text-rust">
          {t(dict, "catalog_doc.none_selected")}
        </p>
      )}

      <form method="get" action={`/${locale}/catalog-print`}>
        {groups.map((g) => (
          <fieldset key={g.key} className="mb-8">
            <legend className="eyebrow mb-3">
              {g.label} · {t(dict, "catalog.products_count", { count: g.products.length })}
            </legend>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
              {g.products.map((p) => (
                <li key={p.slug}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 border border-line bg-paper p-2 has-[:checked]:border-ink has-[:checked]:bg-sand/60">
                    <input
                      type="checkbox"
                      name="p"
                      value={`${g.key}/${p.slug}`}
                      className="h-5 w-5 shrink-0 accent-ink"
                    />
                    <span className="h-12 w-16 shrink-0 overflow-hidden bg-sand">
                      {p.coverAssetId !== null && (
                        <AssetThumb assetId={p.coverAssetId} alt="" className="object-cover" />
                      )}
                    </span>
                    <span className="text-sm leading-tight">{p.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ))}

        <div className="sticky bottom-0 flex flex-wrap items-center gap-6 border-t border-line bg-paper py-4">
          {showPrices && (
            <fieldset className="flex gap-6 text-sm">
              <label className="flex min-h-11 items-center gap-2">
                <input type="radio" name="prices" value="1" defaultChecked className="h-5 w-5" />
                {t(dict, "catalog_doc.with_prices")}
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input type="radio" name="prices" value="0" className="h-5 w-5" />
                {t(dict, "catalog_doc.without_prices")}
              </label>
            </fieldset>
          )}
          <Button type="submit">{t(dict, "catalog_doc.create")}</Button>
        </div>
      </form>
    </>
  );
}
