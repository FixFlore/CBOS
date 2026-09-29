import { z } from "zod";
import { nowIso, type Db } from "../../db/client";
import { authorize } from "../../auth/permissions";
import type { Context } from "../../context";
import { NotFoundError, ValidationError } from "../../errors";
import { findAssetById, insertLink, insertReviewEvent } from "../../repositories/media";
import { recordAudit } from "../audit";

// Optional product linking architecture (ADR-025). Links are many-to-many and can be added any
// time. WHICH catalog entities can be linked depends on the product model (A1, still open), so
// the registry below is intentionally EMPTY in Phase 1. Phase 2 registers its target types
// (e.g. whatever A1 decides a product/variant/set is) together with an existence check.

export type LinkTarget = {
  /** Verifies that the target exists (called inside the linking transaction). */
  exists: (db: Pick<Db, "select">, targetId: number) => boolean;
  /** Allowed link roles for this target type (e.g. primary, gallery — decided in Phase 2). */
  roles: readonly string[];
};

const registry = new Map<string, LinkTarget>();

export function registerLinkTarget(type: string, target: LinkTarget): void {
  if (registry.has(type)) throw new Error(`Link target already registered: ${type}`);
  registry.set(type, target);
}

export function registeredLinkTargets(): string[] {
  return [...registry.keys()];
}

const input = z.object({
  assetId: z.number().int().positive(),
  targetType: z.string().min(1).max(40),
  targetId: z.number().int().positive(),
  role: z.string().min(1).max(40),
  position: z.number().int().min(0).default(0),
});

export function linkAsset(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "media.link");
  const parsed = input.safeParse(raw);
  if (!parsed.success) throw new ValidationError("Invalid link input");
  const v = parsed.data;
  const target = registry.get(v.targetType);
  if (!target) {
    throw new ValidationError(
      `Unknown link target "${v.targetType}". Catalog link targets are registered in Phase 2, after the product model (A1) is decided.`,
    );
  }
  if (!target.roles.includes(v.role))
    throw new ValidationError(`Role "${v.role}" not allowed for ${v.targetType}`);
  return ctx.db.transaction((tx) => {
    if (!findAssetById(tx, v.assetId)) throw new NotFoundError();
    if (!target.exists(tx, v.targetId)) throw new NotFoundError("Link target not found");
    const now = nowIso();
    const link = insertLink(tx, { ...v, linkedBy: actor.userId, createdAt: now });
    insertReviewEvent(tx, {
      assetId: v.assetId,
      candidateId: null,
      event: "linked",
      userId: actor.userId,
      data: { targetType: v.targetType, targetId: v.targetId, role: v.role },
      now,
    });
    recordAudit(tx, {
      userId: actor.userId,
      action: "media.linked",
      entity: "media_asset",
      entityId: v.assetId,
      changes: { targetType: v.targetType, targetId: v.targetId, role: v.role },
    });
    return link;
  });
}
