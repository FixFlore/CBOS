import { notFound } from "next/navigation";
import { ClearCart } from "@/components/offers/cart-view";
import { Flash } from "@/components/offers/shared";
import {
  Badge,
  Button,
  Card,
  Field,
  PageHeader,
  SectionTitle,
  inputClass,
} from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { formatMoney, money } from "@/lib/shared/money";
import {
  addCatalogLineAction,
  addCustomLineAction,
  discardDraftAction,
  removeLineAction,
  updateLineAction,
  updateOfferDetailsAction,
} from "@/server/actions/offers";
import { requirePrincipal } from "@/server/auth/request-context";
import { isAppError } from "@/server/errors";
import { getOffer, listOfferCatalog } from "@/server/usecases/offers";

// Draft offer editor, laid out like Ciao Berto's current offer (client box, product table,
// totals with advance). Send, number and PDF arrive in step 2/3 (ADR-029).

export default async function OfferPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ ok?: string; error?: string; cart?: string }>;
}) {
  const { locale: raw, id } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  let o;
  try {
    o = getOffer(ctx, Number(id));
  } catch (e) {
    if (isAppError(e) && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const { ok, error, cart } = await searchParams;
  const catalog = o.canEdit ? listOfferCatalog(ctx) : [];
  const fmt = (minor: number) => formatMoney(money(minor, o.currency), 2, locale);
  const pct = (bp: number) =>
    new Intl.NumberFormat(locale === "sq" ? "sq-AL" : "en-GB", { maximumFractionDigits: 2 }).format(
      bp / 100,
    );
  const pctInput = (bp: number) => (bp ? pct(bp) : "");
  const isExport = o.kind === "export";
  const r = o.revision;
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="offerId" value={o.id} />
      <input type="hidden" name="version" value={r.version} />
    </>
  );
  const title = o.number ?? t(dict, "offers.draft_label", { id: o.id });
  const c = o.client;

  return (
    <>
      <PageHeader
        eyebrow={t(dict, isExport ? "offers.export" : "offers.domestic")}
        title={`${title} — ${c.name}`}
        actions={
          <div className="flex items-center gap-4">
            <Badge tone={r.status === "draft" ? "warn" : "neutral"}>
              {t(dict, `offers.status_${r.status}`)}
            </Badge>
            {o.lines.length > 0 && (
              <a
                href={`/${locale}/offer-print/${o.id}`}
                className="inline-flex min-h-11 items-center rounded-[var(--radius-card)] border border-line bg-paper px-5 text-sm tracking-wide hover:border-bronze hover:text-bronze-dark"
              >
                {t(dict, "offers.open_pdf")}
              </a>
            )}
          </div>
        }
      />
      <Flash dict={dict} ok={ok} error={error} />
      {cart === "done" && <ClearCart />}
      {r.status === "discarded" && (
        <p className="mb-6 text-sm text-stone">{t(dict, "offers.discarded_note")}</p>
      )}
      {r.status === "draft" && !o.canEdit && (
        <p className="mb-6 text-sm text-stone">{t(dict, "offers.read_only")}</p>
      )}

      {/* Client and offer details (the header of the real offer). */}
      <div className="mb-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle>{t(dict, "offers.client")}</SectionTitle>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {(
              [
                ["clients.name", c.name],
                ["clients.phone", c.phone],
                ["clients.address", c.address],
                ["clients.building", c.building],
                ["clients.floor", c.floor],
                ["clients.vat", c.vatNumber],
                ["clients.email", c.email],
              ] as const
            )
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-stone">{t(dict, k)}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            <dt className="text-stone">{t(dict, "offers.salesperson")}</dt>
            <dd>{o.salesperson}</dd>
          </dl>
        </Card>
        <Card>
          <SectionTitle>{t(dict, "offers.details")}</SectionTitle>
          <form action={updateOfferDetailsAction} className="grid gap-4 sm:grid-cols-2">
            {hidden}
            <Field label={t(dict, "offers.designer")}>
              <input
                name="designer"
                defaultValue={r.designer ?? ""}
                disabled={!o.canEdit}
                className={inputClass}
              />
            </Field>
            <Field label={t(dict, "offers.delivery")}>
              <input
                name="deliveryText"
                defaultValue={r.deliveryText ?? ""}
                placeholder={t(dict, "offers.delivery_hint")}
                disabled={!o.canEdit}
                className={inputClass}
              />
            </Field>
            <Field label={t(dict, "offers.extra_discount")}>
              <input
                name="extraDiscount"
                inputMode="decimal"
                defaultValue={
                  r.extraDiscountMinor
                    ? String(r.extraDiscountMinor / 100).replace(".", locale === "sq" ? "," : ".")
                    : ""
                }
                disabled={!o.canEdit}
                className={inputClass}
              />
            </Field>
            <Field label={t(dict, "offers.notes")}>
              <textarea
                name="notes"
                rows={2}
                defaultValue={r.notes ?? ""}
                disabled={!o.canEdit}
                className={`${inputClass} py-2`}
              />
            </Field>
            {o.canEdit && (
              <Button type="submit" variant="secondary" className="self-start">
                {t(dict, "offers.save_details")}
              </Button>
            )}
          </form>
        </Card>
      </div>

      {/* Product table. */}
      <SectionTitle>{t(dict, "offers.lines")}</SectionTitle>
      {o.lines.length === 0 ? (
        <p className="mb-8 text-sm text-stone">{t(dict, "offers.no_lines")}</p>
      ) : (
        <div className="mb-8 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="eyebrow text-left">
              <tr className="border-b border-line">
                <th className="py-3 pr-3 font-normal">Nr.</th>
                <th className="py-3 pr-3 font-normal">{t(dict, "offers.code")}</th>
                <th className="py-3 pr-3 font-normal">{t(dict, "offers.product")}</th>
                <th className="py-3 pr-3 text-right font-normal">{t(dict, "offers.qty")}</th>
                <th className="py-3 pr-3 text-right font-normal">
                  {t(dict, isExport ? "offers.export_price" : "offers.base_price")}
                </th>
                <th className="py-3 pr-3 text-right font-normal">
                  {t(dict, "offers.discount_pct")}
                </th>
                <th className="py-3 text-right font-normal">{t(dict, "offers.after_discount")}</th>
              </tr>
            </thead>
            <tbody>
              {o.lines.map((l, i) => (
                <tr key={l.id} className="border-b border-line/60 align-top">
                  <td className="py-3 pr-3">{i + 1}</td>
                  <td className="py-3 pr-3">{l.displayCode ?? "—"}</td>
                  <td className="py-3 pr-3">
                    <p className="font-medium">
                      {l.name}
                      {l.kind === "custom" && (
                        <span className="ml-2">
                          <Badge tone="warn">{t(dict, "offers.custom")}</Badge>
                        </span>
                      )}
                    </p>
                    <ul className="text-xs text-stone">
                      {l.groupLabel && <li className="eyebrow">{l.groupLabel}</li>}
                      {l.dimensionsText && <li>*{l.dimensionsText}</li>}
                      {l.components.map((x, k) => (
                        <li key={k}>
                          *{x.qty} × {x.name}
                          {x.code ? ` (${x.code})` : ""}
                        </li>
                      ))}
                      {l.material && (
                        <li>
                          *{t(dict, `offers.${l.material}`)}
                          {l.materialText ? ` ${l.materialText}` : ""}
                        </li>
                      )}
                      {l.options
                        .filter((x) => x.group !== "size" || x.priceMinor > 0)
                        .map((x) => (
                          <li key={x.group}>
                            *{t(dict, `offers.option_${x.group}`)}: {x.label}
                            {x.priceMinor > 0
                              ? ` (+${fmt(x.priceMinor)})`
                              : x.standard
                                ? ` (${t(dict, "offers.option_standard")})`
                                : ""}
                          </li>
                        ))}
                      {l.description?.split("\n").map((d, k) => (
                        <li key={`d${k}`}>*{d}</li>
                      ))}
                    </ul>
                    {o.canEdit && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs text-bronze-dark">
                          {t(dict, "offers.edit_line")}
                        </summary>
                        <form action={updateLineAction} className="mt-2 grid gap-3 sm:grid-cols-2">
                          {hidden}
                          <input type="hidden" name="lineId" value={l.id} />
                          <Field label={t(dict, "offers.qty")}>
                            <input
                              name="qty"
                              type="number"
                              min={1}
                              step={1}
                              defaultValue={l.qty}
                              required
                              className={inputClass}
                            />
                          </Field>
                          <Field label={t(dict, "offers.discount_pct")}>
                            <input
                              name="discount"
                              inputMode="decimal"
                              defaultValue={pctInput(l.discountBp)}
                              className={inputClass}
                            />
                          </Field>
                          <Field label={t(dict, "offers.group")}>
                            <input
                              name="groupLabel"
                              defaultValue={l.groupLabel ?? ""}
                              className={inputClass}
                            />
                          </Field>
                          {l.kind !== "custom" && (
                            <Field label={t(dict, "offers.material_text")}>
                              <input
                                name="materialText"
                                defaultValue={l.materialText ?? ""}
                                className={inputClass}
                              />
                            </Field>
                          )}
                          <div className="sm:col-span-2">
                            <Field label={t(dict, "offers.description")}>
                              <textarea
                                name="description"
                                rows={2}
                                defaultValue={l.description ?? ""}
                                className={`${inputClass} py-2`}
                              />
                            </Field>
                          </div>
                          <Button type="submit" variant="secondary" className="self-start">
                            {t(dict, "offers.save_line")}
                          </Button>
                        </form>
                        <form action={removeLineAction} className="mt-2">
                          {hidden}
                          <input type="hidden" name="lineId" value={l.id} />
                          <Button type="submit" variant="danger">
                            {t(dict, "offers.remove_line")}
                          </Button>
                        </form>
                      </details>
                    )}
                  </td>
                  <td className="py-3 pr-3 text-right tabular-nums">{l.qty}</td>
                  <td className="py-3 pr-3 text-right tabular-nums">{fmt(l.unitPriceMinor)}</td>
                  <td className="py-3 pr-3 text-right tabular-nums">
                    {l.discountBp ? `${pct(l.discountBp)} %` : "—"}
                  </td>
                  <td className="py-3 text-right tabular-nums">{fmt(l.netMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        {/* Adding lines. */}
        <div className="flex flex-col gap-6">
          {o.canEdit && (
            <Card>
              <SectionTitle>{t(dict, "offers.add_catalog")}</SectionTitle>
              <form action={addCatalogLineAction} className="grid gap-4 sm:grid-cols-2">
                {hidden}
                <div className="sm:col-span-2">
                  <Field label={t(dict, "offers.product")}>
                    <select
                      name="sellableId"
                      required
                      defaultValue=""
                      className={`${inputClass} w-full min-w-0`}
                    >
                      <option value="" disabled>
                        {t(dict, "offers.choose_product")}
                      </option>
                      {catalog.map((p) => (
                        <optgroup
                          key={p.productId}
                          label={`${p.name}${p.leatherOnly ? ` (${t(dict, "offers.leather_only")})` : ""}`}
                        >
                          {p.items.map((it) => (
                            <option key={it.sellableId} value={it.sellableId}>
                              {p.name} — {it.label[locale]}
                              {it.code ? ` · ${it.code}` : ""} ·{" "}
                              {it.fabricMinor !== null
                                ? `${t(dict, "offers.fabric")} ${fmt(it.fabricMinor)} / `
                                : ""}
                              {t(dict, "offers.leather")} {fmt(it.leatherMinor)}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </Field>
                </div>
                <fieldset className="flex flex-col gap-1">
                  <legend className="eyebrow mb-1.5">{t(dict, "offers.material")}</legend>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="radio" name="material" value="fabric" defaultChecked />
                    {t(dict, "offers.fabric")}
                  </label>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="radio" name="material" value="leather" />
                    {t(dict, "offers.leather")}
                  </label>
                </fieldset>
                <Field label={t(dict, "offers.material_text")}>
                  <input
                    name="materialText"
                    placeholder={t(dict, "offers.material_text_hint")}
                    className={inputClass}
                  />
                </Field>
                <Field label={t(dict, "offers.qty")}>
                  <input
                    name="qty"
                    type="number"
                    min={1}
                    step={1}
                    defaultValue={1}
                    required
                    className={inputClass}
                  />
                </Field>
                <Field label={t(dict, "offers.discount_pct")}>
                  <input
                    name="discount"
                    inputMode="decimal"
                    placeholder="0"
                    className={inputClass}
                  />
                </Field>
                <Field label={t(dict, "offers.group")}>
                  <input
                    name="groupLabel"
                    placeholder={t(dict, "offers.group_hint")}
                    className={inputClass}
                  />
                </Field>
                <Field label={t(dict, "offers.description")}>
                  <textarea name="description" rows={2} className={`${inputClass} py-2`} />
                </Field>
                <Button type="submit" className="self-start">
                  {t(dict, "offers.add")}
                </Button>
              </form>
            </Card>
          )}
          {o.canEdit && (
            <Card>
              <details>
                <summary className="cursor-pointer">
                  <span className="eyebrow">{t(dict, "offers.add_custom")}</span>
                  <span className="ml-2 text-xs text-stone">{t(dict, "offers.custom_hint")}</span>
                </summary>
                <form action={addCustomLineAction} className="mt-4 grid gap-4 sm:grid-cols-2">
                  {hidden}
                  <Field label={t(dict, "offers.custom_name")}>
                    <input name="name" required className={inputClass} />
                  </Field>
                  <Field label={t(dict, "offers.unit_price")}>
                    <input name="price" inputMode="decimal" required className={inputClass} />
                  </Field>
                  <Field label={t(dict, "offers.qty")}>
                    <input
                      name="qty"
                      type="number"
                      min={1}
                      step={1}
                      defaultValue={1}
                      required
                      className={inputClass}
                    />
                  </Field>
                  <Field label={t(dict, "offers.discount_pct")}>
                    <input
                      name="discount"
                      inputMode="decimal"
                      placeholder="0"
                      className={inputClass}
                    />
                  </Field>
                  <Field label={t(dict, "offers.group")}>
                    <input
                      name="groupLabel"
                      placeholder={t(dict, "offers.group_hint")}
                      className={inputClass}
                    />
                  </Field>
                  <Field label={t(dict, "offers.description")}>
                    <textarea name="description" rows={2} className={`${inputClass} py-2`} />
                  </Field>
                  <Button type="submit" variant="secondary" className="self-start">
                    {t(dict, "offers.add")}
                  </Button>
                </form>
              </details>
            </Card>
          )}
          <p className="text-xs text-stone">{t(dict, "offers.terms", { days: r.validDays })}</p>
        </div>

        {/* Totals, as on the real offer. */}
        <Card className="self-start">
          <SectionTitle>{t(dict, "offers.totals")}</SectionTitle>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
            {o.totals.groups.map((g) => (
              <div key={g.label} className="contents text-stone">
                <dt>{g.label}</dt>
                <dd className="text-right tabular-nums">{fmt(g.netMinor)}</dd>
              </div>
            ))}
            <dt>{t(dict, "offers.total_before")}</dt>
            <dd className="text-right tabular-nums">{fmt(o.totals.grossMinor)}</dd>
            <dt>{t(dict, "offers.line_discounts")}</dt>
            <dd className="text-right tabular-nums">({fmt(o.totals.lineDiscountMinor)})</dd>
            <dt>{t(dict, "offers.extra")}</dt>
            <dd className="text-right tabular-nums">({fmt(o.totals.extraDiscountMinor)})</dd>
            <dt className="border-t border-line pt-2 font-medium">
              {t(dict, "offers.total_after")}
            </dt>
            <dd className="border-t border-line pt-2 text-right text-lg tabular-nums">
              {fmt(o.totals.totalMinor)}
            </dd>
            <dt className="text-xs text-stone">
              {isExport
                ? t(dict, "offers.vat_export")
                : t(dict, "offers.vat_included", { rate: pct(r.vatRateBp) })}
            </dt>
            <dd className="text-right text-xs text-stone tabular-nums">
              {isExport ? "" : fmt(o.totals.vatMinor)}
            </dd>
            <dt>{t(dict, "offers.advance", { rate: pct(r.advanceBp) })}</dt>
            <dd className="text-right tabular-nums">{fmt(o.totals.advanceMinor)}</dd>
            <dt>{t(dict, "offers.remaining")}</dt>
            <dd className="text-right tabular-nums">{fmt(o.totals.remainingMinor)}</dd>
          </dl>
          <div className="mt-4 border-t border-line pt-4 text-sm">
            <p className="text-xs text-stone">
              {t(dict, "offers.effective_discount", { pct: pct(o.totals.effectiveDiscountBp) })}
            </p>
            {o.approvalReasons.length ? (
              <div className="mt-2 rounded-[var(--radius-card)] bg-amber/10 px-3 py-2 text-amber">
                <p>{t(dict, "offers.approval_title")}:</p>
                <ul className="list-disc pl-5 text-xs">
                  {o.approvalReasons.map((x) => (
                    <li key={x}>
                      {t(dict, `offers.reason_${x}`, { limit: pct(o.discountLimitBp) })}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-2 text-xs text-moss">{t(dict, "offers.no_approval")}</p>
            )}
            <p className="mt-3 text-xs text-stone">{t(dict, "offers.step_note")}</p>
          </div>
          {o.canEdit && (
            <form action={discardDraftAction} className="mt-4">
              {hidden}
              <Button type="submit" variant="ghost" className="px-0 text-rust">
                {t(dict, "offers.discard")}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </>
  );
}
