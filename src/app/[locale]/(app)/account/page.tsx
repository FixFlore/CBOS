import {
  Button,
  Card,
  Field,
  PageHeader,
  SectionTitle,
  inputClass,
} from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale, type MessageKey } from "@/lib/shared/i18n";
import { changeOwnPasswordAction } from "@/server/actions/users";
import { requirePrincipal } from "@/server/auth/request-context";
import { getOwnAccount } from "@/server/usecases/users";

export default async function AccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const me = getOwnAccount(ctx);
  const { error } = await searchParams;

  return (
    <>
      <PageHeader title={t(dict, "account.title")} subtitle={t(dict, "account.subtitle")} />
      <div className="grid max-w-3xl gap-6 md:grid-cols-2">
        <Card>
          <dl className="flex flex-col gap-4 text-sm">
            <div>
              <dt className="eyebrow">{t(dict, "users.name")}</dt>
              <dd className="mt-1">{me.name}</dd>
            </div>
            <div>
              <dt className="eyebrow">{t(dict, "users.email")}</dt>
              <dd className="mt-1 break-all">{me.email}</dd>
            </div>
            <div>
              <dt className="eyebrow">{t(dict, "users.role")}</dt>
              <dd className="mt-1">{t(dict, `roles.${me.role}`)}</dd>
            </div>
          </dl>
        </Card>

        <Card>
          <SectionTitle>{t(dict, "account.change_password")}</SectionTitle>
          {error && (
            <p role="alert" className="mb-4 text-sm text-rust">
              {t(dict, `user_errors.${error}` as MessageKey)}
            </p>
          )}
          <form action={changeOwnPasswordAction} className="flex flex-col gap-4">
            <input type="hidden" name="locale" value={locale} />
            <Field label={t(dict, "account.current_password")}>
              <input
                name="currentPassword"
                type="password"
                required
                autoComplete="current-password"
                className={inputClass}
              />
            </Field>
            <Field label={t(dict, "account.new_password")}>
              <input
                name="newPassword"
                type="password"
                required
                minLength={12}
                maxLength={256}
                autoComplete="new-password"
                className={inputClass}
              />
            </Field>
            <Field label={t(dict, "account.repeat_password")}>
              <input
                name="repeatPassword"
                type="password"
                required
                minLength={12}
                maxLength={256}
                autoComplete="new-password"
                className={inputClass}
              />
            </Field>
            <p className="text-xs text-stone">{t(dict, "users.password_hint").split(".")[0]}.</p>
            <Button type="submit">{t(dict, "account.submit")}</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
