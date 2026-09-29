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
import { NotFoundError, ValidationError } from "../../errors";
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
  listRejectionsForBatches,
  listReviewEvents,
  listSourcesForAsset,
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
  if (ctx.principal?.role === "owner") return true;
  return !a.archivedAt && !HIDDEN_FROM_SALES.includes(a.usageStatus);
}

const listInput = z.object({
  reviewStatus: z.enum(["new", "reviewed"]).optional(),
  usageStatus: z.enum(USAGE_STATUSES).optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(96).default(48),
});

export function listLibrary(ctx: Context, raw: unknown = {}) {
  const principal = authorize(ctx, "media.read");
  const parsed = listInput.safeParse(raw);
  if (!parsed.success) throw new ValidationError("Invalid filter");
  const f = parsed.data;
  const isOwner = principal.role === "owner";
  if (!isOwner && f.usageStatus && HIDDEN_FROM_SALES.includes(f.usageStatus))
    return { items: [], total: 0, page: f.page, pageSize: f.pageSize };
  const { rows, total } = listAssets(ctx.db, {
    reviewStatus: f.reviewStatus,
    usageStatus: f.usageStatus,
    excludeUsage: isOwner ? [] : HIDDEN_FROM_SALES,
    includeArchived: false,
    fileNameLike: f.q || undefined,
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
  const principal = authorize(ctx, "media.read");
  const a = findAssetById(ctx.db, assetId);
  if (!a || !visible(ctx, a)) throw new NotFoundError();
  const metadata = JSON.parse(a.metadataJson) as Record<string, unknown>;
  const showLocation = can(principal.role, "media.location.read");
  const isOwner = principal.role === "owner";
  const sources = listSourcesForAsset(ctx.db, a.id);
  return {
    ...card(a, sources[0]?.fileName),
    mime: a.mime,
    byteSize: a.byteSize,
    colorSpace: a.colorSpace,
    hasAlpha: a.hasAlpha,
    capturedAt: a.capturedAt,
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
    rejections: listRejectionsForBatches(
      ctx.db,
      batches.map((b) => b.id),
      20,
    ).map((r) => ({
      id: r.id,
      path: r.sourcePath,
      reason: r.reason,
    })),
  };
}

export function getLibrarySummary(ctx: Context) {
  const principal = authorize(ctx, "media.read");
  const counts = libraryCounts(ctx.db);
  return principal.role === "owner" ? counts : { total: listLibrary(ctx, { pageSize: 1 }).total };
}

/** Resolve a rendition file for streaming. Enforces the same visibility as the detail view. */
export function getRenditionFile(ctx: Context, assetId: number, kind: string) {
  authorize(ctx, "media.read");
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
