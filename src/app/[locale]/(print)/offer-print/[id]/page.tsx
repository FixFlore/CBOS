import { notFound } from "next/navigation";
import { PrintButton } from "@/components/offers/print-button";
import { getDictionary, isLocale, t, type Locale, type MessageKey } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import { requirePrincipal } from "@/server/auth/request-context";
import { isAppError } from "@/server/errors";
import { getBrand } from "@/server/usecases/company";
import { getOffer } from "@/server/usecases/offers";

// Printable offer in Ciao Berto's document design (owner's "porposal design.pdf", 2026-09-30):
// grey A4 sheet, logo and faint brand mark, grey table rows, dark bank footer.
// Ctrl+P → Save as PDF. Until approval and sending exist (step 2) every printout is a DRAFT with
// a watermark and without signature lines (ADR-013). Document language = the revision's.
// ponytail: the footer and mark repeat on every printed page; long offers may run under the
// footer on page 2+ — add page-aware layout when multi-page offers are common.

const TZ = "Europe/Belgrade";

export default async function OfferPrintPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale: raw, id } = await params;
  const uiLocale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(uiLocale);
  let o;
  try {
    o = getOffer(ctx, Number(id));
  } catch (e) {
    if (isAppError(e) && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const r = o.revision;
  const locale: Locale = isLocale(r.locale) ? r.locale : "sq";
  const ui = getDictionary(uiLocale);
  const d = getDictionary(locale);
  const isExport = o.kind === "export";
  const intl = locale === "sq" ? "sq-AL" : "en-GB";
  const fmt = (minor: number) => formatMoney(money(minor, o.currency), 2, locale);
  const pct = (bp: number) =>
    new Intl.NumberFormat(intl, { maximumFractionDigits: 2 }).format(bp / 100);
  const now = new Date();
  const numeric = (date: Date) =>
    new Intl.DateTimeFormat("de-DE", {
      timeZone: TZ,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(date);
  const month = new Intl.DateTimeFormat(intl, { timeZone: TZ, month: "long" }).format(now);
  const part = (type: "day" | "year") =>
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", year: "numeric" })
      .formatToParts(now)
      .find((p) => p.type === type)!.value;
  const [day, year] = [part("day"), part("year")];
  // "Shtator 30, 2026" — as in the design.
  const dateWords = `${month.charAt(0).toUpperCase()}${month.slice(1)} ${day}, ${year}`;
  const validUntil = numeric(new Date(now.getTime() + r.validDays * 86_400_000));
  const c = o.client;
  const brand = getBrand(ctx);
  const co = o.company;
  // Drafts (and discarded drafts) print with the DRAFT watermark; sent revisions are documents.
  const draft = r.status === "draft" || r.status === "discarded";
  const cell = "px-2 py-2";

  return (
    <div className="min-h-dvh bg-stone/30 py-6 print:bg-transparent print:py-0">
      {/* Screen-only toolbar. */}
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-2 print:hidden">
        <a href={`/${uiLocale}/offers/${o.id}`} className="text-sm text-ink hover:text-bronze-dark">
          ← {t(ui, "offer_doc.back")}
        </a>
        <div className="flex items-center gap-3">
          <span className="text-xs text-ink/70">{t(ui, "offer_doc.print_hint")}</span>
          <PrintButton label={t(ui, "offer_doc.print")} />
        </div>
      </div>

      {/* The A4 sheet. */}
      <article className="offer-sheet relative mx-auto flex min-h-[297mm] w-[210mm] max-w-full flex-col overflow-hidden bg-[#dcdcdb] text-[10.5px] leading-snug text-[#231f20] shadow-xl print:shadow-none">
        {brand.documentBackground && (
          // eslint-disable-next-line @next/next/no-img-element -- data URL from settings
          <img
            src={brand.documentBackground}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full opacity-20 print:fixed"
          />
        )}
        {draft && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center print:fixed"
          >
            <span className="-rotate-[35deg] text-[130px] font-bold tracking-[0.2em] text-rust/15 select-none">
              {t(d, "offer_doc.draft_watermark")}
            </span>
          </div>
        )}

        <div className="relative flex flex-1 flex-col px-[14mm] pt-[14mm] pb-[6mm] print:pb-[34mm]">
          {/* Title and logo. */}
          <header className="flex items-start justify-between gap-6">
            <div className="pt-[8mm]">
              <h1 className="font-[family-name:var(--font-sans)] text-[40px] leading-none font-bold tracking-tight uppercase">
                {t(d, isExport ? "offer_doc.title_export" : "offer_doc.title")}
              </h1>
              <p className="mt-2 text-[15px]">{dateWords}</p>
            </div>
            {brand.documentLogo ? (
              // eslint-disable-next-line @next/next/no-img-element -- data URL from settings
              <img src={brand.documentLogo} alt={brand.name} className="mt-[6mm] h-auto w-[58mm]" />
            ) : (
              <p className="mt-[6mm] text-[28px] font-bold">{brand.name}</p>
            )}
          </header>
          {draft && (
            <p className="mt-4 rounded border border-rust/40 bg-white/40 px-2 py-1 text-center font-medium text-rust">
              {t(d, "offer_doc.draft_note")}
            </p>
          )}

          {/* Client (left) and company (right). */}
          <section className="mt-[10mm] grid grid-cols-2 gap-8">
            <div className="text-[13px] leading-normal">
              <p>{t(d, "offer_doc.for")}</p>
              <p className="uppercase">{c.name}</p>
              {c.address && <p>{c.address}</p>}
              {(c.building || c.floor) && <p>{[c.building, c.floor].filter(Boolean).join(", ")}</p>}
              {c.phone && (
                <p>
                  {t(d, "offer_doc.phone_no")}: {c.phone}
                </p>
              )}
              {c.email && <p>{c.email}</p>}
              {c.vatNumber && (
                <p>
                  {t(d, "offer_doc.vat_no")}: {c.vatNumber}
                </p>
              )}
            </div>
            <div className="justify-self-end text-[11px] text-[#231f20]/80">
              <p className="mb-1 text-[13px] text-[#231f20]">{co.name}</p>
              <p>
                {t(d, "offer_doc.nui")}: {co.nui} / {t(d, "offer_doc.vat_no")}: {co.vatNumber}
              </p>
              <p>
                {t(d, "offer_doc.phone")}: {co.phone}
              </p>
              <p>
                {t(d, "offer_doc.email")}: {co.email}
              </p>
              <p>
                {t(d, "offer_doc.address")}: {co.address}
              </p>
            </div>
          </section>

          {/* Offer facts. */}
          <section className="mt-[10mm] flex items-end justify-between gap-6 text-[12px]">
            <div>
              <p>
                {t(d, "offer_doc.doc_no")}: {o.number ?? t(d, "offer_doc.draft_no", { id: o.id })}
              </p>
              <p>
                {t(d, "offer_doc.offer_date")}: {numeric(now)}
              </p>
              <p>
                {t(d, "offer_doc.salesperson")}: {o.salesperson}
              </p>
              {r.designer && (
                <p>
                  {t(d, "offer_doc.designer")}: {r.designer}
                </p>
              )}
            </div>
            <div className="text-right">
              {r.deliveryText && (
                <p>
                  {t(d, "offer_doc.delivery")}: {r.deliveryText}
                </p>
              )}
              <p>
                {t(d, "offer_doc.valid_until")}: {validUntil}
              </p>
            </div>
          </section>

          {/* Product table. */}
          <table className="mt-2 w-full border-separate border-spacing-y-[3px] border-t-[3px] border-[#231f20]">
            <thead>
              <tr className="text-left text-[10px] uppercase">
                <th className={`${cell} font-normal`}>{t(d, "offer_doc.code")}</th>
                <th className={`${cell} font-normal`}>{t(d, "offer_doc.product")}</th>
                <th className={`${cell} text-center font-normal`}>{t(d, "offer_doc.qty")}</th>
                <th className={`${cell} text-center font-normal`}>{t(d, "offer_doc.unit")}</th>
                <th className={`${cell} text-right font-normal`}>
                  {t(d, isExport ? "offer_doc.export_price" : "offer_doc.base_price")}
                </th>
                <th className={`${cell} text-right font-normal`}>
                  {t(d, "offer_doc.discount_pct")}
                </th>
                <th className={`${cell} text-right font-normal`}>
                  {t(d, "offer_doc.after_discount")}
                </th>
              </tr>
            </thead>
            <tbody>
              {o.lines.map((l, i) => {
                const groupStart = l.groupLabel && l.groupLabel !== o.lines[i - 1]?.groupLabel;
                return [
                  groupStart ? (
                    <tr key={`g${l.id}`} className="break-inside-avoid">
                      <td
                        colSpan={7}
                        className="px-2 pt-2 text-[10px] font-semibold tracking-wide uppercase"
                      >
                        {l.groupLabel}
                      </td>
                    </tr>
                  ) : null,
                  <tr key={l.id} className="break-inside-avoid bg-[#5b5c5c]/15 align-top">
                    <td className={`${cell} text-[#231f20]/75`}>{l.displayCode ?? ""}</td>
                    <td className={cell}>
                      <p className="font-medium">{l.name}</p>
                      <div className="text-[9.5px] text-[#231f20]/75">
                        {l.dimensionsText && <p>*{l.dimensionsText}</p>}
                        {l.components.map((x, k) => (
                          <p key={k}>
                            *{x.qty} × {x.name}
                            {x.code ? ` (${x.code})` : ""}
                          </p>
                        ))}
                        {l.material && (
                          <p>
                            *
                            {t(
                              d,
                              l.material === "leather" ? "offer_doc.leather" : "offer_doc.fabric",
                            )}
                            {l.materialText ? ` ${l.materialText}` : ""}
                          </p>
                        )}
                        {l.options
                          .filter((x) => x.group !== "size" || x.priceMinor > 0)
                          .map((x) => (
                            <p key={x.group}>
                              *{t(d, `offer_doc.option_${x.group}` as MessageKey)}: {x.label}
                              {x.priceMinor > 0
                                ? ` (+${fmt(x.priceMinor)})`
                                : x.priceMinor < 0
                                  ? ` (−${fmt(-x.priceMinor)})`
                                  : ""}
                            </p>
                          ))}
                        {l.description?.split("\n").map((x, k) => (
                          <p key={`d${k}`}>*{x}</p>
                        ))}
                      </div>
                    </td>
                    <td className={`${cell} text-center tabular-nums`}>{l.qty}</td>
                    <td className={`${cell} text-center`}>
                      {t(d, l.unitCode === "set" ? "offer_doc.unit_set" : "offer_doc.unit_piece")}
                    </td>
                    <td className={`${cell} text-right tabular-nums`}>{fmt(l.unitPriceMinor)}</td>
                    <td className={`${cell} text-right tabular-nums`}>
                      {l.discountBp ? `${pct(l.discountBp)} %` : "0"}
                    </td>
                    <td className={`${cell} text-right text-[12px] tabular-nums`}>
                      {fmt(l.netMinor)}
                    </td>
                  </tr>,
                ];
              })}
            </tbody>
          </table>

          {/* Totals. */}
          <section className="mt-[8mm] break-inside-avoid">
            <div className="flex items-end justify-between gap-6 border-b-[3px] border-[#231f20] pb-2">
              <p className="text-[13px]">
                {isExport
                  ? t(d, "offer_doc.vat_export")
                  : t(d, "offer_doc.vat_rate", { rate: pct(r.vatRateBp) })}
              </p>
              <dl className="grid grid-cols-[auto_auto] gap-x-3 text-right text-[13px] uppercase">
                {o.totals.groups.length > 1 &&
                  o.totals.groups.map((g) => (
                    <div key={g.label} className="contents text-[11px]">
                      <dt>{g.label}:</dt>
                      <dd className="tabular-nums">{fmt(g.netMinor)}</dd>
                    </div>
                  ))}
                {o.totals.lineDiscountMinor + o.totals.extraDiscountMinor > 0 && (
                  <>
                    <dt>{t(d, "offer_doc.total_before")}:</dt>
                    <dd className="tabular-nums">{fmt(o.totals.grossMinor)}</dd>
                    <dt>{t(d, "offer_doc.discount")}:</dt>
                    <dd className="tabular-nums">
                      −{fmt(o.totals.lineDiscountMinor + o.totals.extraDiscountMinor)}
                    </dd>
                  </>
                )}
                {!isExport && (
                  <>
                    <dt>{t(d, "offer_doc.total_net")}:</dt>
                    <dd className="tabular-nums">{fmt(o.totals.totalMinor - o.totals.vatMinor)}</dd>
                    <dt>{t(d, "offer_doc.vat")}:</dt>
                    <dd className="tabular-nums">{fmt(o.totals.vatMinor)}</dd>
                  </>
                )}
              </dl>
            </div>
            <p className="mt-3 text-right font-[family-name:var(--font-sans)] text-[24px] font-bold uppercase">
              {t(d, "offer_doc.to_pay")}: {fmt(o.totals.totalMinor)}
            </p>
            <p className="mt-1 text-right text-[12px]">
              {t(d, "offer_doc.advance", { rate: pct(r.advanceBp) })}: {fmt(o.totals.advanceMinor)}{" "}
              · {t(d, "offer_doc.remaining")}: {fmt(o.totals.remainingMinor)}
            </p>
          </section>

          {/* Notes and terms. */}
          <section className="mt-[6mm] break-inside-avoid text-[10px]">
            {r.notes && (
              <p className="mb-2 whitespace-pre-line">
                <span className="font-semibold">{t(d, "offer_doc.notes")}:</span> {r.notes}
              </p>
            )}
            <p>
              {t(d, "offer_doc.terms", {
                advance: pct(r.advanceBp),
                rest: pct(10_000 - r.advanceBp),
              })}
            </p>
            <p className="mt-1 font-semibold">
              {t(d, "offer_doc.validity", { days: r.validDays })}
            </p>
            <p className="mt-1">{t(d, "offer_doc.remark")}</p>
          </section>

          {/* Signatures only on final offers (ADR-013). */}
          {!draft && (
            <section className="mt-auto grid grid-cols-2 gap-24 pt-[12mm] text-[14px] break-inside-avoid">
              {[co.signatureName, t(d, "offer_doc.buyer_sig")].map((who) => (
                <div key={who}>
                  <p>{who}:</p>
                  <p className="mt-[10mm] border-b border-[#231f20]" />
                </div>
              ))}
            </section>
          )}
        </div>

        {/* Bank footer. */}
        <footer className="relative mt-auto bg-[#5b5c5c] px-[6mm] pt-[4mm] pb-[3mm] text-white print:fixed print:inset-x-0 print:bottom-0">
          {isExport ? (
            <div className="grid grid-cols-2 gap-6 text-[10px]">
              {co.exportBanks.map((b) => (
                <p key={b.iban}>
                  <strong>{b.bank}</strong> · IBAN {b.iban} · {t(d, "offer_doc.swift")} {b.swift}
                  <br />
                  {b.address}
                </p>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(3,auto)] justify-between gap-x-6 gap-y-0.5 text-[10px] font-bold">
              {co.banks.map((b) => (
                <p key={b.iban} className="grid grid-cols-[6.5rem_auto] gap-2">
                  <span className="text-right">{b.bank}</span>
                  <span className="tabular-nums">{b.iban}</span>
                </p>
              ))}
            </div>
          )}
          <div className="mt-3 text-center text-[8.5px] leading-relaxed text-white/90">
            <p>{co.web}</p>
            <p>
              {co.email} | {co.phone}
            </p>
            <p>{co.headquarters}</p>
          </div>
        </footer>
      </article>
    </div>
  );
}
