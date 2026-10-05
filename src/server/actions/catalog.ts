"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLocale } from "@/lib/shared/i18n";
import { parseAmountToMinor } from "@/lib/shared/money";
import { getRequestContext } from "../auth/request-context";
import { isAppError } from "../errors";
import { logger } from "../logger";
import { setProductCover, setSellablePrice } from "../usecases/catalog";

// Thin adapter: owner sets a new price. Outcome reported as a short code in the URL.

export type PriceActionError = "invalid" | "same_price" | "forbidden" | "not_found" | "internal";

export async function setPriceAction(formData: FormData) {
  const raw = String(formData.get("locale") ?? "sq");
  const locale = isLocale(raw) ? raw : "sq";
  const slug = String(formData.get("slug") ?? "").replace(/[^a-z0-9-]/g, "");
  const category = String(formData.get("category") ?? "") === "door" ? "door" : "sofa";
  const back = `/${locale}/catalog/${category}/${slug}/prices`;
  const ctx = await getRequestContext();
  let error: PriceActionError | null = null;
  try {
    const amountMinor = parseAmountToMinor(String(formData.get("amount") ?? ""));
    if (!Number.isFinite(amountMinor)) error = "invalid";
    else setSellablePrice(ctx, { sellableId: Number(formData.get("sellableId")), amountMinor });
  } catch (e) {
    if (!isAppError(e)) {
      error = "internal";
      logger.error("price action failed", { requestId: ctx.requestId, error: e });
    } else if (e.code === "conflict") error = "same_price";
    else if (e.code === "forbidden" || e.code === "unauthenticated") error = "forbidden";
    else if (e.code === "not_found") error = "not_found";
    else error = "invalid";
  }
  revalidatePath(`/${locale}/catalog`, "layout");
  redirect(`${back}?${error ? `error=${error}` : "ok=saved"}`);
}

/** Owner: a photo becomes the product's cover ("auto" = automatic again). */
export async function setCoverAction(formData: FormData) {
  const raw = String(formData.get("locale") ?? "sq");
  const locale = isLocale(raw) ? raw : "sq";
  const category = String(formData.get("category") ?? "") === "door" ? "door" : "sofa";
  const slug = String(formData.get("slug") ?? "").replace(/[^a-z0-9-]/g, "");
  const asset = String(formData.get("assetId") ?? "");
  const ctx = await getRequestContext();
  let ok = true;
  try {
    setProductCover(ctx, { slug, assetId: asset === "auto" ? null : Number(asset) });
  } catch (e) {
    ok = false;
    if (!isAppError(e)) logger.error("cover action failed", { requestId: ctx.requestId, error: e });
  }
  revalidatePath(`/${locale}/catalog`, "layout");
  redirect(`/${locale}/catalog/${category}/${slug}?${ok ? "ok=cover" : "error=cover"}`);
}
