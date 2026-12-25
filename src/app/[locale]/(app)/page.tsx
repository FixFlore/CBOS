import { cookies } from "next/headers";
import { HomeFilm } from "@/components/home/home-film";
import { HOME_FILM_COOKIE, parseFilmTime } from "@/lib/shared/home-film";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";

// Welcome screen: the Ciao Berto film fills the content area, the welcome text is written over it
// after 3 seconds, and a click anywhere opens the catalog. Coming back to Home continues the film
// where it stopped, with the text and menu already in place (animations: globals.css § Home).
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const from = parseFilmTime((await cookies()).get(HOME_FILM_COOKIE)?.value);

  return (
    <a
      href={can(ctx, "products.view") ? `/${locale}/catalog` : undefined}
      className={`relative flex h-[calc(100dvh-3.5rem-1px)] items-center justify-center overflow-hidden bg-ink bg-cover bg-center focus-visible:-outline-offset-4 lg:h-dvh ${from === null ? "bg-[url(/home/intro.jpg)]" : "motion-reduce:bg-[url(/home/intro.jpg)]"}`}
    >
      <HomeFilm from={from} />
      <span className="absolute inset-0 bg-ink/30" />
      <h1
        className={`display relative px-4 text-center text-3xl text-paper md:text-5xl xl:text-6xl ${from === null ? "welcome-write" : ""}`}
      >
        {t(dict, "home.greeting")}
      </h1>
      <span className="sr-only">{t(dict, "nav.catalog")}</span>
    </a>
  );
}
