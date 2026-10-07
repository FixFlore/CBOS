import { notFound } from "next/navigation";
import { ClientFields, Flash } from "@/components/offers/shared";
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  SectionTitle,
  inputClass,
} from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { createClientAction } from "@/server/actions/offers";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { myShowrooms } from "@/server/usecases/access";
import { listClients } from "@/server/usecases/offers";

// Clients: search, open one (details + offers), or add a new one.

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "") // accents (ë → e, ç → c)
    .replace(/[\s\-/]/g, "");

export default async function ClientsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ok?: string; error?: string; q?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "customers.view")) notFound();
  const dict = getDictionary(locale);
  const { ok, error, q = "" } = await searchParams;
  const query = norm(q);
  const clients = listClients(ctx).filter(
    (c) =>
      !query ||
      norm([c.name, c.phone, c.email, c.address].filter(Boolean).join(" ")).includes(query),
  );

  return (
    <>
      <PageHeader title={t(dict, "clients.title")} subtitle={t(dict, "clients.subtitle")} />
      <Flash dict={dict} ok={ok} error={error} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <section>
          <form className="mb-4" role="search">
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder={t(dict, "clients.search")}
              aria-label={t(dict, "clients.search")}
              className={inputClass}
            />
          </form>
          {clients.length === 0 ? (
            <EmptyState title={t(dict, q ? "clients.no_match" : "clients.empty")} />
          ) : (
            <ul className="flex flex-col divide-y divide-line border-y border-line">
              {clients.map((c) => (
                <li key={c.id}>
                  <a
                    href={`/${locale}/clients/${c.id}`}
                    className="flex min-h-14 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-2 py-3 hover:bg-sand/40"
                  >
                    <span>
                      <span className="font-medium">{c.name}</span>
                      {c.type === "company" && (
                        <span className="ml-2 text-xs text-stone">
                          {t(dict, "clients.company")}
                        </span>
                      )}
                    </span>
                    <span className="text-sm text-stone">
                      {[c.phone, c.address].filter(Boolean).join(" · ")}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
        {can(ctx, "customers.create") && (
          <section>
            <SectionTitle>{t(dict, "clients.create_title")}</SectionTitle>
            <Card>
              <form action={createClientAction} className="flex flex-col gap-4">
                <input type="hidden" name="locale" value={locale} />
                <ClientFields dict={dict} showrooms={myShowrooms(ctx)} />
                <Button type="submit" className="self-start">
                  {t(dict, "clients.create_submit")}
                </Button>
              </form>
            </Card>
          </section>
        )}
      </div>
    </>
  );
}
