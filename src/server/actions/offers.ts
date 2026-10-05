"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLocale } from "@/lib/shared/i18n";
import { parseAmountToMinor } from "@/lib/shared/money";
import { getRequestContext } from "../auth/request-context";
import { isAppError } from "../errors";
import { logger } from "../logger";
import {
  addCatalogLine,
  addCustomLine,
  createClient,
  createOffer,
  createOfferFromCart,
  discardDraft,
  getOffer,
  removeLine,
  updateClient,
  updateLine,
  updateOfferDetails,
} from "../usecases/offers";
import {
  decideApproval,
  decideOffer,
  reviseOffer,
  sendOffer,
  submitForApproval,
} from "../usecases/offer-flow";
import { recordInvoice, recordPayment, reversePayment, voidInvoice } from "../usecases/finance";

// Thin adapters for clients & offers. Outcomes are short codes in the URL (?ok=… / ?error=…).

export type OfferActionError =
  | "invalid"
  | "conflict"
  | "forbidden"
  | "not_found"
  | "extra_too_big"
  | "no_price"
  | "leather_only"
  | "option_no_price"
  | "approval_needed"
  | "empty"
  | "future_date"
  | "above_balance"
  | "above_total"
  | "invoice_number_taken"
  | "internal";

const REASONS = [
  "extra_too_big",
  "no_price",
  "leather_only",
  "option_no_price",
  "approval_needed",
  "empty",
  "future_date",
  "above_balance",
  "above_total",
  "invoice_number_taken",
] as const;

function errorCode(e: unknown): OfferActionError {
  if (!isAppError(e)) return "internal";
  const reason = (e.details as { reason?: string } | undefined)?.reason;
  const known = REASONS.find((r) => r === reason);
  if (known) return known;
  if (e.code === "conflict") return "conflict";
  if (e.code === "forbidden" || e.code === "unauthenticated") return "forbidden";
  if (e.code === "not_found") return "not_found";
  return "invalid";
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "");
const num = (f: FormData, k: string) => Number(f.get(k));
/** Invalid JSON → undefined, which the use case's schema rejects. */
const json = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};
/** "7,5" → 750 basis points; empty → 0. */
const bp = (f: FormData, k: string) => (str(f, k).trim() ? parseAmountToMinor(str(f, k)) : 0);
const euros = (f: FormData, k: string) => (str(f, k).trim() ? parseAmountToMinor(str(f, k)) : 0);

async function run(
  f: FormData,
  back: (locale: string, result: unknown) => string,
  fn: (ctx: Awaited<ReturnType<typeof getRequestContext>>) => unknown,
) {
  const raw = str(f, "locale");
  const locale = isLocale(raw) ? raw : "sq";
  const ctx = await getRequestContext();
  let error: OfferActionError | null = null;
  let result: unknown = null;
  try {
    result = fn(ctx);
  } catch (e) {
    error = errorCode(e);
    if (error === "internal")
      logger.error("offer action failed", { requestId: ctx.requestId, error: e });
  }
  const url = back(locale, error ? null : result);
  revalidatePath(`/${locale}/offers`, "layout");
  revalidatePath(`/${locale}/clients`);
  revalidatePath(`/${locale}/finance`, "layout");
  redirect(`${url}${url.includes("?") ? "&" : "?"}${error ? `error=${error}` : "ok=saved"}`);
}

const clientFields = (f: FormData) => ({
  type: str(f, "type"),
  name: str(f, "name"),
  phone: str(f, "phone"),
  email: str(f, "email"),
  address: str(f, "address"),
  building: str(f, "building"),
  floor: str(f, "floor"),
  vatNumber: str(f, "vatNumber"),
  showroomId: str(f, "showroomId") ? num(f, "showroomId") : null,
});

export async function createClientAction(f: FormData) {
  // From the new-offer form the new client is preselected there.
  const to = str(f, "return") === "offers" ? "offers/new" : "clients";
  await run(
    f,
    (l, r) => `/${l}/${to}${r ? `?client=${(r as { id: number }).id}` : ""}`,
    (ctx) => createClient(ctx, clientFields(f)),
  );
}

export async function updateClientAction(f: FormData) {
  await run(
    f,
    (l) => `/${l}/clients`,
    (ctx) =>
      updateClient(ctx, { ...clientFields(f), id: num(f, "id"), version: num(f, "version") }),
  );
}

export async function createOfferAction(f: FormData) {
  await run(
    f,
    (l, r) => (r ? `/${l}/offers/${(r as { offerId: number }).offerId}` : `/${l}/offers/new`),
    (ctx) => createOffer(ctx, { clientId: num(f, "clientId"), kind: str(f, "kind") }),
  );
}

const offerBack = (f: FormData) => (l: string) => `/${l}/offers/${num(f, "offerId")}`;
const base = (f: FormData) => ({ offerId: num(f, "offerId"), version: num(f, "version") });

export async function updateOfferDetailsAction(f: FormData) {
  await run(f, offerBack(f), (ctx) =>
    updateOfferDetails(ctx, {
      ...base(f),
      designer: str(f, "designer"),
      deliveryText: str(f, "deliveryText"),
      notes: str(f, "notes"),
      extraDiscountMinor: euros(f, "extraDiscount"),
    }),
  );
}

