import { notFound } from "next/navigation";
import { ClientFields, Flash } from "@/components/offers/shared";
import {
  Button,
  Card,
  Field,
  PageHeader,
  SectionTitle,
  inputClass,
} from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { createClientAction, createOfferAction } from "@/server/actions/offers";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { myShowrooms } from "@/server/usecases/access";
import { listClients } from "@/server/usecases/offers";

export default async function NewOfferPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ok?: string; error?: string; client?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "offers.create")) notFound();
  const dict = getDictionary(locale);
  const rooms = myShowrooms(ctx);
  const clients = listClients(ctx);
  const { ok, error, client } = await searchParams;

  return (
    <>
      <PageHeader title={t(dict, "offers.new")} />
      <Flash dict={dict} ok={ok} error={error} />
      <div className="grid gap-8 xl:grid-cols-2">
        <section>
          <SectionTitle>{t(dict, "offers.new")}</SectionTitle>
          <Card>
            <form action={createOfferAction} className="flex flex-col gap-4">
              <input type="hidden" name="locale" value={locale} />
              <Field label={t(dict, "offers.client")}>
                <select name="clientId" required defaultValue={client ?? ""} className={inputClass}>
                  <option value="" disabled>
                    {t(dict, "offers.choose_client")}
                  </option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.phone ? ` — ${c.phone}` : ""}
                    </option>
                  ))}
                </select>
              </Field>
              <fieldset className="flex flex-col gap-2">
                <legend className="eyebrow mb-1.5">{t(dict, "offers.kind")}</legend>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="radio" name="kind" value="domestic" defaultChecked />
                  {t(dict, "offers.domestic")}
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="radio" name="kind" value="export" />
                  {t(dict, "offers.export")}
                  <span className="text-xs text-stone">— {t(dict, "offers.export_hint")}</span>
                </label>
              </fieldset>
              <Button type="submit" className="self-start">
                {t(dict, "offers.create")}
              </Button>
            </form>
          </Card>
        </section>
        <section>
          <SectionTitle>{t(dict, "offers.or_new_client")}</SectionTitle>
          <Card>
            <form action={createClientAction} className="flex flex-col gap-4">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="return" value="offers" />
              <ClientFields dict={dict} showrooms={rooms} />
              <Button type="submit" variant="secondary" className="self-start">
                {t(dict, "clients.create_submit")}
              </Button>
            </form>
          </Card>
        </section>
      </div>
    </>
  );
}
