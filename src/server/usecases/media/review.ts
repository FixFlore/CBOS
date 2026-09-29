import { z } from "zod";
import { nowIso } from "../../db/client";
import { authorize } from "../../auth/permissions";
import type { Context } from "../../context";
import { DUPLICATE_DECISIONS, USAGE_STATUSES } from "../../db/schema";
import { ConflictError, NotFoundError, ValidationError } from "../../errors";
import {
  decideCandidate,
  findAssetById,
  findCandidate,
  insertReviewEvent,
  replaceTags,
  updateAssetReviewFields,
} from "../../repositories/media";
import { recordAudit } from "../audit";

// Human review (media-library.md § Usage status and review). Every decision is an explicit
// command by a person with media.review, recorded as an append-only review event + audit entry.
// Nothing here touches files.

function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const r = schema.safeParse(raw);
  if (!r.success)
    throw new ValidationError(
      "Invalid input",
      r.error.issues.map((i) => ({ path: i.path, message: i.message })),
    );
  return r.data;
}

const assetRef = z.object({
  assetId: z.number().int().positive(),
  version: z.number().int().positive(),
});

function updateAsset(
  ctx: Context,
  userId: number,
  ref: { assetId: number; version: number },
  values: Parameters<typeof updateAssetReviewFields>[3],
  event: string,
  data: Record<string, unknown>,
) {
  return ctx.db.transaction((tx) => {
    if (!findAssetById(tx, ref.assetId)) throw new NotFoundError();
    const updated = updateAssetReviewFields(tx, ref.assetId, ref.version, values, nowIso());
    if (!updated) throw new ConflictError();
    insertReviewEvent(tx, {
      assetId: ref.assetId,
      candidateId: null,
      event,
      userId,
      data,
      now: nowIso(),
    });
    recordAudit(tx, {
      userId,
      action: `media.${event}`,
      entity: "media_asset",
      entityId: ref.assetId,
      changes: data,
    });
    return {
      id: updated.id,
      version: updated.version,
      usageStatus: updated.usageStatus,
      reviewStatus: updated.reviewStatus,
    };
  });
}

export function setUsageStatus(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "media.review");
  const input = parse(assetRef.extend({ usageStatus: z.enum(USAGE_STATUSES) }), raw);
  return updateAsset(
    ctx,
    actor.userId,
    input,
    { usageStatus: input.usageStatus },
    "usage_status_set",
    { usageStatus: input.usageStatus },
  );
}

export function markReviewed(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "media.review");
  const input = parse(assetRef, raw);
  return updateAsset(ctx, actor.userId, input, { reviewStatus: "reviewed" }, "marked_reviewed", {});
}

export function setTitle(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "media.review");
  const input = parse(assetRef.extend({ title: z.string().trim().max(200).nullable() }), raw);
  const title = input.title || null;
  return updateAsset(ctx, actor.userId, input, { title }, "title_set", { title });
}

/** Hide an asset (no hard delete in V1). The original is untouched. */
export function archiveAsset(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "media.archive");
  const input = parse(assetRef, raw);
  return updateAsset(ctx, actor.userId, input, { archivedAt: nowIso() }, "archived", {});
}

/** Record a human decision on a near-duplicate pair. Never merges, hides or deletes anything. */
export function decideDuplicate(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "media.review");
  const input = parse(
    z.object({
      candidateId: z.number().int().positive(),
      decision: z.enum(DUPLICATE_DECISIONS).exclude(["pending"]),
    }),
    raw,
  );
  return ctx.db.transaction((tx) => {
    const cand = findCandidate(tx, input.candidateId);
    if (!cand) throw new NotFoundError();
    decideCandidate(tx, cand.id, input.decision, actor.userId, nowIso());
    insertReviewEvent(tx, {
      assetId: null,
      candidateId: cand.id,
      event: "duplicate_decided",
      userId: actor.userId,
      data: { decision: input.decision },
      now: nowIso(),
    });
    recordAudit(tx, {
      userId: actor.userId,
      action: "media.duplicate_decided",
      entity: "media_duplicate_candidate",
      entityId: cand.id,
      changes: { decision: input.decision },
    });
    return { id: cand.id, decision: input.decision };
  });
}

const tagSchema = z
  .string()
  .transform((t) => t.trim().toLowerCase().replace(/\s+/g, " "))
  .pipe(z.string().min(1).max(40));

/** Replace an asset's tags (free text, comma-separated in the UI; max 20). */
export function setTags(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "media.review");
  const input = parse(
    z.object({
      assetId: z.number().int().positive(),
      tags: z.array(z.string()).max(40),
    }),
    raw,
  );
  const tags = [...new Set(input.tags.filter((t) => t.trim()).map((t) => parse(tagSchema, t)))];
  if (tags.length > 20) throw new ValidationError("At most 20 tags per image");
  return ctx.db.transaction((tx) => {
    if (!findAssetById(tx, input.assetId)) throw new NotFoundError();
    const now = nowIso();
    const change = replaceTags(tx, input.assetId, tags, actor.userId, now);
    if (change.added.length || change.removed.length) {
      insertReviewEvent(tx, {
        assetId: input.assetId,
        candidateId: null,
        event: "tags_set",
        userId: actor.userId,
        data: change,
        now,
      });
      recordAudit(tx, {
        userId: actor.userId,
        action: "media.tags_set",
        entity: "media_asset",
        entityId: input.assetId,
        changes: change,
      });
    }
    return { assetId: input.assetId, tags: tags.sort() };
  });
}
