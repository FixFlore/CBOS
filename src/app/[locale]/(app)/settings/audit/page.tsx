import { notFound } from "next/navigation";
import { Button, PageHeader, inputClass } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { listAuditLog } from "@/server/usecases/access";

// Settings → Audit log (ADR-031): the latest 200 events in the user's scope (all / showroom /
// own). Personal fields are stored only as "[changed]".

export default async function AuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ action?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "audit.view")) notFound();
  const dict = getDictionary(locale);
  const { action } = await searchParams;
  const rows = listAuditLog(ctx, { action: action?.slice(0, 60) });

  return (
    <>
      <PageHeader
        eyebrow={t(dict, "nav.settings")}
        title={t(dict, "settings.audit")}
        subtitle={t(dict, "settings.audit_subtitle")}
      />
      <form className="mb-6 flex items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-stone">
          {t(dict, "settings.audit_filter")}
          <input
            name="action"
            defaultValue={action ?? ""}
            placeholder="user. / offer. / price."
            className={inputClass}
          />
        </label>
        <Button type="submit" variant="secondary">
          {t(dict, "media.search_submit")}
        </Button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="eyebrow text-left">
            <tr className="border-b border-line">
              <th className="py-3 pr-4 font-normal">{t(dict, "settings.audit_when")}</th>
              <th className="py-3 pr-4 font-normal">{t(dict, "settings.audit_who")}</th>
              <th className="py-3 pr-4 font-normal">{t(dict, "settings.audit_action")}</th>
              <th className="py-3 pr-4 font-normal">{t(dict, "settings.audit_entity")}</th>
              <th className="py-3 font-normal">{t(dict, "settings.audit_details")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line/60 align-top">
                <td className="py-2 pr-4 whitespace-nowrap text-stone">
                  {r.createdAt.slice(0, 19).replace("T", " ")}
                </td>
                <td className="py-2 pr-4">{r.userName ?? t(dict, "settings.audit_system")}</td>
                <td className="py-2 pr-4 font-mono text-xs">{r.action}</td>
                <td className="py-2 pr-4 text-xs">
                  {r.entity}
                  {r.entityId ? ` #${r.entityId}` : ""}
                </td>
                <td className="max-w-md py-2 font-mono text-xs break-all text-stone">
                  {r.changes ? JSON.stringify(r.changes) : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
