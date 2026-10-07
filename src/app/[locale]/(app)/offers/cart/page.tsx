import { notFound } from "next/navigation";
import { CartView } from "@/components/offers/cart-view";
import { ClientPicker } from "@/components/offers/client-picker";
import { ClientFields, Flash } from "@/components/offers/shared";
import { Button, Card, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { createOfferFromCartAction } from "@/server/actions/offers";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { myShowrooms } from "@/server/usecases/access";
import { listClients } from "@/server/usecases/offers";

// New offer = the cart: products picked on catalog pages → client → "Bëj ofertën". The only way an
// offer starts; an empty cart makes an empty draft (for products not in the catalog).

export default async function CartPage({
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
      <PageHeader title={t(dict, "cart.title")} subtitle={t(dict, "cart.subtitle")} />
      <Flash dict={dict} ok={ok} error={error} />
      <form
        action={createOfferFromCartAction}
        className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]"
      >
        <input type="hidden" name="locale" value={locale} />
        <section>
          <SectionTitle>{t(dict, "cart.items")}</SectionTitle>
          <Card>
            <CartView
              catalogHref={`/${locale}/catalog`}
              labels={{
                empty: t(dict, "cart.empty"),
                remove: t(dict, "offers.remove_line"),
                decrease: t(dict, "catalog.decrease"),
                increase: t(dict, "catalog.increase"),
                fabric: t(dict, "offers.fabric"),
                leather: t(dict, "offers.leather"),
              }}
            />
          </Card>
          <p className="mt-3 text-xs text-stone">{t(dict, "cart.price_note")}</p>
        </section>
        <section className="flex flex-col gap-4">
          <SectionTitle>{t(dict, "offers.client")}</SectionTitle>
          <Card className="flex flex-col gap-4">
            <ClientPicker
              clients={clients.map((c) => ({
                id: c.id,
                name: c.name,
                phone: c.phone,
                address: c.address,
              }))}
              initialId={Number(client) || null}
              newClientFields={<ClientFields dict={dict} showrooms={rooms} />}
              labels={{
                search: t(dict, "clients.search"),
                newClient: t(dict, "clients.new"),
                change: t(dict, "clients.change"),
                noMatch: t(dict, "clients.no_match"),
                cancel: t(dict, "clients.cancel_new"),
              }}
            />
            <fieldset className="flex flex-col gap-1">
              <legend className="eyebrow mb-1.5">{t(dict, "offers.kind")}</legend>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="radio" name="kind" value="domestic" defaultChecked />
                {t(dict, "offers.domestic")}
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="radio" name="kind" value="export" />
                {t(dict, "offers.export")}
              </label>
            </fieldset>
            <Button type="submit">{t(dict, "cart.make_offer")}</Button>
          </Card>
        </section>
      </form>
    </>
  );
}
