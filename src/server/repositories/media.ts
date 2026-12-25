import { and, count, desc, eq, inArray, isNull, lt, ne, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import {
  mediaAssets,
  mediaAssetTags,
  mediaDuplicateCandidates,
  mediaIngestBatches,
  mediaIngestRejections,
  mediaLinks,
  mediaRenditions,
  mediaReviewEvents,
  mediaSources,
  type DuplicateDecision,
  type RenditionKind,
  type UsageStatus,
} from "../db/schema";

// Query-only access to the image library tables. Scoping decisions (e.g. what sales may see)
// are passed in explicitly by use cases (bertoos-database rule 2).
type Tx = Pick<Db, "select" | "insert" | "update">;

export type AssetInsert = typeof mediaAssets.$inferInsert;
export type AssetRow = typeof mediaAssets.$inferSelect;

// ---- batches -------------------------------------------------------------------------------

export function markRunningBatchesInterrupted(db: Tx, now: string) {
  return db
    .update(mediaIngestBatches)
    .set({ status: "interrupted", finishedAt: now })
    .where(eq(mediaIngestBatches.status, "running"))
    .run().changes;
}

export function insertBatch(
  db: Tx,
  v: { rootPath: string; mode: "reference" | "copy"; requestedBy: number; now: string },
) {
  return db
    .insert(mediaIngestBatches)
    .values({
      rootPath: v.rootPath,
      mode: v.mode,
      status: "running",
      requestedBy: v.requestedBy,
      startedAt: v.now,
    })
    .returning()
    .get();
}

export type BatchCounts = Omit<
  typeof mediaIngestBatches.$inferSelect,
  "id" | "rootPath" | "mode" | "status" | "requestedBy" | "startedAt" | "finishedAt"
>;

export function updateBatch(
  db: Tx,
  id: number,
  v: Partial<BatchCounts> & { status?: "running" | "completed" | "failed"; finishedAt?: string },
) {
  db.update(mediaIngestBatches).set(v).where(eq(mediaIngestBatches.id, id)).run();
}

export function listRecentBatches(db: Tx, limit: number) {
  return db
    .select()
    .from(mediaIngestBatches)
    .orderBy(desc(mediaIngestBatches.id))
    .limit(limit)
    .all();
}

export function insertRejection(
  db: Tx,
  v: { batchId: number; sourcePath: string; reason: string; detail: string | null; now: string },
) {
  db.insert(mediaIngestRejections)
    .values({
      batchId: v.batchId,
      sourcePath: v.sourcePath,
      reason: v.reason,
      detail: v.detail,
      createdAt: v.now,
    })
    .run();
}

export function hasRejection(db: Tx, sourcePath: string, reason: string): boolean {
  return !!db
    .select({ id: mediaIngestRejections.id })
    .from(mediaIngestRejections)
    .where(
      and(
        eq(mediaIngestRejections.sourcePath, sourcePath),
        eq(mediaIngestRejections.reason, reason),
      ),
    )
    .get();
}

export function listRecentRejections(db: Tx, limit: number) {
  return db
    .select()
    .from(mediaIngestRejections)
    .orderBy(desc(mediaIngestRejections.id))
    .limit(limit)
    .all();
}

// ---- assets & sources ----------------------------------------------------------------------

export function findAssetBySha(db: Tx, sha: string) {
  return db.select().from(mediaAssets).where(eq(mediaAssets.sha256, sha)).get();
}

export function findAssetById(db: Tx, id: number) {
  return db.select().from(mediaAssets).where(eq(mediaAssets.id, id)).get();
}

export function insertAsset(db: Tx, v: AssetInsert) {
  return db.insert(mediaAssets).values(v).returning().get();
}

export function allFingerprints(db: Tx) {
  return db
    .select({ id: mediaAssets.id, dhash: mediaAssets.dhash })
    .from(mediaAssets)
    .where(isNull(mediaAssets.archivedAt))
    .all();
}

/** Latest source record for a path whose file is still considered present. */
export function findPresentSourceByPath(db: Tx, sourcePath: string) {
  return db
    .select({ source: mediaSources, assetSha: mediaAssets.sha256 })
    .from(mediaSources)
    .innerJoin(mediaAssets, eq(mediaAssets.id, mediaSources.assetId))
    .where(and(eq(mediaSources.sourcePath, sourcePath), eq(mediaSources.status, "present")))
    .orderBy(desc(mediaSources.id))
    .get();
}

export function findSource(db: Tx, sourcePath: string, assetId: number) {
  return db
    .select()
    .from(mediaSources)
    .where(and(eq(mediaSources.sourcePath, sourcePath), eq(mediaSources.assetId, assetId)))
    .get();
}

export function countSourcesForAsset(db: Tx, assetId: number): number {
  return (
    db.select({ n: count() }).from(mediaSources).where(eq(mediaSources.assetId, assetId)).get()
      ?.n ?? 0
  );
}

export function insertSource(db: Tx, v: typeof mediaSources.$inferInsert) {
  return db.insert(mediaSources).values(v).returning().get();
}

export function setSourceStatus(
  db: Tx,
  id: number,
  status: "present" | "missing" | "changed",
  now: string,
) {
  db.update(mediaSources).set({ status, lastVerifiedAt: now }).where(eq(mediaSources.id, id)).run();
}

/** Sources under `rootPrefix` that were not seen by the scan that started at `scanStartedAt`. */
export function markUnseenSourcesMissing(
  db: Tx,
  rootPrefix: string,
  scanStartedAt: string,
  now: string,
): number {
  const escaped = rootPrefix.replace(/[\\%_]/g, (c) => `\\${c}`);
  return db
    .update(mediaSources)
    .set({ status: "missing", lastVerifiedAt: now })
    .where(
      and(
        eq(mediaSources.status, "present"),
        lt(mediaSources.lastVerifiedAt, scanStartedAt),
        sql`${mediaSources.sourcePath} LIKE ${escaped + "%"} ESCAPE '\\'`,
      ),
    )
    .run().changes;
}

export function listSourcesForAsset(db: Tx, assetId: number) {
  return db
    .select()
    .from(mediaSources)
    .where(eq(mediaSources.assetId, assetId))
    .orderBy(mediaSources.id)
    .all();
}

export function promoteToManaged(db: Tx, assetId: number, managedPath: string, now: string) {
  db.update(mediaAssets)
    .set({ storageMode: "managed", managedPath, updatedAt: now })
    .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.storageMode, "referenced")))
    .run();
}

