import { z } from "zod";
import { assertInScope, authorize, inScope, type Permission } from "../auth/permissions";
import type { Context } from "../context";
import { nowIso } from "../db/client";
import { addDays, localDate } from "../domain/offers/content-hash";
import { companyDocumentDetails } from "./company";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import {
  findOffer,
  findUserName,
  insertApproval,
  insertLine,
  insertOfferEvent,
  insertRevision,
  latestRevision,
  listLines,
  listRevisions,
  nextOfferNumber,
  setOfferNumber,
  setRevisionStatus,
} from "../repositories/offers";
import { approvalOf, getOffer, type FrozenDocument } from "./offers";

// Offer lifecycle, Phase 3 step 2 (product-model.md § 6, ADR-013, ADR-023):
// draft → (approval when required) → sent (number, frozen) → accepted | rejected | superseded.
// Approval is always an explicit owner command bound to the content hash; no role, save or send
// implies it. Sent revisions never change; a change is a new revision.

type Tx = Parameters<Parameters<Context["db"]["transaction"]>[0]>[0];

function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const r = schema.safeParse(raw);
  if (!r.success) throw new ValidationError("Invalid input");
  return r.data;
}

/** Loads the offer for a command the actor may perform on it (scope checked). */
function load(ctx: Context, tx: Tx, offerId: number, permission: Permission) {
  const p = authorize(ctx, permission);
  const offer = findOffer(tx, offerId);
  if (!offer) throw new NotFoundError();
  const row = { showroomId: offer.showroomId, ownerId: offer.salespersonId };
  assertInScope(ctx, "offers.view", row);
  if (!inScope(ctx, permission, row)) throw new ForbiddenError();
  return { p, offer, rev: latestRevision(tx, offer.id)! };
}

function event(
  tx: Tx,
  offerId: number,
  revisionId: number,
  userId: number,
  name: string,
  data?: object,
) {
  insertOfferEvent(tx, {
    offerId,
    revisionId,
    event: name,
    userId,
    dataJson: data ? JSON.stringify(data) : null,
    createdAt: nowIso(),
  });
}

const offerId = z.object({ offerId: z.number().int().positive() });

/** Sales (or anyone who may edit) asks the owner to approve exactly this content. */
export function submitForApproval(ctx: Context, raw: unknown) {
  const input = parse(offerId, raw);
  ctx.db.transaction((tx) => {
    const { p, offer, rev } = load(ctx, tx, input.offerId, "offers.edit");
    if (rev.status !== "draft") throw new ConflictError("not_draft");
    const a = approvalOf(tx, offer, rev);
    if (a.state !== "required") throw new ConflictError("not_required");
    event(tx, offer.id, rev.id, p.userId, "submitted_for_approval", { hash: a.hash });
  });
}

/**
 * Owner: approve or reject. The hash the owner saw is sent back; if the offer changed meanwhile
 * the decision is refused, so an approval can never cover content the owner did not see.
 */
export function decideApproval(ctx: Context, raw: unknown) {
  const input = parse(
    offerId.extend({
      decision: z.enum(["approved", "rejected"]),
      hash: z.string().length(64),
      note: z.string().trim().max(500).optional(),
    }),
    raw,
  );
  ctx.db.transaction((tx) => {
    const { p, offer, rev } = load(ctx, tx, input.offerId, "offers.approve");
    if (rev.status !== "draft") throw new ConflictError("not_draft");
    const a = approvalOf(tx, offer, rev);
    if (a.state !== "required" && a.state !== "pending") throw new ConflictError("not_required");
    if (a.hash !== input.hash) throw new ConflictError("changed");
    insertApproval(tx, {
      revisionId: rev.id,
      contentHash: a.hash,
      decision: input.decision,
      note: input.note || null,
      decidedBy: p.userId,
      createdAt: nowIso(),
    });
    event(
      tx,
      offer.id,
      rev.id,
      p.userId,
      input.decision === "approved" ? "approved" : "approval_rejected",
      {
        hash: a.hash,
        reasons: a.reasons,
      },
    );
  });
}

