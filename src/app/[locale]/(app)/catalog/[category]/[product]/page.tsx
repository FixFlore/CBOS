import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import type { Sketch } from "@/components/catalog/dimension-sketch";
import { Gallery } from "@/components/catalog/gallery";
import { ProductPanel } from "@/components/catalog/product-panel";
import { SelectionProvider } from "@/components/catalog/selection-context";
import { Breadcrumb, PrototypeBanner, ProductTile } from "@/components/catalog/shared";
import type { SpinData } from "@/components/catalog/spin-viewer";
import type {
  PanelOfferTarget,
  PanelSetPrice,
  PanelUpholstery,
  PanelVariant,
} from "@/components/catalog/types";
import { SectionTitle } from "@/components/ui/primitives";
import {
  getDictionary,
  isLocale,
  t,
  type Dictionary,
  type Locale,
  type MessageKey,
} from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { isAppError } from "@/server/errors";
import { getSofaProduct } from "@/server/usecases/catalog";
import { listOffers } from "@/server/usecases/offers";
import { getCatalogProduct } from "@/server/usecases/prototype-catalog";
import { DoorView } from "./door-view";
import { KitchenConfigurator } from "@/components/catalog/kitchen-configurator";
import { findKitchenDesign } from "@/server/usecases/kitchens";

/** Everything the product page shows, from the database (sofas) or the prototype (others). */
type ViewModel = {
  categoryKey: string;
  categoryLabel: string;
  name: string;
  eyebrow: string;
  banner: string;
  photoIds: number[];
  colorPreviewId?: number | null;
  spins: SpinData[];
  variants: PanelVariant[];
  upholstery: PanelUpholstery[];
  otherOptions: { group: string; values: string[] }[];
  setPrice: PanelSetPrice | null;
  pieceAwaitingKey: MessageKey;
  details: string[];
  dims: { head: string[]; rows: { label: string; code: string | null; cells: string[] }[] } | null;
  notes: string[];
  source: string | null;
  related: { href: string; assetId: number | null; name: string }[];
  pricesHref: string | null; // owner: change prices
  leatherOnly: boolean; // sold only in leather: shown prices are leather prices
  m2PriceEur?: number; // dining custom size; never displayed
  chairs?: {
    name: string;
    code: string | null;
    price: string;
    priceEur: number;
    photoId: number | null;
    modelId: number | null;
  }[];
  chosenCoverId: number | null; // database products: the owner's cover (null = automatic)
};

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

const q = (v: number | null | undefined) => (v === null || v === undefined ? "?" : `${v} cm`);

function sketchLabel(
  dict: Dictionary,
  s: Sketch | null,
  w?: number | null,
  h?: number | null,
  d?: number | null,
) {
  return `${t(dict, "catalog.sketch")}: ${
    s?.kind === "corner"
      ? `${s.a} × ${s.b} cm`
      : `${t(dict, "catalog.width")} ${q(w)}, ${t(dict, "catalog.height")} ${q(h)}, ${t(dict, "catalog.depth")} ${q(d)}`
  }`;
}

function cornerSketch(text: string | null | undefined): Sketch | null {
  const corner = text?.match(/^(\d+)\s*x\s*(\d+)/);
  return corner ? { kind: "corner", a: Number(corner[1]), b: Number(corner[2]), h: null } : null;
}

