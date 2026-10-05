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
import { createRoleAction, setRolePermissionsAction } from "@/server/actions/settings";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { listRolesWithPermissions } from "@/server/usecases/access";

// Settings → Roles & permissions (ADR-031). One column per role; each unlocked role is one form
// (inputs are tied to it with the `form` attribute). Locked roles (Owner) are read-only.

export default async function RolesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "roles.view")) notFound();
  const dict = getDictionary(locale);
  const { roles, permissions } = listRolesWithPermissions(ctx);
  const canManage = can(ctx, "roles.manage");
  const { ok, error } = await searchParams;
  const editable = (r: (typeof roles)[number]) => canManage && !r.locked && !r.allPermissions;
  const groups = [...new Set(permissions.map((p) => p.group))];

  return (
    <>
      <PageHeader
        eyebrow={t(dict, "nav.settings")}
        title={t(dict, "settings.roles")}
        subtitle={t(dict, "settings.roles_subtitle")}
      />
      <Flash dict={dict} ok={ok} error={error} />
      {roles.filter(editable).map((r) => (
        <form key={r.key} id={`role-${r.key}`} action={setRolePermissionsAction} className="hidden">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="roleKey" value={r.key} />
        </form>
      ))}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left">
              <th className="py-3 pr-4 font-normal text-stone">{t(dict, "settings.permission")}</th>
              {roles.map((r) => (
                <th key={r.key} className="px-2 py-3 text-center font-medium">
                  {r.name[locale]}
                  {r.allPermissions && (
                    <span className="block text-xs font-normal text-stone">
                      {t(dict, "settings.all_permissions")}
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => [
              <tr key={g}>
                <td colSpan={roles.length + 1} className="eyebrow pt-5 pb-1">
                  {t(dict, `perm_groups.${g}` as MessageKey)}
                </td>
              </tr>,
              ...permissions
                .filter((p) => p.group === g)
                .map((p) => (
                  <tr key={p.key} className="border-b border-line/60">
                    <td className="py-2 pr-4">
                      {t(dict, `perms.${p.key.replaceAll(".", "_")}` as MessageKey)}
                      <span className="block text-xs text-stone">{p.key}</span>
                    </td>
                    {roles.map((r) => {
                      const value = r.allPermissions ? "all" : (r.grants[p.key] ?? "");
                      return (
                        <td key={r.key} className="px-2 py-2 text-center">
                          {editable(r) ? (
                            <select
                              form={`role-${r.key}`}
                              name={`p:${p.key}`}
                              defaultValue={value}
                              aria-label={`${r.name[locale]} — ${p.key}`}
                              className="min-h-9 border border-line bg-paper px-1 text-xs"
                            >
                              <option value="">—</option>
                              {p.scoped ? (
                                <>
                                  <option value="own">{t(dict, "scopes.own")}</option>
                                  <option value="showroom">{t(dict, "scopes.showroom")}</option>
                                  <option value="all">{t(dict, "scopes.all")}</option>
                                </>
                              ) : (
                                <option value="all">✓</option>
                              )}
                            </select>
                          ) : (
                            <span className={value ? "" : "text-stone"}>
                              {value
                                ? p.scoped
                                  ? t(dict, `scopes.${value}` as MessageKey)
                                  : "✓"
                                : "—"}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                )),
            ])}
          </tbody>
          <tfoot>
            <tr>
              <td />
              {roles.map((r) => (
                <td key={r.key} className="px-2 pt-4 text-center">
                  {editable(r) && (
                    <Button type="submit" form={`role-${r.key}`} variant="secondary">
                      {t(dict, "settings.save_role")}
                    </Button>
                  )}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-4 text-xs text-stone">{t(dict, "settings.scopes_hint")}</p>

      {canManage && (
        <Card className="mt-8 max-w-xl">
          <SectionTitle>{t(dict, "settings.new_role")}</SectionTitle>
          <form action={createRoleAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <Field label={t(dict, "settings.role_key")}>
              <input
                name="key"
                required
                pattern="[a-z][a-z0-9_]{1,40}"
                placeholder="finance_staff"
                className={inputClass}
              />
            </Field>
            <Field label={t(dict, "settings.role_name_sq")}>
              <input name="nameSq" required className={inputClass} />
            </Field>
            <Field label={t(dict, "settings.role_name_en")}>
              <input name="nameEn" required className={inputClass} />
            </Field>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="scoped" defaultChecked />
              {t(dict, "settings.role_scoped")}
            </label>
            <Button type="submit" className="self-start">
              {t(dict, "settings.create_role")}
            </Button>
          </form>
        </Card>
      )}
    </>
  );
}