export async function addCatalogLineAction(f: FormData) {
  await run(f, offerBack(f), (ctx) =>
    addCatalogLine(ctx, {
      ...base(f),
      sellableId: num(f, "sellableId"),
      material: str(f, "material"),
      materialText: str(f, "materialText"),
      description: str(f, "description"),
      groupLabel: str(f, "groupLabel"),
      qty: num(f, "qty"),
      discountBp: bp(f, "discount"),
    }),
  );
}

export async function addCustomLineAction(f: FormData) {
  await run(f, offerBack(f), (ctx) =>
    addCustomLine(ctx, {
      ...base(f),
      name: str(f, "name"),
      description: str(f, "description"),
      groupLabel: str(f, "groupLabel"),
      unitPriceMinor: euros(f, "price"),
      qty: num(f, "qty"),
      discountBp: bp(f, "discount"),
    }),
  );
}

export async function updateLineAction(f: FormData) {
  await run(f, offerBack(f), (ctx) =>
    updateLine(ctx, {
      ...base(f),
      lineId: num(f, "lineId"),
      qty: num(f, "qty"),
      discountBp: bp(f, "discount"),
      groupLabel: str(f, "groupLabel"),
      description: str(f, "description"),
      materialText: str(f, "materialText"),
    }),
  );
}

export async function removeLineAction(f: FormData) {
  await run(f, offerBack(f), (ctx) => removeLine(ctx, { ...base(f), lineId: num(f, "lineId") }));
}

export async function discardDraftAction(f: FormData) {
  await run(f, offerBack(f), (ctx) => discardDraft(ctx, base(f)));
}

/** From the catalog page: the chosen size (or the whole set) into one of the user's draft offers. */
export async function addFromCatalogAction(f: FormData) {
  await run(f, offerBack(f), (ctx) =>
    addCatalogLine(ctx, {
      offerId: num(f, "offerId"),
      version: getOffer(ctx, num(f, "offerId")).revision.version,
      sellableId: num(f, str(f, "setId") ? "setId" : "sellableId"),
      material: str(f, "material") || null,
      materialText: str(f, "materialText"),
      door: str(f, "door") ? json(str(f, "door")) : null,
      qty: num(f, "qty"),
    }),
  );
}

/** "Bëj ofertën" from the cart: new offer (new or existing client) with every cart item. */
export async function createOfferFromCartAction(f: FormData) {
  await run(
    f,
    (l, r) =>
      r ? `/${l}/offers/${(r as { offerId: number }).offerId}?cart=done` : `/${l}/offers/cart`,
    (ctx) => {
      let items: unknown = [];
      try {
        items = JSON.parse(str(f, "items"));
      } catch {
        // invalid JSON → empty list → validation error
      }
      return createOfferFromCart(ctx, {
        kind: str(f, "kind"),
        clientId: str(f, "clientId") ? num(f, "clientId") : null,
        client: clientFields(f),
        items,
      });
    },
  );
}

// ---- lifecycle (Phase 3 step 2) -----------------------------------------------------------

export async function submitForApprovalAction(f: FormData) {
  await run(f, offerBack(f), (ctx) => submitForApproval(ctx, { offerId: num(f, "offerId") }));
}

/** Owner: approve / reject exactly the content shown (its hash travels with the form). */
export async function decideApprovalAction(f: FormData) {
  await run(f, offerBack(f), (ctx) =>
    decideApproval(ctx, {
      offerId: num(f, "offerId"),
      decision: str(f, "decision"),
      hash: str(f, "hash"),
      note: str(f, "note"),
    }),
  );
}

export async function sendOfferAction(f: FormData) {
  await run(f, offerBack(f), (ctx) => sendOffer(ctx, { offerId: num(f, "offerId") }));
}

export async function decideOfferAction(f: FormData) {
  await run(f, offerBack(f), (ctx) =>
    decideOffer(ctx, { offerId: num(f, "offerId"), decision: str(f, "decision") }),
  );
}

export async function reviseOfferAction(f: FormData) {
  await run(f, offerBack(f), (ctx) => reviseOffer(ctx, { offerId: num(f, "offerId") }));
}

// ---- payments & invoice records (ADR-032) ---------------------------------------------------

export async function recordPaymentAction(f: FormData) {
  await run(f, offerBack(f), (ctx) =>
    recordPayment(ctx, {
      offerId: num(f, "offerId"),
      amountMinor: euros(f, "amount"),
      method: str(f, "method"),
      bankAccount: str(f, "bankAccount"),
      paidOn: str(f, "paidOn"),
      note: str(f, "note"),
    }),
  );
}

export async function reversePaymentAction(f: FormData) {
  await run(f, offerBack(f), (ctx) =>
    reversePayment(ctx, { paymentId: num(f, "paymentId"), note: str(f, "note") }),
  );
}

export async function recordInvoiceAction(f: FormData) {
  await run(f, offerBack(f), (ctx) =>
    recordInvoice(ctx, {
      offerId: num(f, "offerId"),
      number: str(f, "number"),
      issuedOn: str(f, "issuedOn"),
      amountMinor: euros(f, "amount"),
      note: str(f, "note"),
    }),
  );
}

export async function voidInvoiceAction(f: FormData) {
  await run(f, offerBack(f), (ctx) =>
    voidInvoice(ctx, { invoiceId: num(f, "invoiceId"), reason: str(f, "reason") }),
  );
}
