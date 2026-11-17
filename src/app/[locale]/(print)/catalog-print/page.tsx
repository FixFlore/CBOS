import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DimensionSketch, type Sketch } from "@/components/catalog/dimension-sketch";
import { PrintButton } from "@/components/offers/print-button";
import { AssetThumb } from "@/components/ui/asset-thumb";
import { getDictionary, isLocale, t, type Dictionary, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { getBrand } from "@/server/usecases/company";
import type { Context } from "@/server/context";
import { isAppError } from "@/server/errors";
import { catalogDocumentCompany, getSofaProduct, listCategories } from "@/server/usecases/catalog";
import { getDoorProduct } from "@/server/usecases/doors";
import { contentInsets } from "@/server/usecases/media/library";
import { getCatalogProduct } from "@/server/usecases/prototype-catalog";

// Staff catalog document in the owner's design ("Katalog koncept", Illustrator, 2026-10-20):
// cover (photo + logo), contents per category, then two pages per product — the photo edge to
// edge, then the product: cut-out of the largest piece with its drawing, the armchair (smallest
// piece) with an outline, details and notes bottom left, pieces and prices bottom right.
// Internal: staff notes are included. Ctrl+P → Save as PDF, or "Download PDF" (ADR-033).
// ponytail: the contents page fits ~45 products; split it when catalogs grow larger.

const TZ = "Europe/Belgrade";
const MAX_ITEMS = 120;

type Row = {
  label: string;
  code: string | null;
  dims: string | null;
  price: string | null;
  leather: string | null;
};
/** A picture on the product page (cut-out or photo, always shown whole) + optional drawing. */
type Visual = { assetId: number | null; sketch: Sketch | null };
type Entry = {
  key: string;
  categoryKey: string;
  name: string;
  photoId: number | null;
  overview: number | null; // the whole model (cut-out or photo), when pieces have no own cut-out
  pieces: Visual[]; // every different piece, largest first (a 3+3+1 set shows 3-seat + armchair)
  details: string[];
  options: { group: string; values: string[] }[];
  rows: Row[];
  set: { label: string; price: string | null; leather: string | null } | null;
  hasLeather: boolean;
  notes: string[];
};

const cm = (...v: (number | null | undefined)[]) =>
  v.every((x) => x === null || x === undefined) ? null : `${v.map((x) => x ?? "?").join(" × ")} cm`;

function entryOf(
  ctx: Context,
  locale: Locale,
  dict: Dictionary,
  category: string,
  slug: string,
): Entry {
  const fmt = (minor: number | null, currency = "EUR") =>
    minor === null ? null : formatMoney(money(minor, currency), 2, locale);
  const key = `${category}/${slug}`;
  if (category === "sofa") {
    const p = getSofaProduct(ctx, slug);
    const set = p.sets[0];
    type Piece = (typeof p.pieces)[number];
    const sketchOf = (x: Piece): Sketch | null =>
      x.widthCm !== null && x.heightCm !== null
        ? { kind: "straight", w: x.widthCm, h: x.heightCm, d: x.depthCm, style: p.drawing }
        : null;
    // Every different piece (they come largest first), with its own cut-out when there is one.
    const pieces = p.pieces
      .map((x) => ({ assetId: x.imageId, sketch: sketchOf(x) }))
      .filter((v) => v.assetId !== null || v.sketch !== null);
    const ownImages = pieces.some((v) => v.assetId !== null);
    return {
      key,
      categoryKey: category,
      name: p.kind === "corner" ? `${p.name} — ${t(dict, "catalog.corner")}` : p.name,
      photoId: p.photoIds[0] ?? null,
      overview: ownImages ? null : (p.colorPreviewId ?? p.photoIds[1] ?? null),
      pieces,
      details: p.details.map((d) => d[locale]),
      options: [],
      rows: p.pieces.map((x) => ({
        label: x.label[locale],
        code: x.code,
        dims:
          x.widthCm === null && x.dimensionsText
            ? `${x.dimensionsText} cm`
            : cm(x.widthCm, x.depthCm, x.heightCm),
        price: fmt(x.priceMinor, p.currency),
        leather: fmt(x.leatherMinor, p.currency),
      })),
      set: set
        ? {
            label: set.label[locale],
            price: fmt(set.priceMinor, p.currency),
            leather: fmt(set.leatherMinor, p.currency),
          }
        : null,
      hasLeather: true,
      notes: p.notes.map((n) => n[locale]),
    };
  }
  if (category === "door") {
    const p = getDoorProduct(ctx, slug);
    return {
      key,
      categoryKey: category,
      name: t(dict, "catalog.door_title", { name: p.name }),
      photoId: p.photoIds[0] ?? null,
      overview: p.photoIds[1] ?? p.photoIds[0] ?? null,
      pieces: [],
      details: p.details.map((d) => d[locale]),
      options: [],
      rows: [
        {
          label: p.name,
          code: p.code,
          dims: cm(p.widthCm, p.heightCm),
          price: fmt(p.priceMinor, p.currency),
          leather: null,
        },
      ],
      set: null,
      hasLeather: false,
      notes: [],
    };
  }
  const p = getCatalogProduct(ctx, category, slug);
  const f = p.facts;
  const eur = (v: number | undefined) => (v === undefined ? null : fmt(Math.round(v * 100)));
  return {
    key,
    categoryKey: category,
    name: p.name,
    photoId: p.photoIds[0] ?? null,
    overview: p.photoIds[1] ?? p.photoIds[0] ?? null,
    pieces: [],
    details: (f?.details ?? []).map((d) => d[locale]),
    options: (f?.options ?? []).map((o) => ({
      group: o.group[locale],
      values: o.values.map((x) => x[locale]),
    })),
    rows: (f?.variants ?? []).map((v) => ({
      label: v.label[locale],
      code: v.code,
      dims:
        v.widthCm === undefined && v.dimensionsText
          ? `${v.dimensionsText} cm`
          : cm(v.widthCm, v.heightCm, v.depthCm),
      price: eur(v.priceEur),
      leather: null,
    })),
    set:
      f?.setPriceEur !== undefined
        ? {
            label: `${t(dict, "catalog_doc.set_label")} ${f.set ?? ""}`,
            price: eur(f.setPriceEur),
            leather: null,
          }
        : null,
    hasLeather: false,
    notes: (f?.notes ?? []).map((n) => n[locale]),
  };
}

/**
 * Picture sizes on the product page by number of pieces, so 1–3 pieces fit above the prices:
 * pieces with their own cut-outs, or one overview picture with the pieces' drawings below.
 */
const SIZES = {
  cutouts: [
    { overview: "", cutout: "", sketch: "" },
    { overview: "", cutout: "h-[80mm]", sketch: "w-[100mm]" },
    { overview: "", cutout: "h-[52mm]", sketch: "w-[76mm]" },
    { overview: "", cutout: "h-[30mm]", sketch: "w-[56mm]" },
  ],
  overview: [
    { overview: "h-[92mm]", cutout: "", sketch: "" },
    { overview: "h-[86mm]", cutout: "", sketch: "w-[100mm]" },
    { overview: "h-[70mm]", cutout: "", sketch: "w-[90mm]" },
    { overview: "h-[64mm]", cutout: "", sketch: "w-[72mm]" },
  ],
};

const label = "text-[8px] tracking-[0.35em] text-stone uppercase";

/** One A4 page. `bleed` pages have no margins (photos edge to edge). */
function Page({
  children,
  bleed = false,
  top = "18mm",
  footer,
  brandName = "",
}: {
  children: ReactNode;
  bleed?: boolean;
  top?: "9mm" | "18mm";
  footer?: number;
  brandName?: string;
}) {
  return (
    <section
      className={`catalog-page relative mx-auto mb-6 flex h-[297mm] w-[210mm] max-w-full flex-col overflow-hidden bg-white text-ink shadow-xl print:mb-0 print:shadow-none ${bleed ? "" : `px-[18mm] pb-[12mm] ${top === "9mm" ? "pt-[9mm]" : "pt-[18mm]"}`}`}
    >
      {/* Content fills the page, so "mt-auto" inside it pushes blocks down to the footer. */}
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      {footer !== undefined && (
        <p className={`${label} flex justify-between pt-4`}>
          <span>{brandName}</span>
          <span className="tracking-normal tabular-nums">{footer}</span>
        </p>
      )}
    </section>
  );
}

function Picture({ id, cutout, alt }: { id: number; cutout: boolean; alt: string }) {
  return (
    <AssetThumb
      assetId={id}
      alt={alt}
      kind="preview"
      eager
      // ponytail: brightness lifts the showroom's light-grey (≈243) photo backgrounds to white; a
      // real cut-out per piece looks better — the owner's PNG wins when there is one.
      className={cutout ? `bg-white! object-contain brightness-[1.05] crop-${id}` : "object-cover"}
    />
  );
}

export default async function CatalogPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ p?: string | string[]; prices?: string; error?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const sp = await searchParams;
  const picked = [...new Set([sp.p ?? []].flat())]
    .filter((x) => /^[a-z]+\/[a-z0-9-]+$/.test(x))
    .slice(0, MAX_ITEMS);
  if (picked.length === 0) redirect(`/${locale}/catalog/document?error=none`);
  const withPrices = sp.prices !== "0" && can(ctx, "products.prices.view");

  const all: Entry[] = [];
  for (const k of picked) {
    const [category, slug] = k.split("/") as [string, string];
    try {
      all.push(entryOf(ctx, locale, dict, category, slug));
    } catch (e) {
      if (isAppError(e) && e.code === "not_found") continue; // archived or renamed since
      throw e;
    }
  }

  // Chapters in catalog order, products in the order picked. Pages: cover 1, contents 2, then two
  // per product (photo, product), back cover last.
  const groups = listCategories(ctx)
    .map((c) => ({ ...c, entries: all.filter((e) => e.categoryKey === c.key) }))
    .filter((c) => c.entries.length > 0);
  const chapters = groups.map((c, i) => {
    const before = groups.slice(0, i).reduce((n, g) => n + g.entries.length, 0);
    return {
      key: c.key,
      name: c.label[locale],
      coverAssetId: c.coverAssetId,
      entries: c.entries.map((e, k) => ({ ...e, page: 3 + 2 * (before + k) })),
    };
  });
  const company = catalogDocumentCompany(ctx);
  const brand = getBrand(ctx);
  // Product photos with wide white margins are shown cropped to the product (CSS object-view-box,
  // one rule per photo in a nonce'd style element — the CSP allows no style attributes).
  const insets = await contentInsets(
    ctx,
    all.flatMap((e) => [e.overview, ...e.pieces.map((v) => v.assetId)]).filter((id) => id !== null),
  );
  const cropCss = [...insets]
    .map(([id, [t, r, b, l]]) => `.crop-${id}{object-view-box:inset(${t}% ${r}% ${b}% ${l}%)}`)
    .join("");
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  const date = new Intl.DateTimeFormat("de-DE", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());
  const title = t(dict, "catalog_doc.cover_title", { year: date.slice(-4) });
  const coverPhoto = chapters[0]?.coverAssetId ?? all[0]?.photoId ?? null;
  const query = new URLSearchParams([
    ...picked.map((p) => ["p", p]),
    ["prices", withPrices ? "1" : "0"],
    ["locale", locale],
  ]).toString();

  return (
    <div className="min-h-dvh bg-stone/30 py-6 print:bg-transparent print:py-0">
      <style nonce={nonce}>{cropCss}</style>
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-2 print:hidden">
        <a href={`/${locale}/catalog/document`} className="text-sm text-ink hover:text-bronze-dark">
          {t(dict, "catalog_doc.back")}
        </a>
        <div className="flex items-center gap-3">
          <a
            href={`/api/catalog/pdf?${query}`}
            className="inline-flex min-h-11 items-center border border-ink px-5 text-sm tracking-wide hover:bg-ink hover:text-ivory"
          >
            {t(dict, "catalog_doc.download")}
          </a>
          <PrintButton label={t(dict, "catalog_doc.print")} />
        </div>
        {sp.error === "pdf" && (
          <p role="alert" className="w-full text-sm text-rust">
            {t(dict, "catalog_doc.pdf_error")}
          </p>
        )}
      </div>

      {/* Cover: photo with the logo on top, title below. */}
      <Page bleed>
        <div className="relative h-[264mm] shrink-0 overflow-hidden bg-sand">
          {coverPhoto !== null && <Picture id={coverPhoto} cutout={false} alt="" />}
          <CatalogLogo
            brand={brand}
            className="absolute top-[9mm] left-1/2 w-[92mm] -translate-x-1/2"
          />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <h1 className="display text-[26px] tracking-[0.45em]">{title}</h1>
          <p className={label}>{t(dict, "catalog_doc.tagline")}</p>
        </div>
      </Page>

      {/* Contents. */}
      <Page footer={2} brandName={brand.name}>
        <h2 className="display text-[22px] tracking-[0.45em]">{t(dict, "catalog_doc.contents")}</h2>
        <div className="mt-[50mm] space-y-[16mm]">
          {chapters.map((c) => (
            <div key={c.key} className="break-inside-avoid">
              <p className={label}>{title}</p>
              <h3 className="display mt-3 text-[34px] leading-tight tracking-[0.3em]">{c.name}</h3>
              <div className="mt-[10mm] w-[17mm] border-t border-bronze" />
              <ul className="mt-[10mm] space-y-1 text-[10px] text-stone">
                {c.entries.map((e) => (
                  <li key={e.key} className="flex justify-between gap-6">
                    <span>{e.name}</span>
                    <span className="tabular-nums">{e.page}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Page>

      {chapters.map((c) =>
        c.entries.map((e) => {
          const leather = withPrices && e.hasLeather;
          const priceCell = (r: { price: string | null; leather: string | null }) =>
            r.price ?? (r.leather ? "—" : t(dict, "catalog.awaiting_short"));
          const size =
            SIZES[e.overview === null ? "cutouts" : "overview"][Math.min(e.pieces.length, 3)]!;
          return (
            <div key={e.key}>
              {/* The photo, edge to edge. */}
              <Page bleed>
                <div className="h-full bg-sand">
                  {e.photoId !== null && <Picture id={e.photoId} cutout={false} alt={e.name} />}
                </div>
                <p className="absolute bottom-[10mm] left-[12mm] text-[8px] tracking-[0.35em] text-white uppercase [text-shadow:0_0_6px_rgb(0_0_0/40%)]">
                  {e.name}
                </p>
              </Page>

              {/* The product. */}
              <Page top="9mm" footer={e.page + 1} brandName={brand.name}>
                <p className={label}>{c.name}</p>
                <h3 className="display mt-2 text-[28px] leading-tight tracking-[0.3em]">
                  {e.name}
                </h3>

                <div className="flex flex-col items-center">
                  {e.overview !== null && (
                    <div className={`mt-[2mm] w-full ${size.overview}`}>
                      <Picture id={e.overview} cutout alt={e.name} />
                    </div>
                  )}
                  {e.pieces.map((v, i) => (
                    <div key={i} className="mt-[3mm] flex w-full flex-col items-center">
                      {v.assetId !== null && (
                        <div className={`w-full ${size.cutout}`}>
                          <Picture id={v.assetId} cutout alt="" />
                        </div>
                      )}
                      {v.sketch && (
                        <div className={`mt-[2mm] ${size.sketch}`}>
                          <DimensionSketch
                            sketch={v.sketch}
                            ariaLabel={t(dict, "catalog_doc.drawing")}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-auto grid grid-cols-[72mm_1fr] gap-[6mm] pt-[6mm] text-[9.5px] leading-relaxed">
                  <div className="self-end">
                    {e.details.length > 0 && (
                      <>
                        <p className={`${label} mb-2`}>{t(dict, "catalog.details")}</p>
                        {e.details.map((d) => (
                          <p key={d}>{d}</p>
                        ))}
                      </>
                    )}
                    {e.options.map((o) => (
                      <p key={o.group} className="mt-2">
                        <span className="text-stone">{o.group}:</span> {o.values.join(", ")}
                      </p>
                    ))}
                    {e.notes.length > 0 && (
                      <div className="mt-4 border-l border-bronze pl-2 text-[8.5px] text-stone">
                        <p className="tracking-[0.2em] uppercase">{t(dict, "catalog.notes")}</p>
                        {e.notes.map((n) => (
                          <p key={n}>{n}</p>
                        ))}
                      </div>
                    )}
                  </div>

                  {(e.rows.length > 0 || e.set) && (
                    <div>
                      <p className={`${label} flex gap-4 border-b border-line pb-2`}>
                        <span className="flex-1">
                          {t(dict, withPrices ? "catalog_doc.pieces_prices" : "catalog_doc.pieces")}
                        </span>
                        {withPrices && (
                          <span className="w-[22mm] text-right">
                            {e.hasLeather
                              ? t(dict, "catalog.fabric")
                              : t(dict, "catalog_doc.price")}
                          </span>
                        )}
                        {leather && (
                          <span className="w-[22mm] text-right">{t(dict, "catalog.leather")}</span>
                        )}
                      </p>
                      {e.rows.map((r, i) => (
                        <div
                          key={i}
                          className="flex items-baseline gap-4 border-b border-line py-2 last:border-b-0"
                        >
                          <p className="flex-1">
                            {r.label}
                            {r.code && <span className="ml-2 text-stone">{r.code}</span>}
                            {r.dims && (
                              <span className="block text-[8.5px] text-stone tabular-nums">
                                {r.dims}
                              </span>
                            )}
                          </p>
                          {withPrices && (
                            <p className="w-[22mm] text-right tabular-nums">{priceCell(r)}</p>
                          )}
                          {leather && (
                            <p className="w-[22mm] text-right tabular-nums">{r.leather ?? "—"}</p>
                          )}
                        </div>
                      ))}
                      {withPrices && e.set && (
                        <div className="flex items-baseline gap-4 border-y-2 border-ink py-2 font-semibold">
                          <p className="flex-1">
                            {t(dict, "catalog_doc.set_price")} · {e.set.label}
                          </p>
                          <p className="w-[22mm] text-right tabular-nums">{priceCell(e.set)}</p>
                          {leather && (
                            <p className="w-[22mm] text-right tabular-nums">
                              {e.set.leather ?? "—"}
                            </p>
                          )}
                        </div>
                      )}
                      {withPrices && (
                        <p className="mt-2 text-[8px] text-stone">
                          {t(dict, "catalog.vat_included")}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </Page>
            </div>
          );
        }),
      )}

      {/* Back cover. */}
      <Page>
        <div className="flex flex-1 flex-col items-center text-center">
          <CatalogLogo brand={brand} className="mt-[107mm] w-[122mm]" />
          <p className="mt-auto text-[15px] tracking-[0.45em] text-stone uppercase">
            {t(dict, "catalog_doc.contact")}
          </p>
          <p className="mt-4 text-[17px] leading-relaxed">
            {company.phone}
            <br />
            {company.email}
            <br />
            {company.web}
          </p>
          <p className="mt-8 text-[16px] tracking-[0.45em] text-stone uppercase">
            {t(dict, "catalog_doc.showrooms_title")}
          </p>
          <p className="mt-2 text-[19px]">{company.showrooms}</p>
          <p className="mt-2 text-[13px] text-stone">{company.headquarters}</p>
        </div>
      </Page>
    </div>
  );
}

function CatalogLogo({
  brand,
  className,
}: {
  brand: ReturnType<typeof getBrand>;
  className: string;
}) {
  return brand.catalogLogo ? (
    // eslint-disable-next-line @next/next/no-img-element -- data URL from settings
    <img src={brand.catalogLogo} alt={brand.name} className={`h-auto ${className}`} />
  ) : (
    <p className={`text-center text-[40px] font-bold ${className}`}>{brand.name}</p>
  );
}
