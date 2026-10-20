import fs from "node:fs";
import sharp from "sharp";
import path from "node:path";
import { z } from "zod";
import { can, authorize } from "../../auth/permissions";
import type { Context } from "../../context";
import {
  RENDITION_KINDS,
  USAGE_STATUSES,
  type RenditionKind,
  type UsageStatus,
} from "../../db/schema";
import { ConflictError, NotFoundError, ValidationError } from "../../errors";
import { withoutLocation } from "../../media/analyze";
import { mediaDirs } from "../../media/files";
import {
  findAssetById,
  findRendition,
  firstFileNames,
  libraryCounts,
  listAssets,
  listCandidates,
  listLinksForAsset,
  listProblemSources,
  listRecentBatches,
  listRecentRejections,
  listReviewEvents,
  listSourcesForAsset,
  tagCounts,
  tagsForAsset,
  type AssetRow,
} from "../../repositories/media";

// Read-side use cases for the image library. Role-safe DTOs: location metadata, source paths and
// review internals are owner-only (permissions.md § Media). Sales never see `do_not_use` or
// archived assets.

const HIDDEN_FROM_SALES: UsageStatus[] = ["do_not_use"];

export type AssetCardDto = {
  id: number;
  title: string | null;
  fileName: string | null;
  width: number;
  height: number;
  format: string;
  usageStatus: UsageStatus;
  reviewStatus: "new" | "reviewed";
  version: number;
};

function card(a: AssetRow, fileName: string | undefined): AssetCardDto {
  return {
    id: a.id,
    title: a.title,
    fileName: fileName ?? null,
    width: a.width,
    height: a.height,
    format: a.format,
    usageStatus: a.usageStatus,
    reviewStatus: a.reviewStatus,
    version: a.version,
  };
}

/** Row-level visibility for the current principal. */
function visible(ctx: Context, a: AssetRow): boolean {
  if (can(ctx, "media.hidden.view")) return true;
  return !a.archivedAt && !HIDDEN_FROM_SALES.includes(a.usageStatus);
}

const listInput = z.object({
  reviewStatus: z.enum(["new", "reviewed"]).optional(),
  usageStatus: z.enum(USAGE_STATUSES).optional(),
  q: z.string().trim().max(120).optional(),
  tag: z.string().trim().toLowerCase().max(40).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(96).default(48),
});

export function listLibrary(ctx: Context, raw: unknown = {}) {
  authorize(ctx, "media.view");
  const parsed = listInput.safeParse(raw);
  if (!parsed.success) throw new ValidationError("Invalid filter");
  const f = parsed.data;
  const isOwner = can(ctx, "media.hidden.view");
  if (!isOwner && f.usageStatus && HIDDEN_FROM_SALES.includes(f.usageStatus))
    return { items: [], total: 0, page: f.page, pageSize: f.pageSize };
  const { rows, total } = listAssets(ctx.db, {
    reviewStatus: f.reviewStatus,
    usageStatus: f.usageStatus,
    excludeUsage: isOwner ? [] : HIDDEN_FROM_SALES,
    includeArchived: false,
    fileNameLike: f.q || undefined,
    tag: f.tag || undefined,
    limit: f.pageSize,
    offset: (f.page - 1) * f.pageSize,
  });
  const names = firstFileNames(
    ctx.db,
    rows.map((r) => r.id),
  );
  return {
    items: rows.map((r) => card(r, names.get(r.id))),
    total,
    page: f.page,
    pageSize: f.pageSize,
  };
}

export function getAssetDetail(ctx: Context, assetId: number) {
  authorize(ctx, "media.view");
  const a = findAssetById(ctx.db, assetId);
  if (!a || !visible(ctx, a)) throw new NotFoundError();
  const metadata = JSON.parse(a.metadataJson) as Record<string, unknown>;
  const showLocation = can(ctx, "media.location");
  const isOwner = can(ctx, "media.hidden.view");
  const sources = listSourcesForAsset(ctx.db, a.id);
  return {
    ...card(a, sources[0]?.fileName),
    mime: a.mime,
    byteSize: a.byteSize,
    colorSpace: a.colorSpace,
    hasAlpha: a.hasAlpha,
    capturedAt: a.capturedAt,
    tags: tagsForAsset(ctx.db, a.id),
    metadata: showLocation ? metadata : withoutLocation(metadata),
    hasLocation: showLocation ? a.hasLocation : undefined,
    storageMode: isOwner ? a.storageMode : undefined,
    archivedAt: isOwner ? a.archivedAt : undefined,
    sources: isOwner
      ? sources.map((s) => ({
          id: s.id,
          path: s.sourcePath,
          folderHint: s.folderHint,
          fileName: s.fileName,
          status: s.status,
          lastVerifiedAt: s.lastVerifiedAt,
        }))
      : undefined,
    duplicates: isOwner
      ? listCandidates(ctx.db, { assetId: a.id, limit: 50 }).map((d) => ({
          id: d.id,
          otherAssetId: d.assetAId === a.id ? d.assetBId : d.assetAId,
          distance: d.distance,
          decision: d.decision,
        }))
      : undefined,
    links: listLinksForAsset(ctx.db, a.id).map((l) => ({
      targetType: l.targetType,
      targetId: l.targetId,
      role: l.role,
    })),
    events: isOwner
      ? listReviewEvents(ctx.db, a.id, 50).map((e) => ({
          event: e.event,
          userId: e.userId,
          createdAt: e.createdAt,
        }))
      : undefined,
  };
}

