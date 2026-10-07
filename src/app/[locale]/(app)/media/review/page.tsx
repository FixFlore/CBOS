import { notFound } from "next/navigation";
import { AssetThumb } from "@/components/ui/asset-thumb";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import {
  Badge,
  Button,
  Card,
  Field,
  PageHeader,
  SectionTitle,
  Stat,
  inputClass,
} from "@/components/ui/primitives";
import { getDictionary, isLocale, t, type Locale, type MessageKey } from "@/lib/shared/i18n";
import { decideDuplicateAction, startImportAction } from "@/server/actions/media";
import { can } from "@/server/auth/permissions";
import { requirePrincipal } from "@/server/auth/request-context";
import { getReviewQueue } from "@/server/usecases/media/library";

const DECISIONS = ["same", "keep_both", "prefer_a", "prefer_b"] as const;

export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { locale: raw } = await params;
  const { ok, error } = await searchParams;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  if (!can(ctx, "media.review")) notFound();
  const dict = getDictionary(locale);
  const q = getReviewQueue(ctx);
  const returnTo = `/${locale}/media/review`;
  const importRunning = q.batches.some((b) => b.status === "running");
  const errorKey: MessageKey | null = !error
    ? null
    : error === "conflict"
      ? "review.import_error_conflict"
      : error === "validation"
        ? "review.import_error_validation"
        : "review.import_error_other";

  return (
    <>
      <PageHeader
        eyebrow={t(dict, "nav.media")}
        title={t(dict, "review.title")}
        subtitle={t(dict, "review.subtitle")}
      />
      {importRunning && <AutoRefresh />}
      {ok === "import_started" && !importRunning && (
        <p
          role="status"
          className="mb-6 rounded-[var(--radius-card)] bg-moss/10 px-4 py-3 text-sm text-moss"
        >
          {t(dict, "review.import_started")}
        </p>
      )}
      {errorKey && (
        <p
          role="alert"
          className="mb-6 rounded-[var(--radius-card)] border border-rust/30 bg-rust/10 px-4 py-3 text-sm text-rust"
        >
          {t(dict, errorKey)}
        </p>
      )}

      {can(ctx, "media.ingest") && (
        <Card className="mb-10">
          <SectionTitle>{t(dict, "review.import_title")}</SectionTitle>
          {importRunning ? (
            <p role="status" className="text-sm text-bronze-dark">
              {t(dict, "review.import_running")}
            </p>
          ) : (
            <form
              action={startImportAction}
              className="flex flex-col gap-4 lg:flex-row lg:items-end"
            >
              <input type="hidden" name="locale" value={locale} />
              <div className="flex-1">
                <Field label={t(dict, "review.import_path")}>
                  <input name="rootPath" required maxLength={500} className={inputClass} />
                </Field>
              </div>
              <Field label={t(dict, "review.import_mode")}>
                <select name="mode" defaultValue="reference" className={inputClass}>
                  <option value="reference">{t(dict, "review.mode_reference")}</option>
                  <option value="copy">{t(dict, "review.mode_copy")}</option>
                </select>
              </Field>
              <Button type="submit">{t(dict, "review.import_submit")}</Button>
            </form>
          )}
          <p className="mt-3 text-xs text-stone">{t(dict, "review.import_path_hint")}</p>
        </Card>
      )}
      <div className="mb-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t(dict, "home.new_for_review")} value={q.counts.newForReview} />
        <Stat label={t(dict, "home.pending_duplicates")} value={q.counts.pendingDuplicates} />
        <Stat label={t(dict, "review.problem_sources")} value={q.counts.changedOrMissingSources} />
        <Stat label={t(dict, "home.location_flagged")} value={q.counts.withLocation} />
      </div>

      <section className="mb-12">
        <SectionTitle>{t(dict, "review.pending_duplicates")}</SectionTitle>
        {q.pendingDuplicates.length === 0 ? (
          <p className="text-sm text-stone">{t(dict, "review.none")}</p>
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2">
            {q.pendingDuplicates.map((d) => (
              <li key={d.id}>
                <Card>
                  <div className="mb-3 grid grid-cols-2 gap-3">
                    {[
                      ["A", d.assetAId],
                      ["B", d.assetBId],
                    ].map(([label, id]) => (
                      <a key={label} href={`/${locale}/media/${id}`} className="block">
                        <div className="aspect-[4/3] overflow-hidden rounded-[var(--radius-card)] border border-line">
                          <AssetThumb assetId={Number(id)} alt={`${label} #${id}`} />
                        </div>
                        <p className="eyebrow mt-1">
                          {label} · #{id}
                        </p>
                      </a>
                    ))}
                  </div>
                  <p className="mb-3 text-xs text-stone">
                    {t(dict, "review.distance", { distance: d.distance })}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {DECISIONS.map((decision) => (
                      <form key={decision} action={decideDuplicateAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="candidateId" value={d.id} />
                        <input type="hidden" name="decision" value={decision} />
                        <input type="hidden" name="returnTo" value={returnTo} />
                        <Button type="submit" variant="secondary" className="px-3 text-xs">
                          {t(dict, `review.${decision}`)}
                        </Button>
                      </form>
                    ))}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-12">
        <SectionTitle>{t(dict, "review.new_assets")}</SectionTitle>
        {q.newAssets.length === 0 ? (
          <p className="text-sm text-stone">{t(dict, "review.none")}</p>
        ) : (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8">
            {q.newAssets.map((a) => (
              <li key={a.id}>
                <a
                  href={`/${locale}/media/${a.id}`}
                  className="block aspect-square overflow-hidden rounded-[var(--radius-card)] border border-line hover:border-bronze"
                >
                  <AssetThumb assetId={a.id} alt={a.fileName ?? `#${a.id}`} />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <SectionTitle>{t(dict, "review.batches")}</SectionTitle>
          {q.batches.length === 0 ? (
            <p className="text-sm text-stone">{t(dict, "review.none")}</p>
          ) : (
            <ul className="flex flex-col gap-3 text-sm">
              {q.batches.map((b) => (
                <li key={b.id}>
                  <p className="break-all">{b.rootPath}</p>
                  <p className="text-xs text-stone">
                    <Badge tone={b.status === "completed" ? "good" : "warn"}>
                      {t(dict, `batch_status.${b.status}`)}
                    </Badge>{" "}
                    {t(dict, "review.batch_line", {
                      files: b.filesSeen,
                      new: b.assetsNew,
                      dups: b.exactDuplicates,
                      near: b.nearDuplicateCandidates,
                      rejected: b.rejected,
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <SectionTitle>{t(dict, "review.problem_sources")}</SectionTitle>
          {q.problemSources.length === 0 && q.rejections.length === 0 ? (
            <p className="text-sm text-stone">{t(dict, "review.none")}</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {q.problemSources.map((s) => (
                <li key={`s${s.id}`} className="break-all">
                  <Badge tone="warn">{t(dict, `source_status.${s.status}`)}</Badge> {s.path}
                </li>
              ))}
              {q.rejections.map((r) => (
                <li key={`r${r.id}`} className="break-all">
                  <Badge tone="bad">{t(dict, `rejection.${r.reason}` as MessageKey)}</Badge>{" "}
                  {r.path}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
