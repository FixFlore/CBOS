import { notFound } from "next/navigation";
import { Gallery } from "@/components/catalog/gallery";
import type { Sketch } from "@/components/catalog/dimension-sketch";
import { ProductPanel, type PanelVariant } from "@/components/catalog/product-panel";
import { Breadcrumb, PrototypeBanner, ProductTile } from "@/components/catalog/shared";
import { Button, SectionTitle } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { requirePrincipal } from "@/server/auth/request-context";
import { isAppError } from "@/server/errors";
import { getCatalogProduct } from "@/server/usecases/prototype-catalog";

export default async function ProductPage({
  params,
}: {
  params: Promise<{ locale: string; category: string; product: string }>;
}) {
  const { locale: raw, category, product } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  let p;
  try {
    p = getCatalogProduct(ctx, category, product);
  } catch (e) {
    if (isAppError(e) && e.code === "not_found") notFound();
    throw e;
  }
  const eur = (v: number) => formatMoney(money(v * 100, "EUR"), 2, locale);
  const cm = (v: number) => `${v} cm`;
  const facts = p.facts;
  const sketchable = p.category.key === "sofa" || p.category.key === "armchair";
  const q = (v: number | undefined) => (v === undefined ? "?" : cm(v));

  const variants: PanelVariant[] = (
    facts?.variants ?? [{ label: { sq: "", en: "" }, code: null }]
  ).map((v) => {
    const dims = [
      v.widthCm !== undefined && { label: t(dict, "catalog.width"), value: cm(v.widthCm) },
      v.heightCm !== undefined && { label: t(dict, "catalog.height"), value: cm(v.heightCm) },
      v.depthCm !== undefined && { label: t(dict, "catalog.depth"), value: cm(v.depthCm) },
    ].filter((d): d is { label: string; value: string } => !!d);
    if (!dims.length && v.dimensionsText) dims.push({ label: "cm", value: v.dimensionsText });
    const corner = v.dimensionsText?.match(/^(\d+)\s*x\s*(\d+)$/);
    const sketch: Sketch | null = !sketchable
      ? null
      : v.widthCm !== undefined && v.heightCm !== undefined
        ? { kind: "straight", w: v.widthCm, h: v.heightCm, d: v.depthCm ?? null }
        : corner
          ? { kind: "corner", a: Number(corner[1]), b: Number(corner[2]), h: v.heightCm ?? null }
          : null;
    return {
      label: v.label[locale],
      code: v.code,
      price: v.priceEur !== undefined ? eur(v.priceEur) : null,
      dims,
      dimsNote: v.dimensionsText && !v.widthCm ? t(dict, "catalog.dims_as_printed") : null,
      sketch,
      sketchLabel: `${t(dict, "catalog.sketch")}: ${
        sketch?.kind === "corner"
          ? `${sketch.a} × ${sketch.b} cm`
          : `${t(dict, "catalog.width")} ${q(v.widthCm)}, ${t(dict, "catalog.height")} ${q(v.heightCm)}, ${t(dict, "catalog.depth")} ${q(v.depthCm)}`
      }`,
    };
  });

  return (
    <>
      <Breadcrumb
        items={[
          { label: t(dict, "catalog.title"), href: `/${locale}/catalog` },
          { label: p.category.label[locale], href: `/${locale}/catalog/${p.category.key}` },
          { label: p.name },
        ]}
      />
      <PrototypeBanner text={t(dict, "catalog.prototype_banner")} />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Gallery
          photoIds={p.photoIds}
          name={p.name}
          labels={{ gallery: t(dict, "catalog.gallery"), photo: t(dict, "catalog.photo") }}
        />

        <aside className="flex flex-col gap-8 lg:sticky lg:top-8 lg:self-start">
          <div>
            <p className="eyebrow mb-2">
              {p.category.label[locale]}
              {facts?.set ? ` · ${t(dict, "catalog.set")} ${facts.set}` : ""}
            </p>
            <h1 className="display text-3xl">{p.name}</h1>
          </div>

          <ProductPanel
            variants={variants}
            labels={{
              code: t(dict, "catalog.code"),
              stepVariant: t(dict, "catalog.step_variant"),
              dimensions: t(dict, "catalog.dimensions"),
              dimsAwaiting: t(dict, "catalog.dims_awaiting"),
              priceAwaiting: t(dict, "catalog.price_awaiting"),
              vatNote: t(dict, "catalog.vat_note"),
              sketchNote: t(dict, "catalog.sketch_note"),
            }}
          />

          <div>
            <p className="eyebrow mb-3">{t(dict, "catalog.step_options")}</p>
            {facts?.options?.length ? (
              <div className="flex flex-col gap-4">
                {facts.options.map((o) => (
                  <div key={o.group.en}>
                    <p className="mb-2 text-sm">{o.group[locale]}</p>
                    <ul className="flex flex-wrap gap-2">
                      {o.values.map((v) => (
                        <li key={v.en} className="border border-line bg-paper px-3 py-1.5 text-xs">
                          {v[locale]}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <p className="text-xs text-stone">{t(dict, "catalog.options_prices_unknown")}</p>
              </div>
            ) : (
              <p className="text-sm text-stone">{t(dict, "catalog.options_awaiting")}</p>
            )}
          </div>

          <div>
            <Button type="button" disabled className="w-full">
              {t(dict, "catalog.add_to_offer")}
            </Button>
            <p className="mt-2 text-center text-xs text-stone">
              {t(dict, "catalog.add_to_offer_soon")}
            </p>
          </div>

          {facts?.notes?.length ? (
            <div className="border-l-2 border-amber bg-amber/10 px-4 py-3">
              <p className="eyebrow mb-2 !text-amber">{t(dict, "catalog.notes")}</p>
              <ul className="flex flex-col gap-1 text-sm">
                {facts.notes.map((n) => (
                  <li key={n.en}>{n[locale]}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </aside>
      </div>

      <section className="mt-16 grid gap-10 border-t border-line pt-10 lg:grid-cols-2">
        <div>
          <SectionTitle>{t(dict, "catalog.details")}</SectionTitle>
          {facts?.details?.length ? (
            <ul className="flex list-disc flex-col gap-2 pl-5 text-sm">
              {facts.details.map((d) => (
                <li key={d.en}>{d[locale]}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-stone">{t(dict, "catalog.details_awaiting")}</p>
          )}
        </div>
        {facts && (
          <div>
            <SectionTitle>{t(dict, "catalog.source")}</SectionTitle>
            <p className="text-sm text-stone">{facts.source}</p>
          </div>
        )}
      </section>

      {p.related.length > 0 && (
        <section className="mt-16">
          <SectionTitle>{t(dict, "catalog.related")}</SectionTitle>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
            {p.related.map((r) => (
              <li key={r.slug}>
                <ProductTile
                  href={`/${locale}/catalog/${p.category.key}/${r.slug}`}
                  assetId={r.coverAssetId}
                  name={r.name}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
