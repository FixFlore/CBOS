"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLocale } from "@/lib/shared/i18n";
import { getRequestContext } from "../auth/request-context";
import { isAppError } from "../errors";
import { logger } from "../logger";
import {
  archiveAsset,
  decideDuplicate,
  markReviewed,
  setTags,
  setTitle,
  setUsageStatus,
} from "../usecases/media/review";
import { startImportInBackground } from "../usecases/media/ingest";

// Thin adapters: parse the form, call the use case (which authorizes and validates), redirect.

function common(formData: FormData) {
  const rawLocale = String(formData.get("locale") ?? "sq");
  return {
    locale: isLocale(rawLocale) ? rawLocale : "sq",
    assetId: Number(formData.get("assetId")),
    version: Number(formData.get("version")),
    returnTo: String(formData.get("returnTo") ?? ""),
  };
}

async function run(
  formData: FormData,
  fn: (ctx: Awaited<ReturnType<typeof getRequestContext>>) => unknown,
) {
  const { locale, assetId, returnTo } = common(formData);
  const ctx = await getRequestContext();
  let error: string | null = null;
  try {
    fn(ctx);
  } catch (e) {
    if (!isAppError(e)) logger.error("media action failed", { requestId: ctx.requestId, error: e });
    error = isAppError(e) ? e.code : "internal";
  }
  revalidatePath(`/${locale}/media`, "layout");
  const target = returnTo.startsWith(`/${locale}/`) ? returnTo : `/${locale}/media/${assetId}`;
  redirect(error ? `${target}?error=${error}` : target);
}

export async function setUsageStatusAction(formData: FormData) {
  const { assetId, version } = common(formData);
  await run(formData, (ctx) =>
    setUsageStatus(ctx, { assetId, version, usageStatus: formData.get("usageStatus") }),
  );
}

export async function markReviewedAction(formData: FormData) {
  const { assetId, version } = common(formData);
  await run(formData, (ctx) => markReviewed(ctx, { assetId, version }));
}

export async function setTitleAction(formData: FormData) {
  const { assetId, version } = common(formData);
  await run(formData, (ctx) =>
    setTitle(ctx, { assetId, version, title: String(formData.get("title") ?? "") }),
  );
}

export async function archiveAssetAction(formData: FormData) {
  const { assetId, version } = common(formData);
  await run(formData, (ctx) => archiveAsset(ctx, { assetId, version }));
}

export async function decideDuplicateAction(formData: FormData) {
  const candidateId = Number(formData.get("candidateId"));
  await run(formData, (ctx) =>
    decideDuplicate(ctx, { candidateId, decision: formData.get("decision") }),
  );
}

export async function setTagsAction(formData: FormData) {
  const { assetId } = common(formData);
  const tags = String(formData.get("tags") ?? "").split(",");
  await run(formData, (ctx) => setTags(ctx, { assetId, tags }));
}

/** Starts a folder import in the background; the review page shows its progress. */
export async function startImportAction(formData: FormData) {
  const { locale } = common(formData);
  const ctx = await getRequestContext();
  let result = "ok=import_started";
  try {
    await startImportInBackground(ctx, {
      rootPath: String(formData.get("rootPath") ?? "").trim(),
      mode: formData.get("mode") === "copy" ? "copy" : "reference",
    });
  } catch (e) {
    if (!isAppError(e)) logger.error("import start failed", { requestId: ctx.requestId, error: e });
    result = `error=${isAppError(e) ? e.code : "internal"}`;
  }
  revalidatePath(`/${locale}/media`, "layout");
  redirect(`/${locale}/media/review?${result}`);
}
