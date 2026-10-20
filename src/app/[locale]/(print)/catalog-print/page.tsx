import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DimensionSketch, type Sketch } from "@/components/catalog/dimension-sketch";
import { BrandLogo } from "@/components/offers/brand-art";
import { PrintButton } from "@/components/offers/print-button";
import { AssetThumb } from "@/components/ui/asset-thumb";
import { getDictionary, isLocale, t, type Dictionary, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import type { Context } from "@/server/context";
import { isAppError } from "@/server/errors";
import { catalogDocumentCompany, getSofaProduct, listCategories } from "@/server/usecases/catalog";
import { getDoorProduct } from "@/server/usecases/doors";
import { getCatalogProduct } from "@/server/usecases/prototype-catalog";

// Staff catalog document (owner, 2026-10-20), editorial layout: cover, inside cover, contents,
// a two-page divider per category (owner's Kategori photo) and a two-page spread per product —
// full-bleed photo left; cut-out, drawing, details and (optionally) prices right. Spreads start on
// even pages so a printed book opens on them. Internal: staff notes are included.
// Ctrl+P → Save as PDF, or "Download PDF" (rendered on the server, /api/catalog/pdf).
// ponytail: the contents page fits ~60 products; split it when catalogs grow larger.

const TZ = "Europe/Belgrade";
const MAX_ITEMS = 120;

type Row = {
  label: string;
  code: string | null;
  dims: string | null;
  price: string | null;
  leather: string | null;
};
type Entry = {
  key: string;
  categoryKey: string;
  name: string;
  photoIds: number[];
  cutoutId: number | null;
  sketch: Sketch | null;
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
    // Drawing of the largest straight piece (pieces come largest first).
    const big = p.pieces.find((x) => x.widthCm !== null && x.heightCm !== null);
    return {
      key,
      categoryKey: category,
      name: p.kind === "corner" ? `${p.name} — ${t(dict, "catalog.corner")}` : p.name,
      photoIds: p.photoIds,
      cutoutId: p.colorPreviewId,
      sketch: big
        ? { kind: "straight", w: big.widthCm!, h: big.heightCm!, d: big.depthCm, style: p.drawing }
        : null,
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
      photoIds: p.photoIds,
      cutoutId: null,
      sketch: null,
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
    photoIds: p.photoIds,
    cutoutId: null,
    sketch: null,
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

/** One A4 page. `bleed` pages have no margins (photos edge to edge). */
function Page({
  children,
  bleed = false,
  footer,
}: {
  children: ReactNode;
  bleed?: boolean;
  footer?: string;
}) {
  return (
    <section
      className={`catalog-page relative mx-auto mb-6 flex h-[297mm] w-[210mm] max-w-full flex-col overflow-hidden bg-white text-ink shadow-xl print:mb-0 print:shadow-none ${bleed ? "" : "px-[18mm] pt-[18mm] pb-[14mm]"}`}
    >
      {children}
      {footer && (
        <p className="mt-auto flex justify-between pt-4 text-[8px] tracking-[0.3em] text-stone uppercase">
          <span>Ciao Berto</span>
          <span>{footer}</span>
        </p>
      )}
    </section>
  );
}

const label = "text-[8px] tracking-[0.3em] text-stone uppercase";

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

  // Chapters in catalog order; products in the order they were picked. Page numbers: cover 1,
  // inside cover 2, contents 3, then two pages per divider and per product, back cover last.
  const groups = listCategories(ctx)
    .map((c) => ({ ...c, entries: all.filter((e) => e.categoryKey === c.key) }))
    .filter((c) => c.entries.length > 0);
  const chapters = groups.map((c, i) => {
    const start = 4 + groups.slice(0, i).reduce((n, g) => n + 2 + 2 * g.entries.length, 0);
    return {
      key: c.key,
      name: c.label[locale],
      coverAssetId: c.coverAssetId,
      start,
      entries: c.entries.map((e, k) => ({ ...e, page: start + 2 + 2 * k })),
    };
  });
  const company = catalogDocumentCompany(ctx);

  const now = new Date();
  const date = new Intl.DateTimeFormat("de-DE", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(now);
  const year = date.slice(-4);
  const title = t(dict, "catalog_doc.cover_title", { year });
  const coverPhoto = chapters[0]?.coverAssetId ?? all[0]?.photoIds[0];
  const query = new URLSearchParams([
    ...picked.map((p) => ["p", p]),
    ["prices", withPrices ? "1" : "0"],
    ["locale", locale],
  ]).toString();

  return (
    <div className="min-h-dvh bg-stone/30 py-6 print:bg-transparent print:py-0">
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

      {/* 1 — Cover: photo above, quiet white band with the logo below. */}
      <Page bleed>
        <div className="h-[200mm] shrink-0 overflow-hidden bg-sand">
          {coverPhoto !== undefined && (
            <AssetThumb assetId={coverPhoto} alt="" kind="preview" eager className="object-cover" />
          )}
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <BrandLogo className="w-[46mm]" />
          <h1 className="display text-[26px] font-light tracking-[0.45em]">{title}</h1>
          <p className={label}>{t(dict, "catalog_doc.tagline")}</p>
        </div>
      </Page>

      {/* 2 — Inside cover. */}
      <Page>
        <div className="mt-auto space-y-2 text-[9px] leading-relaxed text-stone">
          <p className="tracking-[0.3em] uppercase">{t(dict, "catalog_doc.tagline")}</p>
          <p>{t(dict, "catalog_doc.prepared", { date })}</p>
          <p>
            {withPrices
              ? t(dict, "catalog_doc.prices_note", { date })
              : t(dict, "catalog_doc.no_prices")}
          </p>
          <p>{t(dict, "catalog_doc.internal")}</p>
        </div>
      </Page>

      {/* 3 — Contents. */}
      <Page footer="3">
        <h2 className="display mb-[16mm] text-[22px] font-light tracking-[0.4em]">
          {t(dict, "catalog_doc.contents")}
        </h2>
        <div className="columns-2 gap-[12mm] text-[10px]">
          {chapters.map((c) => (
            <div key={c.key} className="mb-6 break-inside-avoid">
              <p className="mb-2 flex justify-between border-b border-ink pb-1 tracking-[0.25em] uppercase">
                <span>{c.name}</span>
                <span className="tabular-nums">{c.start}</span>
              </p>
              {c.entries.map((e) => (
                <p key={e.key} className="flex justify-between py-0.5 text-stone">
                  <span>{e.name}</span>
                  <span className="tabular-nums">{e.page}</span>
                </p>
              ))}
            </div>
          ))}
        </div>
      </Page>

      {chapters.map((c) => (
        <div key={c.key}>
          {/* Category divider: photo left, name right. */}
          <Page bleed>
            <div className="h-full bg-sand">
              {c.coverAssetId !== null && (
                <AssetThumb
                  assetId={c.coverAssetId}
                  alt=""
                  kind="preview"
                  eager
                  className="object-cover"
                />
              )}
            </div>
          </Page>
          <Page footer={String(c.start + 1)}>
            <div className="my-auto">
              <p className={label}>{title}</p>
              <h2 className="display mt-4 text-[34px] leading-tight font-light tracking-[0.3em]">
                {c.name}
              </h2>
              <div className="mt-[14mm] w-[20mm] border-t border-bronze" />
              <ul className="mt-[10mm] space-y-1 text-[10px] text-stone">
                {c.entries.map((e) => (
                  <li key={e.key} className="flex justify-between gap-6">
                    <span>{e.name}</span>
                    <span className="tabular-nums">{e.page}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Page>

          {c.entries.map((e) => {
            const [main, second] = e.photoIds;
            const hero = e.cutoutId ?? second;
            const leather = withPrices && e.hasLeather;
            const priceCell = (r: { price: string | null; leather: string | null }) =>
              r.price ?? (r.leather ? "—" : t(dict, "catalog.awaiting_short"));
            return (
              <div key={e.key}>
                {/* Left: the photo, edge to edge. */}
                <Page bleed>
                  <div className="h-full bg-sand">
                    {main !== undefined && (
                      <AssetThumb
                        assetId={main}
                        alt={e.name}
                        kind="preview"
                        eager
                        className="object-cover"
                      />
                    )}
                  </div>
                  <p className="absolute bottom-[10mm] left-[12mm] text-[9px] tracking-[0.35em] text-white uppercase [text-shadow:0_0_6px_rgb(0_0_0/45%)]">
                    {e.name}
                  </p>
                </Page>

                {/* Right: the product. */}
                <Page footer={String(e.page + 1)}>
                  <p className={label}>{c.name}</p>
                  <h3 className="display mt-2 text-[28px] leading-tight font-light tracking-[0.3em]">
                    {e.name}
                  </h3>

                  {hero !== undefined && (
                    <div className="mt-[8mm] h-[78mm] shrink-0">
                      <AssetThumb
                        assetId={hero}
                        alt=""
                        kind="preview"
                        eager
                        className={e.cutoutId !== null ? "bg-white object-contain" : "object-cover"}
                      />
                    </div>
                  )}

                  {e.sketch && (
                    <div className="mx-auto mt-[6mm] w-[110mm] shrink-0 opacity-80">
                      <DimensionSketch
                        sketch={e.sketch}
                        ariaLabel={t(dict, "catalog_doc.drawing")}
                      />
                    </div>
                  )}

                  <div className="mt-[8mm] grid grid-cols-[5fr_7fr] gap-[10mm] text-[9.5px] leading-relaxed">
                    <div>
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
                        <p className={`${label} mb-2 flex gap-4`}>
                          <span className="flex-1">
                            {t(
                              dict,
                              withPrices ? "catalog_doc.pieces_prices" : "catalog_doc.pieces",
                            )}
                          </span>
                          {withPrices && (
                            <span className="w-[20mm] text-right">
                              {e.hasLeather
                                ? t(dict, "catalog.fabric")
                                : t(dict, "catalog_doc.price")}
                            </span>
                          )}
                          {leather && (
                            <span className="w-[20mm] text-right">
                              {t(dict, "catalog.leather")}
                            </span>
                          )}
                        </p>
                        {e.rows.map((r, i) => (
                          <div
                            key={i}
                            className="flex items-baseline gap-4 border-t border-line py-1.5"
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
                              <p className="w-[20mm] text-right tabular-nums">{priceCell(r)}</p>
                            )}
                            {leather && (
                              <p className="w-[20mm] text-right tabular-nums">{r.leather ?? "—"}</p>
                            )}
                          </div>
                        ))}
                        {withPrices && e.set && (
                          <div className="flex items-baseline gap-4 border-y border-ink py-1.5 font-medium">
                            <p className="flex-1">
                              {t(dict, "catalog_doc.set_price")} · {e.set.label}
                            </p>
                            <p className="w-[20mm] text-right tabular-nums">{priceCell(e.set)}</p>
                            {leather && (
                              <p className="w-[20mm] text-right tabular-nums">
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
          })}
        </div>
      ))}

      {/* Back cover: always an even page (spreads end on odd pages). */}
      <Page>
        <div className="my-auto flex flex-col items-center gap-6 text-center text-[9.5px] leading-relaxed">
          <BrandLogo className="w-[40mm]" />
          <p className={label}>{t(dict, "catalog_doc.tagline")}</p>
          <div className="mt-[10mm] w-[20mm] border-t border-bronze" />
          <p className={label}>{t(dict, "catalog_doc.showrooms_title")}</p>
          <p>{t(dict, "catalog_doc.showrooms")}</p>
          <p className="text-stone">{company.headquarters}</p>
          <p className={`${label} mt-4`}>{t(dict, "catalog_doc.contact")}</p>
          <p>
            {company.phone}
            <br />
            {company.email}
            <br />
            {company.web}
          </p>
        </div>
      </Page>
    </div>
  );
}