// ---- renditions ----------------------------------------------------------------------------

export function upsertRendition(db: Tx, v: typeof mediaRenditions.$inferInsert) {
  db.insert(mediaRenditions)
    .values(v)
    .onConflictDoUpdate({
      target: [mediaRenditions.assetId, mediaRenditions.kind],
      set: {
        path: v.path,
        width: v.width,
        height: v.height,
        byteSize: v.byteSize,
        format: v.format,
        createdAt: v.createdAt,
      },
    })
    .run();
}

export function findRendition(db: Tx, assetId: number, kind: RenditionKind) {
  return db
    .select()
    .from(mediaRenditions)
    .where(and(eq(mediaRenditions.assetId, assetId), eq(mediaRenditions.kind, kind)))
    .get();
}

// ---- duplicates ----------------------------------------------------------------------------

export function insertDuplicateCandidate(
  db: Tx,
  a: number,
  b: number,
  distance: number,
  now: string,
): boolean {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const r = db
    .insert(mediaDuplicateCandidates)
    .values({ assetAId: lo, assetBId: hi, method: "dhash", distance, createdAt: now })
    .onConflictDoNothing()
    .run();
  return r.changes > 0;
}

export function findCandidate(db: Tx, id: number) {
  return db
    .select()
    .from(mediaDuplicateCandidates)
    .where(eq(mediaDuplicateCandidates.id, id))
    .get();
}

export function decideCandidate(
  db: Tx,
  id: number,
  decision: DuplicateDecision,
  userId: number,
  now: string,
) {
  db.update(mediaDuplicateCandidates)
    .set({ decision, decidedBy: userId, decidedAt: now })
    .where(eq(mediaDuplicateCandidates.id, id))
    .run();
}

/**
 * Near-duplicate pairs shown for review: not those involving a 3D render layer (a "…/3D" folder or
 * below it). The colour layers of one rendered door look alike by design (owner, 2026-11-17).
 */
const notRenderLayers = sql`NOT EXISTS (SELECT 1 FROM ${mediaSources} s
  WHERE s.asset_id IN (${mediaDuplicateCandidates.assetAId}, ${mediaDuplicateCandidates.assetBId})
  AND (s.folder_hint LIKE '%/3D' OR s.folder_hint LIKE '%/3D/%'))`;

