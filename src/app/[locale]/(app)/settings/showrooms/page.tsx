import { notFound } from "next/navigation";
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
import { createShowroomAction, updateShowroomAction } from "@/server/actions/settings";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { listShowroomsFor } from "@/server/usecases/access";

// Settings → Showrooms (ADR-031). Showrooms are never deleted; inactive ones take no new data.

export default async function ShowroomsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "showroom.view")) notFound();
  const dict = getDictionary(locale);
  const rooms = listShowroomsFor(ctx);
  const canManage = can(ctx, "showroom.manage");
  const { ok, error } = await searchParams;

  return (
    <>
      <PageHeader eyebrow={t(dict, "nav.settings")} title={t(dict, "settings.showrooms")} />
      <Flash dict={dict} ok={ok} error={error} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <ul className="flex flex-col gap-4">
          {rooms.map((s) => (
            <li key={s.id}>
              <Card>
                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium">{s.name}</p>
                  <Badge tone={s.active ? "good" : "neutral"}>
                    {t(dict, s.active ? "users.status_active" : "users.status_disabled")}
                  </Badge>
                </div>
                {s.address && <p className="mt-1 text-sm text-stone">{s.address}</p>}
                {canManage && (
                  <form action={updateShowroomAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={s.id} />
                    <Field label={t(dict, "settings.showroom_name")}>
                      <input name="name" defaultValue={s.name} required className={inputClass} />
                    </Field>
                    <Field label={t(dict, "clients.address")}>
                      <input name="address" defaultValue={s.address ?? ""} className={inputClass} />
                    </Field>
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                      <input type="checkbox" name="active" defaultChecked={s.active} />
                      {t(dict, "users.status_active")}
                    </label>
                    <Button type="submit" variant="secondary" className="self-start">
                      {t(dict, "users.save")}
                    </Button>
                  </form>
                )}
              </Card>
            </li>
          ))}
        </ul>
        {canManage && (
          <Card className="self-start">
            <SectionTitle>{t(dict, "settings.new_showroom")}</SectionTitle>
            <form action={createShowroomAction} className="flex flex-col gap-4">
              <input type="hidden" name="locale" value={locale} />
              <Field label={t(dict, "settings.showroom_name")}>
                <input name="name" required className={inputClass} />
              </Field>
              <Field label={t(dict, "clients.address")}>
                <input name="address" className={inputClass} />
              </Field>
              <Button type="submit" className="self-start">
                {t(dict, "settings.create_showroom")}
              </Button>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}
