import { notFound } from "next/navigation";
import { Flash } from "@/components/offers/shared";
import {
  Button,
  Card,
  Field,
  PageHeader,
  SectionTitle,
  inputClass,
} from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale, type MessageKey } from "@/lib/shared/i18n";
import { setCompanyImageAction, updateCompanyAction } from "@/server/actions/settings";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { COMPANY_IMAGES, getCompanySettings } from "@/server/usecases/company";

// Settings → Company (ADR-035): brand, legal details, banks and logos of the company running
// this install. Sent offers keep the details they were sent with (ADR-013).

const TEXT_FIELDS = [
  ["productName", "company.product_name"],
  ["name", "company.name"],
  ["slogan", "company.slogan"],
  ["legalName", "company.legal_name"],
  ["signatureName", "company.signature_name"],
  ["address", "company.address"],
  ["headquarters", "company.headquarters"],
  ["nui", "company.nui"],
  ["vatNumber", "company.vat_number"],
  ["phone", "company.phone"],
  ["email", "company.email"],
  ["web", "company.web"],
] as const;

export default async function CompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "company.manage")) notFound();
  const dict = getDictionary(locale);
  const c = getCompanySettings(ctx);
  const { ok, error } = await searchParams;

  return (
    <>
      <PageHeader
        eyebrow={t(dict, "nav.settings")}
        title={t(dict, "settings.company")}
        subtitle={t(dict, "company.subtitle")}
      />
      <Flash dict={dict} ok={ok} error={error} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <Card>
          <form action={updateCompanyAction} className="grid gap-4 md:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            {TEXT_FIELDS.map(([key, label]) => (
              <Field key={key} label={t(dict, label)}>
                <input
                  name={key}
                  defaultValue={c[key]}
                  required={key === "productName" || key === "name"}
                  className={inputClass}
                />
              </Field>
            ))}
            <Field label={t(dict, "company.accent")}>
              <input type="color" name="accent" defaultValue={c.accent} className="h-11 w-20" />
            </Field>
            <div className="md:col-span-2">
              <Field label={t(dict, "company.banks")}>
                <textarea
                  name="banks"
                  rows={6}
                  defaultValue={c.banks.map((b) => `${b.bank} | ${b.iban}`).join("\n")}
                  className={inputClass}
                />
              </Field>
              <p className="mt-1 text-xs text-stone">{t(dict, "company.banks_hint")}</p>
            </div>
            <div className="md:col-span-2">
              <Field label={t(dict, "company.export_banks")}>
                <textarea
                  name="exportBanks"
                  rows={4}
                  defaultValue={c.exportBanks
                    .map((b) => `${b.bank} | ${b.iban} | ${b.swift} | ${b.address}`)
                    .join("\n")}
                  className={inputClass}
                />
              </Field>
              <p className="mt-1 text-xs text-stone">{t(dict, "company.export_banks_hint")}</p>
            </div>
            <Button type="submit" className="self-start">
              {t(dict, "users.save")}
            </Button>
          </form>
        </Card>

        <div className="flex flex-col gap-4">
          {COMPANY_IMAGES.map((field) => (
            <Card key={field}>
              <SectionTitle>{t(dict, `company.image_${field}` as MessageKey)}</SectionTitle>
              {c[field] ? (
                <div
                  className={field === "logoOnDark" ? "rounded bg-ink p-4" : "rounded bg-ivory p-4"}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- data URL from settings */}
                  <img src={c[field]} alt="" className="mx-auto max-h-24 w-auto" />
                </div>
              ) : (
                <p className="text-sm text-stone">{t(dict, "company.no_image")}</p>
              )}
              <form action={setCompanyImageAction} className="mt-3 flex flex-col gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="field" value={field} />
                <input
                  type="file"
                  name="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="text-sm"
                />
                {c[field] && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="remove" />
                    {t(dict, "company.remove_image")}
                  </label>
                )}
                <Button type="submit" variant="secondary" className="self-start">
                  {t(dict, "users.save")}
                </Button>
              </form>
            </Card>
          ))}
          <p className="text-xs text-stone">{t(dict, "company.images_hint")}</p>
        </div>
      </div>
    </>
  );
}
