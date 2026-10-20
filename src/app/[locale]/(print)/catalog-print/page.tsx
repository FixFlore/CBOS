import { redirect } from "next/navigation";
import { AssetThumb } from "@/components/ui/asset-thumb";
import { BrandLogo } from "@/components/offers/brand-art";
import { PrintButton } from "@/components/offers/print-button";
import { getDictionary, isLocale, t, type Dictionary, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import type { Context } from "@/server/context";
import { isAppError } from "@/server/errors";
import { getSofaProduct, listCategories } from "@/server/usecases/catalog";
import { getDoorProduct } from "@/server/usecases/doors";
import { getCatalogProduct } from "@/server/usecases/prototype-catalog";

// Staff catalog document (owner, 2026-10-20): one A4 page per chosen product with photos, details,
// dimensions and — optionally — current prices (fabric + leather for sofas). Internal: staff notes
// are included. Ctrl+P → Save as PDF, like the offer printout. Nothing is stored.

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
  category: string;
  name: string;
  photoIds: number[];
  details: string[];
  options: { group: string; values: string[] }[];
  rows: Row[];
  set: { label: string; price: string | null; leather: string | null } | null;
  hasLeather: boolean;
  notes: string[];
};

const cm = (...v: (number | null | undefined)[]) =>
  v.every((x) => x === null || x === undefined) ? null : `${v.map((x) => x ?? "?").join(" × ")} cm`;

function entryOf(ctx: Context, locale: Locale, dict: Dictionary, category: string, slug: string) {
  const fmt = (minor: number | null, currency = "EUR") =>
    minor === null ? null : formatMoney(money(minor, currency), 2, locale);
  const label = listCategories(ctx).find((c) => c.key === category)?.label[locale] ?? "";
  if (category === "sofa") {
    const p = getSofaProduct(ctx, slug);
    const set = p.sets[0];
    return {
      key: `${category}/${slug}`,
      category: label,
      name: p.kind === "corner" ? `${p.name} — ${t(dict, "catalog.corner")}` : p.name,
      photoIds: p.photoIds,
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
    } satisfies Entry;
  }
  if (category === "door") {
    const p = getDoorProduct(ctx, slug);
    return {
      key: `${category}/${slug}`,
      category: label,
      name: t(dict, "catalog.door_title", { name: p.name }),
      photoIds: p.photoIds,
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
    } satisfies Entry;
  }
  const p = getCatalogProduct(ctx, category, slug);
  const f = p.facts;
  const eur = (v: number | undefined) => (v === undefined ? null : fmt(Math.round(v * 100)));
  return {
    key: `${category}/${slug}`,
    category: label,
    name: p.name,
    photoIds: p.photoIds,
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
            label: `${t(dict, "catalog.set")} ${f.set ?? ""}`,
            price: eur(f.setPriceEur),
            leather: null,
          }
        : null,
    hasLeather: false,
    notes: (f?.notes ?? []).map((n) => n[locale]),
  } satisfies Entry;
}

