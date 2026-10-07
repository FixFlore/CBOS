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
  createUserAction,
  resetUserPasswordAction,
  setUserStatusAction,
  updateUserAction,
} from "@/server/actions/users";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { directory, listAssignableRoles, myShowrooms } from "@/server/usecases/access";
import { listUsers } from "@/server/usecases/users";

// Settings → Users (ADR-031): role, status, showrooms. Every rule is enforced in the use cases;
// this page only hides what the user may not do.

const OK_KEYS = ["created", "updated", "password_reset"] as const;
const STATUSES = ["active", "suspended", "disabled"] as const;
const STATUS_TONE = { active: "good", suspended: "warn", disabled: "neutral" } as const;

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
  if (!can(ctx, "users.view")) notFound();
  const dict = getDictionary(locale);
  const users = listUsers(ctx);
  const names = directory(ctx);
  const roles = listAssignableRoles(ctx);
  const rooms = myShowrooms(ctx);
  const [canCreate, canEdit, canStatus] = [
    can(ctx, "users.create"),
    can(ctx, "users.edit"),
    can(ctx, "users.disable"),
  ];
  const { ok, error } = await searchParams;
  const okKey = OK_KEYS.find((k) => k === ok);
  const date = (iso: string | null) => (iso ? iso.slice(0, 16).replace("T", " ") : "—");

  const showroomBoxes = (selected: number[]) => (
    <fieldset className="flex flex-col gap-1">
      <legend className="eyebrow mb-1">{t(dict, "users.showrooms")}</legend>
      <div className="flex flex-wrap gap-4">
        {rooms.map((s) => (
          <label key={s.id} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="showroomIds"
              value={s.id}
              defaultChecked={selected.includes(s.id)}
            />
            {s.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
  const roleSelect = (current: string) => (
    <Field label={t(dict, "users.role")}>
      <select name="role" defaultValue={current} className={inputClass}>
        {roles.map((r) => (
          <option key={r.key} value={r.key}>
            {r.name[locale]}
          </option>
        ))}
      </select>
    </Field>
  );

  return (
    <>
      <PageHeader
        eyebrow={t(dict, "nav.settings")}
        title={t(dict, "users.title")}
        subtitle={t(dict, "users.subtitle")}
      />

      {okKey && (
        <p
          role="status"
          className="flash-out mb-6 rounded-[var(--radius-card)] bg-moss/10 px-4 py-3 text-sm text-moss"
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

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <section>
          <SectionTitle>{t(dict, "users.list_title")}</SectionTitle>
          <ul className="flex flex-col gap-4">
            {users.map((u) => {
              const isSelf = u.id === principal.userId;
              const manageable = roles.some((r) => r.key === u.role);
              const hidden = (
                <>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="userId" value={u.id} />
                  <input type="hidden" name="version" value={u.version} />
                </>
              );
              return (
                <li key={u.id}>
                  <Card className={u.status === "active" ? undefined : "opacity-75"}>
                    <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate">
                          {u.name}
                          {isSelf && (
                            <span className="ml-2 text-xs text-stone">
                              ({t(dict, "users.you")})
                            </span>
                          )}
                        </p>
                        <p className="truncate text-sm text-stone">
                          {[u.email, u.phone].filter(Boolean).join(" · ")}
                        </p>
                        <p className="mt-1 text-xs text-stone">
                          {u.showroomIds.map((id) => names.showrooms[id]).join(", ") ||
                            t(dict, "users.all_showrooms")}{" "}
                          · {t(dict, "users.last_login")}: {date(u.lastLoginAt)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Badge tone="accent">{names.roles[u.role]?.[locale] ?? u.role}</Badge>
                        <Badge tone={STATUS_TONE[u.status]}>
                          {t(dict, `users.status_${u.status}`)}
                        </Badge>
                      </div>
                    </div>

                    {manageable && (canEdit || canStatus) && (
                      <details>
                        <summary className="cursor-pointer text-sm text-bronze-dark">
                          {t(dict, "users.manage")}
                        </summary>
                        <div className="mt-4 flex flex-col gap-5">
                          {canEdit && (
                            <form action={updateUserAction} className="grid gap-4 sm:grid-cols-2">
                              {hidden}
                              <Field label={t(dict, "users.name")}>
                                <input
                                  name="name"
                                  defaultValue={u.name}
                                  required
                                  className={inputClass}
                                />
                              </Field>
                              <Field label={t(dict, "users.phone")}>
                                <input
                                  name="phone"
                                  type="tel"
                                  defaultValue={u.phone ?? ""}
                                  className={inputClass}
                                />
                              </Field>
                              {roleSelect(u.role)}
                              <div className="sm:col-span-2">{showroomBoxes(u.showroomIds)}</div>
                              <Button type="submit" variant="secondary" className="self-start">
                                {t(dict, "users.save")}
                              </Button>
                            </form>
                          )}
                          <div className="flex flex-wrap items-end gap-3">
                            {canStatus && !isSelf && (
                              <form action={setUserStatusAction} className="flex items-end gap-2">
                                {hidden}
                                <Field label={t(dict, "users.status")}>
                                  <select
                                    name="status"
                                    defaultValue={u.status}
                                    className={inputClass}
                                  >
                                    {STATUSES.map((s) => (
                                      <option key={s} value={s}>
                                        {t(dict, `users.status_${s}`)}
                                      </option>
                                    ))}
                                  </select>
                                </Field>
                                <Button type="submit" variant="secondary">
                                  {t(dict, "users.save")}
                                </Button>
                              </form>
                            )}
                            {canEdit && (
                              <form
                                action={resetUserPasswordAction}
                                className="flex items-end gap-2"
                              >
                                {hidden}
                                <Field label={t(dict, "users.reset_password")}>
                                  <input
                                    name="password"
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={12}
                                    required
                                    aria-label={`${t(dict, "users.reset_password")} — ${u.name}`}
                                    className={`${inputClass} w-44`}
                                  />
                                </Field>
                                <Button type="submit" variant="secondary">
                                  {t(dict, "users.reset_submit")}
                                </Button>
                              </form>
                            )}
                          </div>
                        </div>
                      </details>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>

        {canCreate && (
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
                <Field label={t(dict, "users.phone")}>
                  <input name="phone" type="tel" autoComplete="off" className={inputClass} />
                </Field>
                {roleSelect(roles.filter((r) => r.scoped).at(-1)?.key ?? roles[0]?.key ?? "")}
                {showroomBoxes(rooms.length === 1 ? [rooms[0]!.id] : [])}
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
        )}
      </div>
    </>
  );
}
