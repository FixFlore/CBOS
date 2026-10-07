import { AssetThumb } from "@/components/ui/asset-thumb";
import { Badge, Button, EmptyState, PageHeader, inputClass } from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { listLibrary, listTags } from "@/server/usecases/media/library";

const usageTone = {
  unknown: "neutral",
  post_ready: "good",
  needs_work: "warn",
  do_not_use: "bad",
} as const;

export default async function MediaLibraryPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx, principal } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const sp = await searchParams;
  const reviewStatus = sp.review === "new" || sp.review === "reviewed" ? sp.review : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.slice(0, 120) ?? "";
  const tag = sp.tag?.slice(0, 40).toLowerCase() || undefined;
  const lib = listLibrary(ctx, { reviewStatus, q: q || undefined, tag, page });
  const tags = listTags(ctx);
  const pages = Math.max(1, Math.ceil(lib.total / lib.pageSize));

  const hrefWith = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = {
      review: reviewStatus,
      q: q || undefined,
      tag,
      page: undefined as number | undefined,
      ...over,
    };
    for (const [k, v] of Object.entries(merged))
      if (v !== undefined && v !== "") p.set(k, String(v));
    const s = p.toString();
    return `/${locale}/media${s ? `?${s}` : ""}`;
  };
  const filters = [
    { key: undefined, label: t(dict, "media.filter_all") },
    { key: "new", label: t(dict, "media.filter_new") },
    { key: "reviewed", label: t(dict, "media.filter_reviewed") },
  ];

  return (
    <>
      <PageHeader
        title={t(dict, "media.title")}
        subtitle={t(dict, "media.subtitle")}
        actions={
          can(ctx, "media.review") && (
            <a
              href={`/${locale}/media/review`}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-card)] border border-line bg-paper px-5 text-sm tracking-wide hover:border-bronze hover:text-bronze-dark"
            >
              {t(dict, "nav.review")} →
            </a>
          )
        }
      />

      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <nav className="flex gap-2">
          {filters.map((f) => (
            <a
              key={f.label}
              href={hrefWith({ review: f.key })}
              aria-current={reviewStatus === f.key ? "true" : undefined}
              className="min-h-11 rounded-full border border-line px-4 py-2.5 text-xs tracking-wide text-stone aria-[current=true]:border-ink aria-[current=true]:text-ink"
            >
              {f.label}
            </a>
          ))}
        </nav>
        <form method="get" className="flex gap-2">
          {reviewStatus && <input type="hidden" name="review" value={reviewStatus} />}
          {tag && <input type="hidden" name="tag" value={tag} />}
          <input
            name="q"
            defaultValue={q}
            placeholder={t(dict, "media.search")}
            aria-label={t(dict, "media.search")}
            className={`${inputClass} w-full md:w-80`}
          />
          <Button type="submit" variant="secondary">
            {t(dict, "media.search_submit")}
          </Button>
        </form>
      </div>

      {tags.length > 0 && (
        <nav aria-label={t(dict, "media.filter_tags")} className="-mt-4 mb-8 flex flex-wrap gap-2">
          {tags.map((x) => (
            <a
              key={x.tag}
              href={hrefWith({ tag: tag === x.tag ? undefined : x.tag })}
              aria-current={tag === x.tag ? "true" : undefined}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-sand px-3 text-xs text-stone hover:text-ink aria-[current=true]:bg-ink aria-[current=true]:text-ivory"
            >
              {x.tag}
              <span className="opacity-60">{x.n}</span>
            </a>
          ))}
        </nav>
      )}

      {lib.items.length === 0 ? (
        <EmptyState
          title={t(dict, "media.empty")}
          hint={principal.role === "owner" ? t(dict, "media.empty_hint_owner") : undefined}
        />
      ) : (
        <>
          <p className="eyebrow mb-4">{t(dict, "media.results", { count: lib.total })}</p>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
            {lib.items.map((a) => (
              <li key={a.id}>
                <a href={`/${locale}/media/${a.id}`} className="group block">
                  <div className="aspect-[4/3] overflow-hidden rounded-[var(--radius-card)] border border-line bg-sand transition-colors group-hover:border-bronze">
                    <AssetThumb assetId={a.id} alt={a.title ?? a.fileName ?? `#${a.id}`} />
                  </div>
                  <p className="mt-2 truncate text-sm">{a.title ?? a.fileName ?? `#${a.id}`}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge tone={usageTone[a.usageStatus]}>
                      {t(dict, `usage.${a.usageStatus}`)}
                    </Badge>
                    {a.reviewStatus === "new" && (
                      <Badge tone="accent">{t(dict, "review_status.new")}</Badge>
                    )}
                    <span className="text-xs text-stone">
                      {a.width}×{a.height}
                    </span>
                  </div>
                </a>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav className="mt-10 flex items-center justify-center gap-4 text-sm">
              {page > 1 && <a href={hrefWith({ page: page - 1 })}>{t(dict, "media.previous")}</a>}
              <span className="text-stone">
                {page} / {pages}
              </span>
              {page < pages && <a href={hrefWith({ page: page + 1 })}>{t(dict, "media.next")}</a>}
            </nav>
          )}
        </>
      )}
    </>
  );
}