export function listCandidates(
  db: Tx,
  opts: { assetId?: number; decision?: DuplicateDecision; limit: number },
) {
  const conds: SQL[] = [];
  if (opts.assetId) {
    conds.push(
      or(
        eq(mediaDuplicateCandidates.assetAId, opts.assetId),
        eq(mediaDuplicateCandidates.assetBId, opts.assetId),
      )!,
    );
  }
  if (opts.decision) conds.push(eq(mediaDuplicateCandidates.decision, opts.decision));
  conds.push(notRenderLayers);
  return db
    .select()
    .from(mediaDuplicateCandidates)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(mediaDuplicateCandidates.distance, mediaDuplicateCandidates.id)
    .limit(opts.limit)
    .all();
}

// ---- library queries -----------------------------------------------------------------------

export type AssetFilter = {
  reviewStatus?: "new" | "reviewed";
  usageStatus?: UsageStatus;
  excludeUsage?: UsageStatus[];
  includeArchived: boolean;
  fileNameLike?: string;
  tag?: string;
  limit: number;
  offset: number;
};

function assetWhere(f: AssetFilter): SQL | undefined {
  const conds: SQL[] = [];
  if (!f.includeArchived) conds.push(isNull(mediaAssets.archivedAt));
  if (f.reviewStatus) conds.push(eq(mediaAssets.reviewStatus, f.reviewStatus));
  if (f.usageStatus) conds.push(eq(mediaAssets.usageStatus, f.usageStatus));
  for (const u of f.excludeUsage ?? []) conds.push(ne(mediaAssets.usageStatus, u));
  if (f.fileNameLike) {
    const escaped = f.fileNameLike.replace(/[\\%_]/g, (c) => `\\${c}`);
    const like = "%" + escaped + "%";
    // ponytail: LIKE scan over names, folders, titles and tags — fine for tens of thousands of
    // images; switch to an FTS5 index if search gets slow on the full library.
    conds.push(
      sql`(${mediaAssets.title} LIKE ${like} ESCAPE '\\'
        OR EXISTS (SELECT 1 FROM media_sources s WHERE s.asset_id = ${mediaAssets.id}
          AND (s.file_name LIKE ${like} ESCAPE '\\' OR s.folder_hint LIKE ${like} ESCAPE '\\'))
        OR EXISTS (SELECT 1 FROM media_asset_tags t WHERE t.asset_id = ${mediaAssets.id}
          AND t.tag LIKE ${like.toLowerCase()} ESCAPE '\\'))`,
    );
  }
  if (f.tag) {
    conds.push(
      sql`EXISTS (SELECT 1 FROM media_asset_tags t WHERE t.asset_id = ${mediaAssets.id} AND t.tag = ${f.tag})`,
    );
  }
  return conds.length ? and(...conds) : undefined;
}

export function listAssets(db: Tx, f: AssetFilter) {
  const where = assetWhere(f);
  const rows = db
    .select()
    .from(mediaAssets)
    .where(where)
    .orderBy(desc(mediaAssets.id))
    .limit(f.limit)
    .offset(f.offset)
    .all();
  const total = db.select({ n: count() }).from(mediaAssets).where(where).get()?.n ?? 0;
  return { rows, total };
}

export function firstFileNames(db: Tx, assetIds: number[]): Map<number, string> {
  if (!assetIds.length) return new Map();
  const rows = db
    .select({ assetId: mediaSources.assetId, fileName: mediaSources.fileName, id: mediaSources.id })
    .from(mediaSources)
    .where(inArray(mediaSources.assetId, assetIds))
    .orderBy(mediaSources.id)
    .all();
  const map = new Map<number, string>();
  for (const r of rows) if (!map.has(r.assetId)) map.set(r.assetId, r.fileName);
  return map;
}

