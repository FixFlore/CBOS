import Link from "next/link";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/ui/primitives";
import { getDictionary, isLocale, t } from "@/lib/shared/i18n";
import { getRequestContext } from "@/server/auth/request-context";
import { getBrand } from "@/server/usecases/company";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ changed?: string }>;
}) {
  const { locale: raw } = await params;
  const { changed } = await searchParams;
  const locale = isLocale(raw) ? raw : "sq";
  const ctx = await getRequestContext();
  if (ctx.principal) redirect(`/${locale}`);
  const dict = getDictionary(locale);
  // The login screen shows the company that runs this install (ADR-035).
  const brand = getBrand(ctx);
  return (
    <main className="grid min-h-dvh md:grid-cols-[1.1fr_1fr]">
      <section className="hidden flex-col justify-between bg-ink p-12 text-ivory md:flex">
        <Wordmark src={brand.logoOnDark} name={brand.name} className="text-3xl" />
        <div>
          <p className="eyebrow !text-sand">{t(dict, "app.tagline", { company: brand.name })}</p>
          <p className="display mt-4 max-w-md text-3xl leading-snug text-sand">{brand.slogan}</p>
        </div>
      </section>
      <section className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <Wordmark src={brand.logo} name={brand.name} className="mb-10 block text-2xl md:hidden" />
          <p className="eyebrow mb-2">{brand.productName}</p>
          <h1 className="display mb-8 text-2xl">{t(dict, "login.title")}</h1>
          {changed === "1" && (
            <p
              role="status"
              className="mb-6 rounded-[var(--radius-card)] bg-moss/10 px-4 py-3 text-sm text-moss"
            >
              {t(dict, "login.password_changed")}
            </p>
          )}
          <LoginForm
            locale={locale}
            labels={{
              email: t(dict, "login.email"),
              password: t(dict, "login.password"),
              submit: t(dict, "login.submit"),
              invalid: t(dict, "login.error_invalid"),
              rate_limited: t(dict, "login.error_rate_limited"),
              generic: t(dict, "login.error_generic"),
            }}
          />
          <nav className="mt-10 flex gap-4 text-xs text-stone">
            <Link
              href="/sq/login"
              aria-current={locale === "sq"}
              className="aria-[current=true]:text-ink"
            >
              Shqip
            </Link>
            <Link
              href="/en/login"
              aria-current={locale === "en"}
              className="aria-[current=true]:text-ink"
            >
              English
            </Link>
          </nav>
        </div>
      </section>
    </main>
  );
}