/** Sofas and corners from the database (ADR-028). */
function sofaView(
  p: ReturnType<typeof getSofaProduct>,
  locale: Locale,
  dict: Dictionary,
  slug: string,
  isOwner: boolean,
): ViewModel {
  const fmt = (minor: number | null) =>
    minor === null ? null : formatMoney(money(minor, p.currency), 2, locale);
  const set = p.sets[0];
  return {
    categoryKey: "sofa",
    categoryLabel: t(dict, "catalog.sofa_category"),
    name: p.kind === "corner" ? `${p.name} — ${t(dict, "catalog.corner")}` : p.name,
    eyebrow: [t(dict, "catalog.sofa_category"), set ? set.label[locale] : null]
      .filter(Boolean)
      .join(" · "),
    banner: t(dict, "catalog.sofa_banner"),
    photoIds: p.photoIds,
    colorPreviewId: p.colorPreviewId,
    spins: p.spins.map((s) => ({ label: s.label[locale], frameIds: s.frameIds, cutout: s.cutout })),
    variants: p.pieces.map((x) => {
      const sketch: Sketch | null =
        x.widthCm !== null && x.heightCm !== null
          ? { kind: "straight", w: x.widthCm, h: x.heightCm, d: x.depthCm, style: p.drawing }
          : cornerSketch(x.dimensionsText);
      return {
        sellableId: x.id,
        label: x.label[locale],
        code: x.code,
        price: fmt(x.priceMinor),
        priceLeather: fmt(x.leatherMinor),
        dimsShort:
          x.widthCm !== null
            ? [x.widthCm, x.depthCm, x.heightCm].map((v) => v ?? "?").join(" × ") + " cm"
            : (x.dimensionsText ?? null),
        sketch,
        sketchLabel: sketchLabel(dict, sketch, x.widthCm, x.heightCm, x.depthCm),
        sketchPhotoId: x.sketchPhotoId,
      };
    }),
    upholstery: p.upholstery.map((x) => ({
      name: x.name[locale],
      collection: x.collection,
      kind: x.kind,
      type: x.type[locale],
      swatch: x.swatch,
      test: x.test,
    })),
    otherOptions: [],
    setPrice: set
      ? {
          sellableId: set.id,
          label: set.label[locale],
          totalLabel: set.label[locale],
          price: fmt(set.priceMinor),
          priceLeather: fmt(set.leatherMinor),
          note: t(dict, "catalog.vat_included"),
          awaiting: t(dict, "catalog.awaiting_short"),
          // One line per piece in the set (3+3+1 → three lines), in the pieces' display order.
          pieces: p.pieces.flatMap((x) =>
            Array.from(
              { length: set.components.find((c) => c.pieceId === x.id)?.qty ?? 0 },
              () => ({
                label: x.label[locale],
                price: fmt(x.priceMinor),
                priceLeather: fmt(x.leatherMinor),
              }),
            ),
          ),
        }
      : null,
    pieceAwaitingKey: "catalog.price_awaiting",
    details: p.details.map((d) => d[locale]),
    dims: {
      head: [
        t(dict, "catalog.piece"),
        t(dict, "catalog.code"),
        t(dict, "catalog.length"),
        t(dict, "catalog.depth"),
        t(dict, "catalog.height"),
      ],
      rows: p.pieces.map((x) => ({
        label: x.label[locale],
        code: x.code,
        cells:
          x.widthCm === null && x.dimensionsText
            ? [`${x.dimensionsText} cm (${t(dict, "catalog.dims_as_printed")})`]
            : [q(x.widthCm), q(x.depthCm), q(x.heightCm)],
      })),
    },
    notes: p.notes.map((n) => n[locale]),
    source: p.sourceRef,
    related: p.related.map((r) => ({
      href: `/${locale}/catalog/sofa/${r.slug}`,
      assetId: r.coverAssetId,
      name: r.name,
    })),
    pricesHref: isOwner ? `/${locale}/catalog/sofa/${slug}/prices` : null,
    leatherOnly: p.leatherOnly,
    chosenCoverId: p.chosenCoverId,
  };
}

