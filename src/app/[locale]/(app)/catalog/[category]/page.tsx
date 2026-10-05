import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Breadcrumb, PrototypeBanner, ProductTile } from "@/components/catalog/shared";
import { EmptyState } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { requirePrincipal } from "@/server/auth/request-context";
import { isAppError } from "@/server/errors";
import { listCategories, listSofaCatalog } from "@/server/usecases/catalog";
import { listDoorCatalog } from "@/server/usecases/doors";
import { listCatalogCategory } from "@/server/usecases/prototype-catalog";

type Tile = {
  slug: string;
  name: string;
  coverAssetId: number | null;
  price: ReactNode;
  meta: string;
  tall?: boolean; // doors: tall door-only cover → shown whole
};

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ locale: string; category: string }>;
}) {
  const { locale: raw, category } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const categories = listCategories(ctx);
  const current = categories.find((c) => c.key === category);
  if (!current) notFound();
  const awaiting = <span className="text-xs text-stone">{t(dict, "catalog.price_awaiting")}</span>;
  const photos = (n: number) => t(dict, "catalog.photos_count", { count: n });

  let tiles: Tile[];
  let banner: string;
  if (category === "sofa") {
    // Real catalog from the database (ADR-028).
    banner = t(dict, "catalog.sofa_banner");
    tiles = listSofaCatalog(ctx).map((p) => {
      const fmt = (minor: number) => formatMoney(money(minor, p.currency), 2, locale);
      return {
        slug: p.slug,
        name: p.kind === "corner" ? `${p.name} — ${t(dict, "catalog.corner")}` : p.name,
        coverAssetId: p.coverAssetId,
        price:
          p.setPriceMinor !== null && p.setLabel
            ? `${p.setLabel[locale]}: ${fmt(p.setPriceMinor)}${p.leatherOnly ? ` (${t(dict, "catalog.leather").toLowerCase()})` : ""}`
            : p.priceFromMinor !== null
              ? t(dict, "catalog.price_from", { price: fmt(p.priceFromMinor) })
              : awaiting,
        meta: [
          p.code
            ? `${t(dict, "catalog.code")} ${p.code}`
            : t(dict, "catalog.pieces_count", { count: p.pieces }),
          photos(p.photos),
        ].join(" · "),
      };
    });
  } else if (category === "door") {
    // Doors from the database (ADR-030).
    banner = t(dict, "catalog.door_banner");
    // Temporary (owner, 2026-10-05): doors with the new ambient photos (more than one photo)
    // first, while covers are being chosen; then back to name order (remove this sort).
    tiles = listDoorCatalog(ctx)
      .sort((a, b) => Number(b.photos > 1) - Number(a.photos > 1))
      .map((p) => ({
        slug: p.slug,
        name: p.name,
        coverAssetId: p.coverAssetId,
        tall: p.coverTall,
        price:
          p.priceMinor !== null
            ? formatMoney(money(p.priceMinor, p.currency), 2, locale)
            : awaiting,
        meta: [
          p.code ? `${t(dict, "catalog.code")} ${p.code}` : null,
          p.widthCm ? `${p.widthCm} × ${p.heightCm} cm` : null,
        ]
          .filter(Boolean)
          .join(" · "),
      }));
  } else {
    banner = t(dict, "catalog.prototype_banner");
    let data;
    try {
      data = listCatalogCategory(ctx, category);
    } catch (e) {
      if (isAppError(e) && e.code === "not_found") notFound();
      throw e;
    }
    const eur = (p: number) => formatMoney(money(p * 100, "EUR"), 2, locale);
    tiles = data.products.map((p) => ({
      slug: p.slug,
      name: p.name,
      coverAssetId: p.coverAssetId,
      price:
        p.priceEur !== null
          ? p.variantCount > 1
            ? t(dict, "catalog.price_from", { price: eur(p.priceEur) })
            : eur(p.priceEur)
          : p.setPriceEur !== null
            ? t(dict, "catalog.set_price", { set: p.set ?? "", price: eur(p.setPriceEur) })
            : awaiting,
      meta: [p.code ? `${t(dict, "catalog.code")} ${p.code}` : null, photos(p.photos)]
        .filter(Boolean)
        .join(" · "),
    }));
  }

  return (
    <>
      <Breadcrumb
        items={[
          { label: t(dict, "catalog.title"), href: `/${locale}/catalog` },
          { label: current.label[locale] },
        ]}
      />
      <h1 className="display mb-6 text-3xl">{current.label[locale]}</h1>
      <PrototypeBanner text={banner} />

      <nav aria-label={t(dict, "catalog.all_categories")} className="mb-8 flex flex-wrap gap-2">
        {categories.map((c) => (
          <a
            key={c.key}
            href={`/${locale}/catalog/${c.key}`}
            aria-current={c.key === category ? "true" : undefined}
            className="min-h-10 border border-line px-4 py-2 text-xs tracking-wide text-stone hover:border-ink hover:text-ink aria-[current=true]:border-ink aria-[current=true]:text-ink"
          >
            {c.label[locale]}
          </a>
        ))}
      </nav>

      <p className="eyebrow mb-4">{t(dict, "catalog.products_count", { count: tiles.length })}</p>
      {tiles.length === 0 ? (
        <EmptyState title={t(dict, "catalog.empty")} />
      ) : (
        <ul
          className={
            category === "door"
              ? "grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
              : "grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-3 2xl:grid-cols-4"
          }
        >
          {tiles.map((p) => (
            <li key={p.slug}>
              <ProductTile
                href={`/${locale}/catalog/${category}/${p.slug}`}
                assetId={p.coverAssetId}
                name={p.name}
                portrait={category === "door"}
                fit={p.tall ? "contain" : "cover"}
              >
                <p className="mt-1 text-sm">{p.price}</p>
                <p className="mt-1 text-xs text-stone">{p.meta}</p>
              </ProductTile>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