/**
 * Send: allowed only when no approval is needed or a valid one exists. Gives the offer its
 * OF-YYYY-NNNN number (first send), freezes the revision and the document, and supersedes the
 * previously sent revision.
 */
export function sendOffer(ctx: Context, raw: unknown) {
  const input = parse(offerId, raw);
  return ctx.db.transaction((tx) => {
    const { p, offer, rev } = load(ctx, tx, input.offerId, "offers.send");
    if (rev.status !== "draft") throw new ConflictError("not_draft");
    if (listLines(tx, rev.id).length === 0) throw new ValidationError("empty", { reason: "empty" });
    const a = approvalOf(tx, offer, rev);
    if (a.state !== "not_required" && a.state !== "approved")
      throw new ValidationError("approval needed", { reason: "approval_needed" });
    const today = localDate();
    const number = offer.number ?? nextOfferNumber(tx, Number(today.slice(0, 4)));
    if (!offer.number) setOfferNumber(tx, offer.id, number);
    const now = nowIso();
    const validUntil = addDays(today, rev.validDays);
    // The document as it is now (client, company, salesperson are frozen with it).
    const view = getOffer(ctx, offer.id);
    const doc: FrozenDocument = {
      number,
      client: view.client,
      company: companyDocumentDetails(tx),
      salesperson: findUserName(tx, offer.salespersonId),
      sentAt: now,
      validUntil,
    };
    for (const r of listRevisions(tx, offer.id))
      if (r.status === "sent" && r.id !== rev.id) {
        setRevisionStatus(tx, r.id, { status: "superseded" });
        event(tx, offer.id, r.id, p.userId, "superseded");
      }
    setRevisionStatus(tx, rev.id, {
      status: "sent",
      contentHash: a.hash,
      validUntil,
      sentAt: now,
      sentBy: p.userId,
      documentJson: JSON.stringify(doc),
    });
    event(tx, offer.id, rev.id, p.userId, "sent", { number, hash: a.hash });
    return { number };
  });
}

/** The client's answer on the latest sent revision (an expired offer may still be accepted). */
export function decideOffer(ctx: Context, raw: unknown) {
  const input = parse(offerId.extend({ decision: z.enum(["accepted", "rejected"]) }), raw);
  ctx.db.transaction((tx) => {
    const { p, offer, rev } = load(ctx, tx, input.offerId, "offers.decide");
    if (rev.status !== "sent") throw new ConflictError("not_sent");
    setRevisionStatus(tx, rev.id, {
      status: input.decision,
      decidedAt: nowIso(),
      decidedBy: p.userId,
    });
    event(tx, offer.id, rev.id, p.userId, input.decision);
  });
}

/**
 * A new version of a sent (or client-rejected) offer: a draft copy of its lines and terms. The
 * copy needs a fresh approval if any reason applies — approvals never carry over (ADR-023).
 */
export function reviseOffer(ctx: Context, raw: unknown) {
  const input = parse(offerId, raw);
  return ctx.db.transaction((tx) => {
    const { p, offer, rev } = load(ctx, tx, input.offerId, "offers.edit");
    if (rev.status !== "sent" && rev.status !== "rejected") throw new ConflictError("not_sent");
    const now = nowIso();
    const next = insertRevision(tx, {
      offerId: offer.id,
      revisionNo: rev.revisionNo + 1,
      locale: rev.locale,
      designer: rev.designer,
      deliveryText: rev.deliveryText,
      notes: rev.notes,
      extraDiscountMinor: rev.extraDiscountMinor,
      vatRateBp: rev.vatRateBp,
      advanceBp: rev.advanceBp,
      validDays: rev.validDays,
      createdBy: p.userId,
      createdAt: now,
      updatedAt: now,
    });
    for (const l of listLines(tx, rev.id))
      insertLine(tx, { ...l, id: undefined, revisionId: next.id }); // same snapshot, new draft
    event(tx, offer.id, next.id, p.userId, "revised", { from: rev.revisionNo });
    return { revisionNo: next.revisionNo };
  });
}