/** Other categories: design prototype (photo folders + verified facts). */
function prototypeView(
  p: ReturnType<typeof getCatalogProduct>,
  locale: Locale,
  dict: Dictionary,
): ViewModel {
  const eur = (v: number) => formatMoney(money(v * 100, "EUR"), 2, locale);
  const facts = p.facts;
  const factVariants = facts?.variants ?? [];
  const sketchable = p.category.key === "armchair";
  return {
    categoryKey: p.category.key,
    categoryLabel: p.category.label[locale],
    name: p.name,
    eyebrow: [
      p.category.label[locale],
      facts?.set ? `${t(dict, "catalog.set")} ${facts.set}` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    banner: t(dict, "catalog.prototype_banner"),
    photoIds: p.photoIds,
    spins: p.spins.map((s) => ({ label: s.label[locale], frameIds: s.frameIds, cutout: s.cutout })),
    variants: (factVariants.length
      ? factVariants
      : [{ label: { sq: "", en: "" }, code: null }]
    ).map((v, i) => {
      const sketch: Sketch | null = !sketchable
        ? null
        : v.widthCm !== undefined && v.heightCm !== undefined
          ? {
              kind: "straight",
              w: v.widthCm,
              h: v.heightCm,
              d: v.depthCm ?? null,
              style: facts?.drawing,
            }
          : cornerSketch(v.dimensionsText);
      return {
        label: v.label[locale],
        code: v.code,
        price: v.priceEur !== undefined ? eur(v.priceEur) : null,
        priceEur: v.priceEur ?? null,
        priceLeather: null,
        dimsShort:
          v.widthCm !== undefined && v.heightCm !== undefined
            ? `${v.widthCm} × ${v.heightCm} cm`
            : (v.dimensionsText ?? null),
        sketch,
        sketchLabel: sketchLabel(dict, sketch, v.widthCm, v.heightCm, v.depthCm),
        photoId: p.variantPhotoIds[i] ?? null,
      };
    }),
    upholstery: p.upholstery.map((x) => ({
      name: x.name[locale],
      collection: x.collection,
      kind: x.kind,
      type: x.type[locale],
      swatch: x.swatch,
      test: x.test,
    })),
    otherOptions: (facts?.options ?? []).map((o) => ({
      group: o.group[locale],
      values: o.values.map((x) => x[locale]),
    })),
    setPrice:
      facts?.setPriceEur !== undefined
        ? {
            label: t(dict, "catalog.set_price_label", { set: facts.set ?? "" }),
            totalLabel: t(dict, "catalog.set_total", { set: facts.set ?? "" }),
            price: eur(facts.setPriceEur),
            priceLeather: null,
            note: t(dict, "catalog.vat_included_tag"),
            awaiting: t(dict, "catalog.awaiting_short"),
            pieces: factVariants
              .filter((v) => !v.alternative)
              .map((v) => ({
                label: v.label[locale],
                price: v.priceEur !== undefined ? eur(v.priceEur) : null,
                priceLeather: null,
              })),
          }
        : null,
    pieceAwaitingKey:
      facts?.setPriceEur !== undefined ? "catalog.piece_price_awaiting" : "catalog.price_awaiting",
    details: (facts?.details ?? []).map((d) => d[locale]),
    dims: factVariants.length
      ? {
          head: [
            t(dict, "catalog.piece"),
            t(dict, "catalog.code"),
            t(dict, "catalog.width"),
            t(dict, "catalog.height"),
            t(dict, "catalog.depth"),
          ],
          rows: factVariants.map((v) => ({
            label: v.label[locale],
            code: v.code,
            cells:
              v.widthCm === undefined && v.dimensionsText
                ? [`${v.dimensionsText} cm (${t(dict, "catalog.dims_as_printed")})`]
                : [q(v.widthCm), q(v.heightCm), q(v.depthCm)],
          })),
        }
      : null,
    notes: (facts?.notes ?? []).map((n) => n[locale]),
    source: facts?.source ?? null,
    related: p.related.map((r) => ({
      href: `/${locale}/catalog/${p.category.key}/${r.slug}`,
      assetId: r.coverAssetId,
      name: r.name,
    })),
    pricesHref: null,
    leatherOnly: false,
    m2PriceEur: facts?.m2PriceEur,
    chairs: p.chairs.map((c) => ({ ...c, price: eur(c.priceEur) })),
    chosenCoverId: null,
  };
}

export default async function ProductPage({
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
  const { ok, error } = await searchParams;
  // Owner: choose the cover among the product's photos (database categories only).
  const coverFor = (currentId: number | null) =>
    can(ctx, "products.edit")
      ? {
          locale,
          category,
          slug: product,
          currentId,
          setLabel: t(dict, "catalog.cover_set"),
          isLabel: t(dict, "catalog.cover_is"),
          autoLabel: t(dict, "catalog.cover_auto"),
        }
      : null;
  const flash =
    ok === "cover" ? (
      <p role="status" className="flash-out mb-4 text-sm text-moss">
        {t(dict, "catalog.cover_saved")}
      </p>
    ) : error === "cover" ? (
      <p role="alert" className="mb-4 text-sm text-rust">
        {t(dict, "catalog.cover_error")}
      </p>
    ) : null;
  if (category === "door")
    return (
      <>
        {flash}
        <DoorView ctx={ctx} locale={locale} slug={product} coverFor={coverFor} />
      </>
    );
  let vm: ViewModel;
  try {
    vm =
      category === "sofa"
        ? sofaView(
            getSofaProduct(ctx, product),
            locale,
            dict,
            product,
            can(ctx, "products.prices.edit"),
          )
        : prototypeView(getCatalogProduct(ctx, category, product), locale, dict);
  } catch (e) {
    if (isAppError(e) && e.code === "not_found") notFound();
    throw e;
  }
  // A kitchen with 3D renders: the configurator above its photos (catalogue only, 2026-11-25).
  const kitchen3d = category === "kitchen" ? findKitchenDesign(ctx, product) : null;
  // Sofas from the database can go straight into a draft offer the user may edit.
  const role = ctx.principal?.role;
  const offerTarget: PanelOfferTarget | null =
    category === "sofa" && can(ctx, "offers.edit")
      ? {
          locale,
          newOfferHref: `/${locale}/offers/cart`,
          cartHref: `/${locale}/offers/cart`,
          productName: vm.name,
          drafts: listOffers(ctx)
            .filter((o) => o.status === "draft" && (o.mine || role === "owner"))
            .map((o) => ({
              id: o.id,
              label: `${o.number ?? t(dict, "offers.draft_label", { id: o.id })} — ${o.clientName}`,
            })),
        }
      : null;

  return (
    <>
      <Breadcrumb
        items={[
          { label: t(dict, "catalog.title"), href: `/${locale}/catalog` },
          { label: vm.categoryLabel, href: `/${locale}/catalog/${vm.categoryKey}` },
          { label: vm.name },
        ]}
      />
      <PrototypeBanner text={vm.banner} />
      {flash}
      {kitchen3d && (
        <section className="mb-12">
          <h2 className="eyebrow mb-1">{t(dict, "kitchens.title")}</h2>
          <p className="mb-4 text-sm text-stone">{t(dict, "kitchens.banner")}</p>
          <KitchenConfigurator name={vm.name} views={kitchen3d.views} L={dict.kitchens} />
        </section>
      )}

      <SelectionProvider>
        <div
          className={
            vm.chairs?.length
              ? "grid gap-8 lg:grid-cols-[minmax(0,2.6fr)_minmax(19rem,1fr)] lg:gap-10"
              : "grid gap-8 lg:grid-cols-[minmax(0,1.9fr)_minmax(20rem,1fr)] lg:gap-12"
          }
        >
          <Gallery
            name={vm.name}
            photoIds={vm.photoIds}
            colorPreviewId={vm.colorPreviewId ?? null}
            spins={vm.spins}
            variants={vm.variants}
            upholstery={vm.upholstery}
            chairs={vm.chairs}
            cover={category === "sofa" ? coverFor(vm.chosenCoverId) : null}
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
              chairPrev: t(dict, "catalog.chair_prev"),
              chairNext: t(dict, "catalog.chair_next"),
            }}
          />

          <aside className="flex flex-col">
            <p className="eyebrow mb-2">{vm.eyebrow}</p>
            <h1 className="mb-4 font-[family-name:var(--font-sans)] text-2xl leading-snug">
              {vm.name}
            </h1>
            {vm.pricesHref && (
              <a href={vm.pricesHref} className="mb-4 self-start text-xs underline">
                {t(dict, "catalog.change_prices")}
              </a>
            )}
            <ProductPanel
              variants={vm.variants}
              upholstery={vm.upholstery}
              otherOptions={vm.otherOptions}
              setPrice={vm.setPrice}
              chairs={vm.chairs}
              locale={locale}
              customSize={vm.m2PriceEur ? { eurPerM2: vm.m2PriceEur, locale } : null}
              offerTarget={offerTarget}
              labels={{
                code: t(dict, "catalog.code"),
                stepSize: t(dict, "catalog.step_size"),
                stepMaterial: t(dict, "catalog.step_material"),
                stepOther: t(dict, "catalog.step_options"),
                chairs: t(dict, "catalog.step_chairs"),
                tableOnly: t(dict, "catalog.table_only"),
                noChairPhoto: t(dict, "catalog.no_chair_photo"),
                chooseChair: t(dict, "catalog.choose_chair"),
                oneChair: t(dict, "catalog.one_chair"),
                setChairs: t(dict, "catalog.set_chairs"),
                tableWithChairs: t(dict, "catalog.table_with_chairs"),
                customSize: t(dict, "catalog.custom_size"),
                length: t(dict, "catalog.custom_length"),
                width: t(dict, "catalog.custom_width"),
                customHint: t(dict, "catalog.custom_hint"),
                otherPricesUnknown: t(dict, "catalog.options_prices_unknown"),
                options: t(dict, "catalog.options_count"),
                fabric: t(dict, "catalog.fabric"),
                leather: t(dict, "catalog.leather"),
                fabricPrice: t(dict, "catalog.fabric_price"),
                leatherPrice: t(
                  dict,
                  vm.leatherOnly
                    ? "catalog.leather_only"
                    : vm.categoryKey === "sofa"
                      ? "catalog.leather_price_rule"
                      : "catalog.leather_price",
                ),
                testNote: t(dict, "catalog.swatch_test_note"),
                testBadge: t(dict, "catalog.swatch_test_badge"),
                loadMore: t(dict, "catalog.load_more"),
                summary: t(dict, "catalog.summary"),
                change: t(dict, "catalog.change"),
                priceAwaiting: t(dict, vm.pieceAwaitingKey),
                vatNote: t(dict, "catalog.vat_note"),
                quantity: t(dict, "catalog.quantity"),
                decrease: t(dict, "catalog.decrease"),
                increase: t(dict, "catalog.increase"),
                addToOffer: t(dict, "catalog.add_to_offer"),
                addToOfferSoon: t(dict, "catalog.add_to_offer_soon"),
                addSet: t(dict, "catalog.add_set_to_offer"),
                chooseOffer: t(dict, "catalog.choose_offer"),
                noDrafts: t(dict, "catalog.no_draft_offers"),
                newOffer: t(dict, "catalog.new_offer"),
                cartOption: t(dict, "catalog.cart_option"),
                addedToCart: t(dict, "catalog.added_to_cart"),
                goToCart: t(dict, "catalog.go_to_cart"),
              }}
            />
          </aside>
        </div>
      </SelectionProvider>

      <div className="mt-14 border-t border-line lg:max-w-4xl">
        <InfoSection title={t(dict, "catalog.details").toUpperCase()} open>
          {vm.details.length ? (
            <ul className="flex list-disc flex-col gap-2 pl-5">
              {vm.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          ) : (
            <p className="text-stone">{t(dict, "catalog.details_awaiting")}</p>
          )}
        </InfoSection>

        <InfoSection title={t(dict, "catalog.dimensions").toUpperCase()}>
          {vm.dims ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[28rem] text-left">
                <thead className="text-xs text-stone">
                  <tr>
                    {vm.dims.head.map((h) => (
                      <th key={h} className="py-2 font-normal">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {vm.dims.rows.map((r) => (
                    <tr key={`${r.label}-${r.code}`} className="border-t border-line">
                      <td className="py-2">{r.label}</td>
                      <td className="py-2">{r.code ?? "—"}</td>
                      {r.cells.map((c, i) => (
                        <td key={i} colSpan={r.cells.length === 1 ? 3 : 1} className="py-2">
                          {c}
                        </td>
                      ))}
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

        {vm.upholstery.length > 0 && (
          <InfoSection title={t(dict, "catalog.materials_section").toUpperCase()}>
            <p>{t(dict, "catalog.materials_rule")}</p>
          </InfoSection>
        )}

        {vm.notes.length > 0 && (
          <InfoSection title={t(dict, "catalog.notes").toUpperCase()} open>
            <ul className="flex flex-col gap-1 border-l-2 border-amber pl-4">
              {vm.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </InfoSection>
        )}

        {vm.source && (
          <InfoSection title={t(dict, "catalog.source").toUpperCase()}>
            <p className="text-stone">{vm.source}</p>
          </InfoSection>
        )}
      </div>

      {vm.related.length > 0 && (
        <section className="mt-16">
          <SectionTitle>{t(dict, "catalog.related")}</SectionTitle>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
            {vm.related.map((r) => (
              <li key={r.href}>
                <ProductTile href={r.href} assetId={r.assetId} name={r.name} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