export function getReviewQueue(ctx: Context) {
  authorize(ctx, "media.review");
  const counts = libraryCounts(ctx.db);
  const { rows: newAssets } = listAssets(ctx.db, {
    reviewStatus: "new",
    includeArchived: false,
    limit: 24,
    offset: 0,
  });
  const names = firstFileNames(
    ctx.db,
    newAssets.map((r) => r.id),
  );
  const batches = listRecentBatches(ctx.db, 5);
  return {
    counts,
    newAssets: newAssets.map((r) => card(r, names.get(r.id))),
    pendingDuplicates: listCandidates(ctx.db, { decision: "pending", limit: 20 }).map((d) => ({
      id: d.id,
      assetAId: d.assetAId,
      assetBId: d.assetBId,
      distance: d.distance,
    })),
    problemSources: listProblemSources(ctx.db, 20).map((s) => ({
      id: s.id,
      assetId: s.assetId,
      path: s.sourcePath,
      status: s.status,
    })),
    batches: batches.map((b) => ({
      id: b.id,
      rootPath: b.rootPath,
      mode: b.mode,
      status: b.status,
      startedAt: b.startedAt,
      finishedAt: b.finishedAt,
      filesSeen: b.filesSeen,
      assetsNew: b.assetsNew,
      exactDuplicates: b.exactDuplicates,
      nearDuplicateCandidates: b.nearDuplicateCandidates,
      rejected: b.rejected,
    })),
    rejections: listRecentRejections(ctx.db, 20).map((r) => ({
      id: r.id,
      path: r.sourcePath,
      reason: r.reason,
    })),
  };
}

export function getLibrarySummary(ctx: Context) {
  authorize(ctx, "media.view");
  const counts = libraryCounts(ctx.db);
  return can(ctx, "media.hidden.view")
    ? counts
    : { total: listLibrary(ctx, { pageSize: 1 }).total };
}

/** Resolve a rendition file for streaming. Enforces the same visibility as the detail view. */
export function getRenditionFile(ctx: Context, assetId: number, kind: string) {
  authorize(ctx, "media.view");
  if (!(RENDITION_KINDS as readonly string[]).includes(kind)) throw new NotFoundError();
  const a = findAssetById(ctx.db, assetId);
  if (!a || !visible(ctx, a)) throw new NotFoundError();
  const r = findRendition(ctx.db, a.id, kind as RenditionKind);
  if (!r) throw new NotFoundError();
  return {
    absPath: path.join(/*turbopackIgnore: true*/ mediaDirs(ctx.config.dataDir).renditions, r.path),
    mime: "image/webp",
    byteSize: r.byteSize,
  };
}

/** Tag chips for the library filter (only counting assets the principal may see). */
export function listTags(ctx: Context) {
  authorize(ctx, "media.view");
  return tagCounts(ctx.db, can(ctx, "media.hidden.view") ? [] : HIDDEN_FROM_SALES, 40);
}

/**
 * Owner-only download of the ORIGINAL file (never altered). Managed originals come from the
 * write-once store; referenced ones from the first present source, refused if the file on disk no
 * longer matches what was indexed (size/mtime) — re-scan first.
 */
export function getOriginalFile(ctx: Context, assetId: number) {
  authorize(ctx, "media.originals");
  const a = findAssetById(ctx.db, assetId);
  if (!a) throw new NotFoundError();
  const ext = a.format === "png" ? "png" : "jpg";
  const sources = listSourcesForAsset(ctx.db, a.id);
  const niceName = sources[0]?.fileName ?? `${a.sha256.slice(0, 12)}.${ext}`;
  if (a.storageMode === "managed" && a.managedPath) {
    const abs = path.join(
      /*turbopackIgnore: true*/ mediaDirs(ctx.config.dataDir).originals,
      a.managedPath,
    );
    if (!fs.existsSync(abs) || fs.statSync(abs).size !== a.byteSize) throw new NotFoundError();
    return { absPath: abs, fileName: niceName, mime: a.mime, byteSize: a.byteSize };
  }
  const src = sources.find((s) => s.status === "present");
  if (!src) throw new NotFoundError("Original file is not available");
  const st = fs.statSync(src.sourcePath, { throwIfNoEntry: false });
  if (!st) throw new NotFoundError("Original file is not available");
  if (st.size !== src.sizeBytes || Math.floor(st.mtimeMs) !== src.mtimeMs) {
    throw new ConflictError("The file changed on disk since it was indexed — re-scan the folder");
  }
  return { absPath: src.sourcePath, fileName: src.fileName, mime: a.mime, byteSize: a.byteSize };
}

/**
 * Where the subject sits in each photo, as insets in % of the preview (for CSS
 * `object-view-box`): product photos on a plain background with wide margins are shown cropped to
 * the product. Display only — nothing is written, originals are never touched (ADR-025).
 */
export async function contentInsets(ctx: Context, assetIds: number[]) {
  const out = new Map<number, [top: number, right: number, bottom: number, left: number]>();
  for (const id of new Set(assetIds)) {
    try {
      const file = getRenditionFile(ctx, id, "preview").absPath;
      const { width: W = 0, height: H = 0 } = await sharp(file).metadata();
      const { info } = await sharp(file)
        .trim({ threshold: 24 })
        .toBuffer({ resolveWithObject: true });
      const left = -(info.trimOffsetLeft ?? 0);
      const top = -(info.trimOffsetTop ?? 0);
      const pad = 0.02; // a little air around the product
      const pct = (v: number) => Math.max(0, Math.round(v * 1000) / 10);
      out.set(id, [
        pct(top / H - pad),
        pct((W - left - info.width) / W - pad),
        pct((H - top - info.height) / H - pad),
        pct(left / W - pad),
      ]);
    } catch {
      // No preview or a uniform image: shown as it is.
    }
  }
  return out;
}
