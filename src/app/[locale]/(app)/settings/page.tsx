import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale, type MessageKey } from "@/lib/shared/i18n";
import { can, type Permission } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";

// Settings (ADR-031): only the sections the user may open are listed.

const SECTIONS: { href: string; permission: Permission; title: MessageKey; hint: MessageKey }[] = [
  { href: "users", permission: "users.view", title: "settings.users", hint: "settings.users_hint" },
  {
    href: "settings/roles",
    permission: "roles.view",
    title: "settings.roles",
    hint: "settings.roles_hint",
  },
  {
    href: "settings/showrooms",
    permission: "showroom.view",
    title: "settings.showrooms",
    hint: "settings.showrooms_hint",
  },
  {
    href: "settings/company",
    permission: "company.manage",
    title: "settings.company",
    hint: "settings.company_hint",
  },
  {
    href: "settings/audit",
    permission: "audit.view",
    title: "settings.audit",
    hint: "settings.audit_hint",
  },
];

export default async function SettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const visible = SECTIONS.filter((s) => can(ctx, s.permission));
  if (!visible.length) notFound();
  return (
    <>
      <PageHeader title={t(dict, "nav.settings")} />
      <ul className="grid gap-4 sm:grid-cols-2">
        {visible.map((s) => (
          <li key={s.href}>
            <a
              href={`/${locale}/${s.href}`}
              className="block rounded-[var(--radius-card)] border border-line bg-paper p-5 hover:border-bronze"
            >
              <p className="font-medium">{t(dict, s.title)}</p>
              <p className="mt-1 text-sm text-stone">{t(dict, s.hint)}</p>
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