export default async function CatalogPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ p?: string | string[]; prices?: string }>;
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

  const entries: Entry[] = [];
  for (const k of picked) {
    const [category, slug] = k.split("/") as [string, string];
    try {
      entries.push(entryOf(ctx, locale, dict, category, slug));
    } catch (e) {
      if (isAppError(e) && e.code === "not_found") continue; // archived or renamed since
      throw e;
    }
  }

  const date = new Intl.DateTimeFormat("de-DE", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());
  const cell = "px-2 py-1.5 text-left";

  return (
    <div className="min-h-dvh bg-stone/30 py-6 print:bg-transparent print:py-0">
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-2 print:hidden">
        <a href={`/${locale}/catalog/document`} className="text-sm text-ink hover:text-bronze-dark">
          {t(dict, "catalog_doc.back")}
        </a>
        <div className="flex items-center gap-3">
          <span className="text-xs text-ink/70">{t(dict, "catalog_doc.print_hint")}</span>
          <PrintButton label={t(dict, "catalog_doc.print")} />
        </div>
      </div>

      {/* Cover page. */}
      <section className="catalog-page mx-auto flex h-[297mm] w-[210mm] max-w-full flex-col items-center justify-center gap-6 bg-white px-[20mm] text-center text-ink shadow-xl print:shadow-none">
        <BrandLogo className="w-[80mm]" />
        <h1 className="display mt-[20mm] text-5xl tracking-[0.2em] uppercase">
          {t(dict, "catalog_doc.doc_title")}
        </h1>
        <p className="text-sm tracking-[0.3em] uppercase">{t(dict, "catalog_doc.tagline")}</p>
        <p className="mt-[20mm] text-sm">{t(dict, "catalog_doc.prepared", { date })}</p>
        <p className="text-sm">
          {t(dict, "catalog.products_count", { count: entries.length })} ·{" "}
          {withPrices
            ? t(dict, "catalog_doc.prices_note", { date })
            : t(dict, "catalog_doc.no_prices")}
        </p>
        <p className="mt-auto mb-[12mm] text-xs text-stone">{t(dict, "catalog_doc.internal")}</p>
      </section>

      {entries.map((e) => {
        const [main, ...rest] = e.photoIds;
        const leather = withPrices && e.hasLeather;
        return (
          <section
            key={e.key}
            className="catalog-page mx-auto mt-6 flex h-[297mm] w-[210mm] max-w-full flex-col overflow-hidden bg-white px-[14mm] py-[12mm] text-[11px] leading-snug text-ink shadow-xl print:mt-0 print:shadow-none"
          >
            <header className="mb-4 flex items-end justify-between gap-4 border-b border-ink pb-2">
              <div>
                <p className="text-[10px] tracking-[0.2em] text-stone uppercase">{e.category}</p>
                <h2 className="display text-3xl tracking-wide uppercase">{e.name}</h2>
              </div>
              <BrandLogo className="w-[32mm]" />
            </header>

            <div className="aspect-[4/3] w-full shrink-0 overflow-hidden bg-sand">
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
            {rest.length > 0 && (
              <div className="mt-2 grid shrink-0 grid-cols-4 gap-2">
                {rest.slice(0, 4).map((id) => (
                  <div key={id} className="aspect-[4/3] overflow-hidden bg-sand">
                    <AssetThumb assetId={id} alt="" eager className="object-cover" />
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 grid min-h-0 flex-1 grid-cols-[2fr_3fr] gap-6">
              <div>
                {e.details.length > 0 && (
                  <>
                    <h3 className="mb-1 text-[10px] tracking-[0.2em] uppercase">
                      {t(dict, "catalog.details")}
                    </h3>
                    <ul className="list-disc space-y-0.5 pl-4">
                      {e.details.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  </>
                )}
                {e.options.map((o) => (
                  <p key={o.group} className="mt-2">
                    <span className="font-medium">{o.group}:</span> {o.values.join(", ")}
                  </p>
                ))}
                {e.notes.length > 0 && (
                  <div className="mt-3 border-l-2 border-bronze pl-2 text-[10px] text-stone">
                    <p className="tracking-[0.2em] uppercase">{t(dict, "catalog.notes")}</p>
                    {e.notes.map((n) => (
                      <p key={n}>{n}</p>
                    ))}
                  </div>
                )}
              </div>

              {(e.rows.length > 0 || e.set) && (
                <table className="h-fit w-full border-collapse">
                  <thead>
                    <tr className="border-b border-ink text-[9.5px] tracking-wide uppercase">
                      <th className={`${cell} font-normal`}>{t(dict, "catalog.piece")}</th>
                      <th className={`${cell} font-normal`}>{t(dict, "catalog.code")}</th>
                      <th className={`${cell} font-normal`}>{t(dict, "catalog.dimensions")}</th>
                      {withPrices && (
                        <th className={`${cell} text-right font-normal`}>
                          {e.hasLeather ? t(dict, "catalog.fabric") : t(dict, "catalog_doc.price")}
                        </th>
                      )}
                      {leather && (
                        <th className={`${cell} text-right font-normal`}>
                          {t(dict, "catalog.leather")}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {e.rows.map((r, i) => (
                      <tr key={i} className="border-b border-line align-top">
                        <td className={cell}>{r.label}</td>
                        <td className={`${cell} text-stone`}>{r.code ?? ""}</td>
                        <td className={`${cell} tabular-nums`}>{r.dims ?? "—"}</td>
                        {withPrices && (
                          <td className={`${cell} text-right tabular-nums`}>
                            {r.price ?? (r.leather ? "—" : t(dict, "catalog.awaiting_short"))}
                          </td>
                        )}
                        {leather && (
                          <td className={`${cell} text-right tabular-nums`}>{r.leather ?? "—"}</td>
                        )}
                      </tr>
                    ))}
                    {withPrices && e.set && (
                      <tr className="font-medium">
                        <td className={cell} colSpan={3}>
                          {t(dict, "catalog_doc.set_price")} · {e.set.label}
                        </td>
                        <td className={`${cell} text-right tabular-nums`}>
                          {e.set.price ?? (e.set.leather ? "—" : t(dict, "catalog.awaiting_short"))}
                        </td>
                        {leather && (
                          <td className={`${cell} text-right tabular-nums`}>
                            {e.set.leather ?? "—"}
                          </td>
                        )}
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
            {withPrices && (
              <p className="mt-2 text-[9px] text-stone">{t(dict, "catalog.vat_included")}</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
