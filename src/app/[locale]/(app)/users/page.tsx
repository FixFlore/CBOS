import { notFound } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Field,
  PageHeader,
  SectionTitle,
  inputClass,
} from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale, type MessageKey } from "@/lib/shared/i18n";
import {
  changeRoleAction,
  createUserAction,
  resetUserPasswordAction,
  setUserActiveAction,
} from "@/server/actions/users";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { listUsers } from "@/server/usecases/users";

const ROLES = ["owner", "sales"] as const;
const OK_KEYS = ["created", "updated", "password_reset"] as const;

export default async function UsersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx, principal } = await requirePrincipal(locale);
  if (!can(principal.role, "user.manage")) notFound();
  const dict = getDictionary(locale);
  const users = listUsers(ctx);
  const { ok, error } = await searchParams;
  const okKey = OK_KEYS.find((k) => k === ok);

  return (
    <>
      <PageHeader title={t(dict, "users.title")} subtitle={t(dict, "users.subtitle")} />

      {okKey && (
        <p
          role="status"
          className="mb-6 rounded-[var(--radius-card)] bg-moss/10 px-4 py-3 text-sm text-moss"
        >
          {t(dict, `users.ok_${okKey}`)}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-6 rounded-[var(--radius-card)] border border-rust/30 bg-rust/10 px-4 py-3 text-sm text-rust"
        >
          {t(dict, `user_errors.${error}` as MessageKey)}
        </p>
      )}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <section>
          <SectionTitle>{t(dict, "users.list_title")}</SectionTitle>
          <ul className="flex flex-col gap-4">
            {users.map((u) => {
              const isSelf = u.id === principal.userId;
              const hidden = (
                <>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="userId" value={u.id} />
                  <input type="hidden" name="version" value={u.version} />
                </>
              );
              return (
                <li key={u.id}>
                  <Card className={u.active ? undefined : "opacity-70"}>
                    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate">
                          {u.name}
                          {isSelf && (
                            <span className="ml-2 text-xs text-stone">
                              ({t(dict, "users.you")})
                            </span>
                          )}
                        </p>
                        <p className="truncate text-sm text-stone">{u.email}</p>
                      </div>
                      <div className="flex gap-2">
                        <Badge tone="accent">{t(dict, `roles.${u.role}`)}</Badge>
                        <Badge tone={u.active ? "good" : "neutral"}>
                          {t(dict, u.active ? "users.active" : "users.inactive")}
                        </Badge>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
                      <form action={changeRoleAction} className="flex gap-2">
                        {hidden}
                        <select
                          name="role"
                          defaultValue={u.role}
                          aria-label={`${t(dict, "users.role")} — ${u.name}`}
                          className={inputClass}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {t(dict, `roles.${r}`)}
                            </option>
                          ))}
                        </select>
                        <Button type="submit" variant="secondary">
                          {t(dict, "users.save_role")}
                        </Button>
                      </form>

                      <form action={resetUserPasswordAction} className="flex gap-2">
                        {hidden}
                        <input
                          name="password"
                          type="password"
                          autoComplete="new-password"
                          minLength={12}
                          required
                          placeholder={t(dict, "users.reset_password")}
                          aria-label={`${t(dict, "users.reset_password")} — ${u.name}`}
                          className={`${inputClass} w-44`}
                        />
                        <Button type="submit" variant="secondary">
                          {t(dict, "users.reset_submit")}
                        </Button>
                      </form>

                      {!isSelf && (
                        <form action={setUserActiveAction}>
                          {hidden}
                          <input type="hidden" name="active" value={u.active ? "false" : "true"} />
                          <Button type="submit" variant={u.active ? "danger" : "secondary"}>
                            {t(dict, u.active ? "users.deactivate" : "users.activate")}
                          </Button>
                        </form>
                      )}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>

        <aside>
          <Card>
            <SectionTitle>{t(dict, "users.create_title")}</SectionTitle>
            <form action={createUserAction} className="flex flex-col gap-4">
              <input type="hidden" name="locale" value={locale} />
              <Field label={t(dict, "users.name")}>
                <input
                  name="name"
                  required
                  maxLength={120}
                  autoComplete="off"
                  className={inputClass}
                />
              </Field>
              <Field label={t(dict, "users.email")}>
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="off"
                  className={inputClass}
                />
              </Field>
              <Field label={t(dict, "users.role")}>
                <select name="role" defaultValue="sales" className={inputClass}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {t(dict, `roles.${r}`)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t(dict, "users.password")}>
                <input
                  name="password"
                  type="password"
                  required
                  minLength={12}
                  maxLength={256}
                  autoComplete="new-password"
                  className={inputClass}
                />
              </Field>
              <p className="text-xs text-stone">{t(dict, "users.password_hint")}</p>
              <Button type="submit">{t(dict, "users.create_submit")}</Button>
            </form>
          </Card>
        </aside>
      </div>
    </>
  );
}
