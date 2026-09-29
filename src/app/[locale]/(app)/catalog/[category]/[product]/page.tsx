import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import type { Sketch } from "@/components/catalog/dimension-sketch";
import { Gallery } from "@/components/catalog/gallery";
import { ProductPanel } from "@/components/catalog/product-panel";
import { SelectionProvider } from "@/components/catalog/selection-context";
import { Breadcrumb, PrototypeBanner, ProductTile } from "@/components/catalog/shared";
import type { PanelVariant } from "@/components/catalog/types";
import { SectionTitle } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { requirePrincipal } from "@/server/auth/request-context";
import { isAppError } from "@/server/errors";
import { getCatalogProduct } from "@/server/usecases/prototype-catalog";

/** CB2-style info section below the product ("DETAILS", "DIMENSIONS", …). */
function InfoSection({
  title,
  open,
  children,
}: {
  title: string;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group border-b border-line">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-sm tracking-[0.2em] [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden className="text-lg">
          <span className="group-open:hidden">+</span>
          <span className="hidden group-open:inline">—</span>
        </span>
      </summary>
      <div className="pb-6 text-sm">{children}</div>
    </details>
  );
}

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
  const q = (v: number | undefined) => (v === undefined ? "?" : cm(v));
  const facts = p.facts;
  const sketchable = p.category.key === "sofa" || p.category.key === "armchair";
  const factVariants = facts?.variants ?? [];

  const variants: PanelVariant[] = (
    factVariants.length ? factVariants : [{ label: { sq: "", en: "" }, code: null }]
  ).map((v) => {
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
      dimsShort:
        v.widthCm !== undefined && v.heightCm !== undefined
          ? `${v.widthCm} × ${v.heightCm} cm`
          : (v.dimensionsText ?? null),
      sketch,
      sketchLabel: `${t(dict, "catalog.sketch")}: ${
        sketch?.kind === "corner"
          ? `${sketch.a} × ${sketch.b} cm`
          : `${t(dict, "catalog.width")} ${q(v.widthCm)}, ${t(dict, "catalog.height")} ${q(v.heightCm)}, ${t(dict, "catalog.depth")} ${q(v.depthCm)}`
      }`,
    };
  });

  const upholstery = p.upholstery.map((x) => ({
    name: x.name[locale],
    collection: x.collection,
    kind: x.kind,
    type: x.type[locale],
    swatch: x.swatch,
    test: x.test,
  }));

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

      <SelectionProvider>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.9fr)_minmax(20rem,1fr)] lg:gap-12">
          <Gallery
            name={p.name}
            photoIds={p.photoIds}
            spins={p.spins.map((s) => ({
              label: s.label[locale],
              frameIds: s.frameIds,
              cutout: s.cutout,
            }))}
            variants={variants}
            upholstery={upholstery}
            labels={{
              gallery: t(dict, "catalog.gallery"),
              photo: t(dict, "catalog.photo"),
              dims: t(dict, "catalog.dimensions"),
              spin: t(dict, "catalog.spin_title"),
              sketchNote: t(dict, "catalog.sketch_note"),
              spinHint: t(dict, "catalog.spin_hint"),
              spinRotate: t(dict, "catalog.spin_rotate"),
              spinLeft: t(dict, "catalog.spin_left"),
              spinRight: t(dict, "catalog.spin_right"),
              colorPreview: t(dict, "catalog.color_preview"),
            }}
          />

          <aside className="flex flex-col">
            <p className="eyebrow mb-2">
              {p.category.label[locale]}
              {facts?.set ? ` · ${t(dict, "catalog.set")} ${facts.set}` : ""}
            </p>
            <h1 className="mb-4 font-[family-name:var(--font-sans)] text-2xl leading-snug">
              {p.name}
            </h1>
            <ProductPanel
              variants={variants}
              upholstery={upholstery}
              otherOptions={(facts?.options ?? []).map((o) => ({
                group: o.group[locale],
                values: o.values.map((x) => x[locale]),
              }))}
              setPrice={
                facts?.setPriceEur !== undefined
                  ? {
                      label: t(dict, "catalog.set_price_label", { set: facts.set ?? "" }),
                      totalLabel: t(dict, "catalog.set_total", { set: facts.set ?? "" }),
                      price: eur(facts.setPriceEur),
                      note: t(dict, "catalog.vat_included_tag"),
                      awaiting: t(dict, "catalog.awaiting_short"),
                      pieces: factVariants.map((v) => ({
                        label: v.label[locale],
                        price: v.priceEur !== undefined ? eur(v.priceEur) : null,
                      })),
                    }
                  : null
              }
              labels={{
                code: t(dict, "catalog.code"),
                stepSize: t(dict, "catalog.step_size"),
                stepMaterial: t(dict, "catalog.step_material"),
                stepOther: t(dict, "catalog.step_options"),
                otherPricesUnknown: t(dict, "catalog.options_prices_unknown"),
                options: t(dict, "catalog.options_count"),
                fabric: t(dict, "catalog.fabric"),
                leather: t(dict, "catalog.leather"),
                fabricPrice: t(dict, "catalog.fabric_price"),
                leatherPrice: t(dict, "catalog.leather_price"),
                testNote: t(dict, "catalog.swatch_test_note"),
                testBadge: t(dict, "catalog.swatch_test_badge"),
                loadMore: t(dict, "catalog.load_more"),
                summary: t(dict, "catalog.summary"),
                change: t(dict, "catalog.change"),
                priceAwaiting: t(
                  dict,
                  facts?.setPriceEur !== undefined
                    ? "catalog.piece_price_awaiting"
                    : "catalog.price_awaiting",
                ),
                vatNote: t(dict, "catalog.vat_note"),
                quantity: t(dict, "catalog.quantity"),
                decrease: t(dict, "catalog.decrease"),
                increase: t(dict, "catalog.increase"),
                addToOffer: t(dict, "catalog.add_to_offer"),
                addToOfferSoon: t(dict, "catalog.add_to_offer_soon"),
              }}
            />
          </aside>
        </div>
      </SelectionProvider>

      <div className="mt-14 border-t border-line lg:max-w-4xl">
        <InfoSection title={t(dict, "catalog.details").toUpperCase()} open>
          {facts?.details?.length ? (
            <ul className="flex list-disc flex-col gap-2 pl-5">
              {facts.details.map((d) => (
                <li key={d.en}>{d[locale]}</li>
              ))}
            </ul>
          ) : (
            <p className="text-stone">{t(dict, "catalog.details_awaiting")}</p>
          )}
        </InfoSection>

        <InfoSection title={t(dict, "catalog.dimensions").toUpperCase()}>
          {factVariants.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[28rem] text-left">
                <thead className="text-xs text-stone">
                  <tr>
                    <th className="py-2 font-normal">{t(dict, "catalog.piece")}</th>
                    <th className="py-2 font-normal">{t(dict, "catalog.code")}</th>
                    <th className="py-2 font-normal">{t(dict, "catalog.width")}</th>
                    <th className="py-2 font-normal">{t(dict, "catalog.height")}</th>
                    <th className="py-2 font-normal">{t(dict, "catalog.depth")}</th>
                  </tr>
                </thead>
                <tbody>
                  {factVariants.map((v) => (
                    <tr key={v.label.en} className="border-t border-line">
                      <td className="py-2">{v.label[locale]}</td>
                      <td className="py-2">{v.code ?? "—"}</td>
                      {v.widthCm === undefined && v.dimensionsText ? (
                        <td colSpan={3} className="py-2">
                          {v.dimensionsText} cm{" "}
                          <span className="text-xs text-stone">
                            ({t(dict, "catalog.dims_as_printed")})
                          </span>
                        </td>
                      ) : (
                        <>
                          <td className="py-2">{q(v.widthCm)}</td>
                          <td className="py-2">{q(v.heightCm)}</td>
                          <td className="py-2">{q(v.depthCm)}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-stone">{t(dict, "catalog.dims_unknown_note")}</p>
            </div>
          ) : (
            <p className="text-stone">{t(dict, "catalog.dims_awaiting")}</p>
          )}
        </InfoSection>

        {upholstery.length > 0 && (
          <InfoSection title={t(dict, "catalog.materials_section").toUpperCase()}>
            <p>{t(dict, "catalog.materials_rule")}</p>
          </InfoSection>
        )}

        {facts?.notes?.length ? (
          <InfoSection title={t(dict, "catalog.notes").toUpperCase()} open>
            <ul className="flex flex-col gap-1 border-l-2 border-amber pl-4">
              {facts.notes.map((n) => (
                <li key={n.en}>{n[locale]}</li>
              ))}
            </ul>
          </InfoSection>
        ) : null}

        {facts && (
          <InfoSection title={t(dict, "catalog.source").toUpperCase()}>
            <p className="text-stone">{facts.source}</p>
          </InfoSection>
        )}
      </div>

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
