import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { CartCount } from "@/components/offers/cart-view";
import { Wordmark } from "@/components/ui/primitives";
import { HOME_FILM_COOKIE, parseFilmTime } from "@/lib/shared/home-film";
import { getDictionary, isLocale, t, type Dictionary, type Locale } from "@/lib/shared/i18n";
import { logoutAction } from "@/server/actions/auth";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import type { Context } from "@/server/context";
import { getBrand } from "@/server/usecases/company";
import { getOwnAccount } from "@/server/usecases/users";

// Application shell: sidebar on desktop, compact top bar + disclosure menu on tablet/phone.
// Only implemented areas appear in the navigation; nothing implies features that do not exist.

function navItems(locale: Locale, dict: Dictionary, ctx: Context) {
  return [
    { href: `/${locale}`, label: t(dict, "nav.home") },
    ...(can(ctx, "products.view")
      ? [{ href: `/${locale}/catalog`, label: t(dict, "nav.catalog") }]
      : []),
    ...(can(ctx, "offers.view")
      ? [{ href: `/${locale}/offers`, label: t(dict, "nav.offers") }]
      : []),
    ...(can(ctx, "customers.view")
      ? [{ href: `/${locale}/clients`, label: t(dict, "nav.clients") }]
      : []),
    ...(can(ctx, "finance.view")
      ? [{ href: `/${locale}/finance`, label: t(dict, "nav.finance") }]
      : []),
    // The image library is the owner's tool (review, import); others see photos in the catalog.
    ...(can(ctx, "media.review")
      ? [{ href: `/${locale}/media`, label: t(dict, "nav.media") }]
      : []),
    ...((
      ["users.view", "roles.view", "showroom.view", "audit.view", "company.manage"] as const
    ).some((p) => can(ctx, p))
      ? [{ href: `/${locale}/settings`, label: t(dict, "nav.settings") }]
      : []),
  ];
}

export default async function AppLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx, principal } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const me = getOwnAccount(ctx);
  const brand = getBrand(ctx);
  const pathname = (await headers()).get("x-pathname") ?? `/${locale}`;
  const isHome = pathname === `/${locale}`;
  const playIntro =
    isHome && parseFilmTime((await cookies()).get(HOME_FILM_COOKIE)?.value) === null;
  const items = navItems(locale, dict, ctx);
  const otherLocale: Locale = locale === "sq" ? "en" : "sq";
  const switchHref = pathname.replace(/^\/(sq|en)(?=\/|$)/, `/${otherLocale}`);
  const isActive = (href: string) =>
    href === `/${locale}`
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);
  // The review link is nested under /media; make only the most specific match active.
  const active = items
    .filter((i) => isActive(i.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  // The cart sits next to the logo (with its count), not in the menu.
  const cart = can(ctx, "offers.create") && (
    <a
      href={`/${locale}/offers/cart`}
      aria-current={pathname === `/${locale}/offers/cart` ? "page" : undefined}
      className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-card)] px-2 text-xs tracking-wide text-stone hover:text-ink aria-[current=page]:bg-sand aria-[current=page]:text-ink"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor">
        <path strokeWidth="1.5" d="M5 8h14l-1.2 12H6.2L5 8Zm4 0V6a3 3 0 0 1 6 0v2" />
      </svg>
      {t(dict, "nav.cart")}
      <CartCount />
    </a>
  );

  const nav = (
    <ul className={`flex flex-col gap-1 ${playIntro ? "menu-in" : ""}`}>
      {items.map((i) => (
        <li key={i.href}>
          <a
            href={i.href}
            aria-current={active === i.href ? "page" : undefined}
            className="flex min-h-11 items-center rounded-[var(--radius-card)] px-3 text-sm text-stone transition-colors hover:text-ink aria-[current=page]:bg-sand aria-[current=page]:text-ink"
          >
            {i.label}
          </a>
        </li>
      ))}
    </ul>
  );

  const account = (
    <div className="flex flex-col gap-3 border-t border-line pt-4 text-sm">
      <a
        href={`/${locale}/account`}
        aria-current={pathname === `/${locale}/account` ? "page" : undefined}
        className="-mx-3 block rounded-[var(--radius-card)] px-3 py-2 hover:bg-sand aria-[current=page]:bg-sand"
        title={t(dict, "nav.account")}
      >
        <p className="truncate">{principal.name}</p>
        <p className="eyebrow mt-1">
          {me.roleName[locale]} · {t(dict, "nav.account")}
        </p>
      </a>
      <div className="flex items-center justify-between gap-2">
        <a
          href={switchHref}
          className="text-xs tracking-wide text-stone hover:text-ink"
          aria-label={t(dict, "nav.language")}
        >
          {otherLocale.toUpperCase()}
        </a>
        <form action={logoutAction}>
          <input type="hidden" name="locale" value={locale} />
          <button
            type="submit"
            className="min-h-11 text-xs tracking-wide text-stone hover:text-rust"
          >
            {t(dict, "nav.logout")}
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col justify-between border-r border-line bg-paper px-5 py-8 lg:flex">
        <div>
          <div className="mb-10 flex items-center justify-between gap-2">
            <a href={`/${locale}`} className="block text-xl">
              <Wordmark src={brand.logo} name={brand.name} />
            </a>
            {cart}
          </div>
          <nav aria-label={t(dict, "nav.menu")}>{nav}</nav>
        </div>
        {account}
      </aside>

      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur lg:hidden">
        <details className="group">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-4">
            <Wordmark src={brand.logo} name={brand.name} className="text-lg" />
            <span className="flex items-center gap-3">
              {cart}
              <span className="eyebrow">{t(dict, "nav.menu")}</span>
            </span>
          </summary>
          <div className="flex flex-col gap-4 px-4 pb-4">
            <nav aria-label={t(dict, "nav.menu")}>{nav}</nav>
            {account}
          </div>
        </details>
      </header>

      {/* Home is a full-bleed film; every other page keeps the reading width. */}
      <main
        className={
          isHome ? "min-w-0" : "mx-auto w-full max-w-7xl px-4 py-8 md:px-8 lg:px-12 lg:py-12"
        }
      >
        {children}
      </main>
    </div>
  );
}