export function libraryCounts(db: Tx) {
  const one = (where: SQL | undefined) =>
    db.select({ n: count() }).from(mediaAssets).where(where).get()?.n ?? 0;
  return {
    total: one(isNull(mediaAssets.archivedAt)),
    newForReview: one(and(isNull(mediaAssets.archivedAt), eq(mediaAssets.reviewStatus, "new"))),
    withLocation: one(and(isNull(mediaAssets.archivedAt), eq(mediaAssets.hasLocation, true))),
    pendingDuplicates:
      db
        .select({ n: count() })
        .from(mediaDuplicateCandidates)
        .where(and(eq(mediaDuplicateCandidates.decision, "pending"), notRenderLayers))
        .get()?.n ?? 0,
    changedOrMissingSources:
      db.select({ n: count() }).from(mediaSources).where(ne(mediaSources.status, "present")).get()
        ?.n ?? 0,
  };
}

export function listProblemSources(db: Tx, limit: number) {
  return db
    .select()
    .from(mediaSources)
    .where(ne(mediaSources.status, "present"))
    .orderBy(desc(mediaSources.id))
    .limit(limit)
    .all();
}

// ---- review --------------------------------------------------------------------------------

export function updateAssetReviewFields(
  db: Tx,
  id: number,
  expectedVersion: number,
  v: Partial<{
    usageStatus: UsageStatus;
    reviewStatus: "new" | "reviewed";
    title: string | null;
    archivedAt: string;
  }>,
  now: string,
) {
  return db
    .update(mediaAssets)
    .set({ ...v, updatedAt: now, version: expectedVersion + 1 })
    .where(and(eq(mediaAssets.id, id), eq(mediaAssets.version, expectedVersion)))
    .returning()
    .get();
}

export function insertReviewEvent(
  db: Tx,
  v: {
    assetId: number | null;
    candidateId: number | null;
    event: string;
    userId: number;
    data: unknown;
    now: string;
  },
) {
  db.insert(mediaReviewEvents)
    .values({
      assetId: v.assetId,
      candidateId: v.candidateId,
      event: v.event,
      userId: v.userId,
      dataJson: v.data === undefined ? null : JSON.stringify(v.data),
      createdAt: v.now,
    })
    .run();
}

export function listReviewEvents(db: Tx, assetId: number, limit: number) {
  return db
    .select()
    .from(mediaReviewEvents)
    .where(eq(mediaReviewEvents.assetId, assetId))
    .orderBy(desc(mediaReviewEvents.id))
    .limit(limit)
    .all();
}

// ---- links ---------------------------------------------------------------------------------

export function listLinksForAsset(db: Tx, assetId: number) {
  return db.select().from(mediaLinks).where(eq(mediaLinks.assetId, assetId)).all();
}

export function insertLink(db: Tx, v: typeof mediaLinks.$inferInsert) {
  return db.insert(mediaLinks).values(v).returning().get();
}

// ---- tags ----------------------------------------------------------------------------------

export function tagsForAsset(db: Tx, assetId: number): string[] {
  return db
    .select({ tag: mediaAssetTags.tag })
    .from(mediaAssetTags)
    .where(eq(mediaAssetTags.assetId, assetId))
    .orderBy(mediaAssetTags.tag)
    .all()
    .map((r) => r.tag);
}

/** Replaces an asset's tag set. Returns what was added and removed. */
export function replaceTags(
  db: Pick<Db, "select" | "insert" | "update" | "delete">,
  assetId: number,
  tags: string[],
  userId: number,
  now: string,
) {
  const current = new Set(tagsForAsset(db, assetId));
  const wanted = new Set(tags);
  const removed = [...current].filter((t) => !wanted.has(t));
  const added = [...wanted].filter((t) => !current.has(t));
  for (const t of removed) {
    db.delete(mediaAssetTags)
      .where(and(eq(mediaAssetTags.assetId, assetId), eq(mediaAssetTags.tag, t)))
      .run();
  }
  for (const t of added) {
    db.insert(mediaAssetTags).values({ assetId, tag: t, addedBy: userId, createdAt: now }).run();
  }
  return { added, removed };
}

/** Tags with how many visible assets carry them (for filter chips). */
export function tagCounts(db: Pick<Db, "all">, excludeUsage: UsageStatus[], limit: number) {
  const hidden = excludeUsage.length
    ? sql` AND a.usage_status NOT IN (${sql.join(
        excludeUsage.map((u) => sql`${u}`),
        sql`, `,
      )})`
    : sql``;
  return db.all<{ tag: string; n: number }>(
    sql`SELECT t.tag AS tag, count(*) AS n FROM media_asset_tags t
        JOIN media_assets a ON a.id = t.asset_id
        WHERE a.archived_at IS NULL${hidden}
        GROUP BY t.tag ORDER BY n DESC, t.tag LIMIT ${limit}`,
  );
}

