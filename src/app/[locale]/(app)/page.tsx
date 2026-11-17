import { PageHeader, Stat } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { requirePrincipal } from "@/server/auth/request-context";
import { getBrand } from "@/server/usecases/company";
import { getLibrarySummary } from "@/server/usecases/media/library";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx, principal } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const summary = getLibrarySummary(ctx);
  const firstName = principal.name.split(" ")[0];

  return (
    <>
      <PageHeader
        eyebrow={t(dict, "app.tagline", { company: getBrand(ctx).name })}
        title={`${t(dict, "home.greeting")}, ${firstName}`}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label={t(dict, "home.library_total")}
          value={summary.total}
          href={`/${locale}/media`}
        />
        {"newForReview" in summary && (
          <>
            <Stat
              label={t(dict, "home.new_for_review")}
              value={summary.newForReview}
              href={`/${locale}/media/review`}
            />
            <Stat
              label={t(dict, "home.pending_duplicates")}
              value={summary.pendingDuplicates}
              href={`/${locale}/media/review`}
            />
            <Stat label={t(dict, "home.location_flagged")} value={summary.withLocation} />
          </>
        )}
      </div>
    </>
  );
}
