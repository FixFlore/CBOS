import { notFound } from "next/navigation";
import { AssetThumb } from "@/components/ui/asset-thumb";
import {
  Badge,
  Button,
  Card,
  PageHeader,
  SectionTitle,
  inputClass,
} from "@/components/ui/primitives";
import { formatBytes, getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import {
  archiveAssetAction,
  markReviewedAction,
  setTagsAction,
  setTitleAction,
  setUsageStatusAction,
} from "@/server/actions/media";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { isAppError } from "@/server/errors";
import { getAssetDetail } from "@/server/usecases/media/library";

const USAGE = ["unknown", "post_ready", "needs_work", "do_not_use"] as const;
const ERROR_KEYS = { forbidden: "errors.forbidden", conflict: "errors.conflict" } as const;

export default async function AssetPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; assetId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale: raw, assetId } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx, principal } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  const id = Number(assetId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  let asset;
  try {
    asset = getAssetDetail(ctx, id);
  } catch (e) {
    if (isAppError(e) && e.code === "not_found") notFound();
    throw e;
  }
  const { error } = await searchParams;
  const canReview = can(principal.role, "media.review");
  const returnTo = `/${locale}/media/${asset.id}`;
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="assetId" value={asset.id} />
      <input type="hidden" name="version" value={asset.version} />
      <input type="hidden" name="returnTo" value={returnTo} />
    </>
  );
  const name = asset.title ?? asset.fileName ?? `#${asset.id}`;
  const metaEntries = Object.entries(asset.metadata).filter(([, v]) => typeof v !== "object");

  return (
    <>
      <a href={`/${locale}/media`} className="eyebrow mb-6 inline-block hover:text-ink">
        ← {t(dict, "media.back")}
      </a>
      <PageHeader
        title={name}
        actions={
          <Badge tone={asset.reviewStatus === "new" ? "accent" : "good"}>
            {t(dict, `review_status.${asset.reviewStatus}`)}
          </Badge>
        }
      />
      {error && (
        <p
          role="alert"
          className="mb-6 rounded-[var(--radius-card)] border border-rust/30 bg-rust/10 px-4 py-3 text-sm text-rust"
        >
          {t(dict, ERROR_KEYS[error as keyof typeof ERROR_KEYS] ?? "errors.title")}
        </p>
      )}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-8">
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-sand">
            <AssetThumb assetId={asset.id} kind="preview" alt={name} className="max-h-[70vh]" />
          </div>
          {asset.hasLocation && (
            <p className="rounded-[var(--radius-card)] bg-amber/10 px-4 py-3 text-sm text-amber">
              {t(dict, "media.location_warning")}
            </p>
          )}
          <Card>
            <SectionTitle>{t(dict, "media.metadata")}</SectionTitle>
            {metaEntries.length === 0 ? (
              <p className="text-sm text-stone">{t(dict, "media.no_metadata")}</p>
            ) : (
              <dl className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
                {metaEntries.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="truncate text-stone">{k}</dt>
                    <dd className="break-words">{Array.isArray(v) ? v.join(", ") : String(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <SectionTitle>{t(dict, "media.details")}</SectionTitle>
            <dl className="grid grid-cols-2 gap-y-3 text-sm">
              <dt className="text-stone">{t(dict, "media.dimensions")}</dt>
              <dd>
                {asset.width} × {asset.height} px
              </dd>
              <dt className="text-stone">{t(dict, "media.format")}</dt>
              <dd className="uppercase">{asset.format}</dd>
              <dt className="text-stone">{t(dict, "media.size")}</dt>
              <dd>{formatBytes(asset.byteSize, locale)}</dd>
              {asset.capturedAt && (
                <>
                  <dt className="text-stone">{t(dict, "media.captured")}</dt>
                  <dd>{asset.capturedAt.replace("T", " ")}</dd>
                </>
              )}
              {asset.storageMode && (
                <>
                  <dt className="text-stone">{t(dict, "media.storage")}</dt>
                  <dd>
                    {t(
                      dict,
                      asset.storageMode === "managed"
                        ? "media.storage_managed"
                        : "media.storage_referenced",
                    )}
                  </dd>
                </>
              )}
              <dt className="text-stone">{t(dict, "media.usage")}</dt>
              <dd>{t(dict, `usage.${asset.usageStatus}`)}</dd>
            </dl>
            {can(principal.role, "media.original.download") && (
              <a
                href={`/api/media/${asset.id}/original`}
                download
                className="mt-4 inline-flex min-h-11 items-center rounded-[var(--radius-card)] border border-line px-4 text-sm hover:border-bronze hover:text-bronze-dark"
              >
                {t(dict, "media.download_original")}
              </a>
            )}
          </Card>

          <Card>
            <SectionTitle>{t(dict, "media.tags")}</SectionTitle>
            {asset.tags.length === 0 ? (
              <p className="mb-3 text-sm text-stone">{t(dict, "media.tags_none")}</p>
            ) : (
              <ul className="mb-3 flex flex-wrap gap-2">
                {asset.tags.map((tag) => (
                  <li key={tag}>
                    <a
                      href={`/${locale}/media?tag=${encodeURIComponent(tag)}`}
                      className="inline-flex min-h-8 items-center rounded-full bg-sand px-3 text-xs text-ink hover:bg-bronze/20"
                    >
                      {tag}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {canReview && (
              <form action={setTagsAction} className="flex gap-2">
                {hidden}
                <input
                  name="tags"
                  defaultValue={asset.tags.join(", ")}
                  placeholder={t(dict, "media.tags_hint")}
                  aria-label={t(dict, "media.tags")}
                  className={`${inputClass} flex-1`}
                />
                <Button type="submit" variant="secondary">
                  {t(dict, "media.save")}
                </Button>
              </form>
            )}
          </Card>

          {canReview && (
            <Card>
              <SectionTitle>{t(dict, "review.title")}</SectionTitle>
              <form action={setUsageStatusAction} className="mb-4 flex gap-2">
                {hidden}
                <select
                  name="usageStatus"
                  defaultValue={asset.usageStatus}
                  aria-label={t(dict, "media.usage")}
                  className={`${inputClass} flex-1`}
                >
                  {USAGE.map((u) => (
                    <option key={u} value={u}>
                      {t(dict, `usage.${u}`)}
                    </option>
                  ))}
                </select>
                <Button type="submit" variant="secondary">
                  {t(dict, "media.save")}
                </Button>
              </form>
              <form action={setTitleAction} className="mb-4 flex gap-2">
                {hidden}
                <input
                  name="title"
                  defaultValue={asset.title ?? ""}
                  placeholder={t(dict, "media.title_label")}
                  aria-label={t(dict, "media.title_label")}
                  className={`${inputClass} flex-1`}
                />
                <Button type="submit" variant="secondary">
                  {t(dict, "media.save")}
                </Button>
              </form>
              <div className="flex flex-wrap gap-2">
                {asset.reviewStatus === "new" && (
                  <form action={markReviewedAction}>
                    {hidden}
                    <Button type="submit">{t(dict, "media.mark_reviewed")}</Button>
                  </form>
                )}
                {can(principal.role, "media.archive") && (
                  <form action={archiveAssetAction}>
                    {hidden}
                    <Button type="submit" variant="danger">
                      {t(dict, "media.archive")}
                    </Button>
                  </form>
                )}
              </div>
            </Card>
          )}

          {asset.sources && (
            <Card>
              <SectionTitle>{t(dict, "media.sources")}</SectionTitle>
              <ul className="flex flex-col gap-3 text-sm">
                {asset.sources.map((s) => (
                  <li key={s.id}>
                    <p className="break-all">{s.path}</p>
                    <Badge tone={s.status === "present" ? "neutral" : "warn"}>
                      {t(dict, `source_status.${s.status}`)}
                    </Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {asset.duplicates && asset.duplicates.length > 0 && (
            <Card>
              <SectionTitle>{t(dict, "media.duplicates")}</SectionTitle>
              <ul className="grid grid-cols-3 gap-3">
                {asset.duplicates.map((d) => (
                  <li key={d.id}>
                    <a
                      href={`/${locale}/media/${d.otherAssetId}`}
                      className="block aspect-square overflow-hidden rounded-[var(--radius-card)] border border-line"
                    >
                      <AssetThumb assetId={d.otherAssetId} alt={`#${d.otherAssetId}`} />
                    </a>
                    <p className="mt-1 text-xs text-stone">
                      {t(dict, "review.distance", { distance: d.distance })}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <SectionTitle>{t(dict, "media.links")}</SectionTitle>
            <p className="text-sm text-stone">{t(dict, "media.links_none")}</p>
          </Card>
        </div>
      </div>
    </>
  );
}