// ---- prototype catalog (photo folders) ----------------------------------------------------

/** Photo folders under a top-level folder, with a cover image and photo count. */
export function listFolderGroups(
  db: Pick<Db, "all">,
  topFolder: string,
  excludeUsage: UsageStatus[],
) {
  const hidden = excludeUsage.length
    ? sql` AND a.usage_status NOT IN (${sql.join(
        excludeUsage.map((u) => sql`${u}`),
        sql`, `,
      )})`
    : sql``;
  const escaped = topFolder.replace(/[\\%_]/g, (c) => `\\${c}`);
  // A scan started from inside the top folder records "Lisa" instead of "Tryezari/Lisa" (immutable
  // provenance); its real path still ends in "/Tryezari/Lisa/<file>".
  const tail = sql`${`/${topFolder}/`} || s.folder_hint || '/' || s.file_name`;
  return db.all<{ folder: string; photos: number; coverId: number }>(
    sql`WITH f AS (
          SELECT a.id, a.usage_status,
            CASE WHEN s.folder_hint LIKE ${escaped + "/%"} ESCAPE '\\' THEN s.folder_hint
              ELSE ${topFolder + "/"} || s.folder_hint END AS folder
          FROM media_sources s JOIN media_assets a ON a.id = s.asset_id
          WHERE s.status = 'present' AND a.archived_at IS NULL
            AND (s.folder_hint LIKE ${escaped + "/%"} ESCAPE '\\'
              OR (s.folder_hint <> ''
                AND substr(replace(s.source_path, char(92), '/'), -length(${tail})) = ${tail})))
        SELECT a.folder, count(DISTINCT a.id) AS photos,
          (SELECT f2.id FROM f f2 WHERE f2.folder = a.folder
            ORDER BY (f2.usage_status = 'post_ready') DESC, f2.id LIMIT 1) AS coverId
        FROM f a WHERE 1 = 1${hidden}
        GROUP BY a.folder ORDER BY a.folder`,
  );
}

/**
 * A source directly in `folder` ("Sofa/Noah"). The folder hint depends on the root a scan
 * started from (immutable provenance), so a file scanned from inside the folder itself also
 * matches by the tail of its real path.
 */
function inFolder(folder: string) {
  const tail = sql`${`/${folder}/`} || s.file_name`;
  return sql`(s.folder_hint = ${folder} OR substr(replace(s.source_path, char(92), '/'), -length(${tail})) = ${tail})`;
}

/** Visible asset ids stored in exactly this folder (post-ready first). */
export function listFolderAssetIds(
  db: Pick<Db, "all">,
  folder: string,
  excludeUsage: UsageStatus[],
) {
  const hidden = excludeUsage.length
    ? sql` AND a.usage_status NOT IN (${sql.join(
        excludeUsage.map((u) => sql`${u}`),
        sql`, `,
      )})`
    : sql``;
  return db
    .all<{ id: number }>(
      sql`SELECT DISTINCT a.id AS id, (a.usage_status = 'post_ready') AS pr
          FROM media_sources s JOIN media_assets a ON a.id = s.asset_id
          WHERE ${inFolder(folder)} AND s.status = 'present' AND a.archived_at IS NULL${hidden}
          ORDER BY pr DESC, a.id`,
    )
    .map((r) => r.id);
}

/** Visible assets in exactly this folder, keyed by source file name (for ordered 360° frames). */
export function folderAssetsByFileName(
  db: Pick<Db, "all">,
  folder: string,
  excludeUsage: UsageStatus[],
): Map<string, number> {
  const hidden = excludeUsage.length
    ? sql` AND a.usage_status NOT IN (${sql.join(
        excludeUsage.map((u) => sql`${u}`),
        sql`, `,
      )})`
    : sql``;
  const rows = db.all<{ id: number; fileName: string }>(
    sql`SELECT a.id AS id, s.file_name AS fileName
        FROM media_sources s JOIN media_assets a ON a.id = s.asset_id
        WHERE ${inFolder(folder)} AND s.status = 'present' AND a.archived_at IS NULL${hidden}`,
  );
  return new Map(rows.map((r) => [r.fileName, r.id]));
}
