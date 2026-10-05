import { notFound } from "next/navigation";
import { ClientFields, Flash } from "@/components/offers/shared";
import { Button, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { createClientAction, updateClientAction } from "@/server/actions/offers";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { myShowrooms } from "@/server/usecases/access";
import { listClients } from "@/server/usecases/offers";

export default async function ClientsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "customers.view")) notFound();
  const dict = getDictionary(locale);
  const rooms = myShowrooms(ctx);
  const clients = listClients(ctx);
  const { ok, error } = await searchParams;

  return (
    <>
      <PageHeader title={t(dict, "clients.title")} subtitle={t(dict, "clients.subtitle")} />
      <Flash dict={dict} ok={ok} error={error} />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <section>
          <SectionTitle>{t(dict, "clients.list_title")}</SectionTitle>
          {clients.length === 0 ? (
            <EmptyState title={t(dict, "clients.empty")} />
          ) : (
            <ul className="flex flex-col gap-3">
              {clients.map((c) => (
                <li key={c.id}>
                  <Card>
                    <details>
                      <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-2">
                        <span>
                          <span className="font-medium">{c.name}</span>{" "}
                          <span className="text-xs text-stone">{t(dict, `clients.${c.type}`)}</span>
                        </span>
                        <span className="text-sm text-stone">
                          {[c.phone, c.address].filter(Boolean).join(" · ")}
                        </span>
                      </summary>
                      {c.canEdit ? (
                        <form action={updateClientAction} className="mt-4 flex flex-col gap-4">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="version" value={c.version} />
                          <ClientFields dict={dict} c={c} showrooms={rooms} />
                          <Button type="submit" variant="secondary" className="self-start">
                            {t(dict, "clients.save")}
                          </Button>
                        </form>
                      ) : (
                        <p className="mt-3 text-xs text-stone">{t(dict, "clients.read_only")}</p>
                      )}
                    </details>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <SectionTitle>{t(dict, "clients.create_title")}</SectionTitle>
          <Card>
            <form action={createClientAction} className="flex flex-col gap-4">
              <input type="hidden" name="locale" value={locale} />
              <ClientFields dict={dict} showrooms={rooms} />
              <Button type="submit" className="self-start">
                {t(dict, "clients.create_submit")}
              </Button>
            </form>
          </Card>
        </section>
      </div>
    </>
  );
}
