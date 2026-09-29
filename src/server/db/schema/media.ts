import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { users } from "./auth";

// Image library (ADR-025, ADR-027, docs/media-library.md). Independent of products:
// product links are optional and their target types are registered only in Phase 2.

export const STORAGE_MODES = ["referenced", "managed"] as const;
export const USAGE_STATUSES = ["unknown", "post_ready", "needs_work", "do_not_use"] as const;
export const REVIEW_STATUSES = ["new", "reviewed"] as const;
export const DERIVATION_STATUSES = ["proposed", "accepted", "rejected"] as const;
export const SOURCE_STATUSES = ["present", "missing", "changed"] as const;
export const BATCH_MODES = ["reference", "copy"] as const;
export const BATCH_STATUSES = ["running", "completed", "failed", "interrupted"] as const;
export const DUPLICATE_DECISIONS = [
  "pending",
  "same",
  "keep_both",
  "prefer_a",
  "prefer_b",
] as const;
export const RENDITION_KINDS = ["thumb", "preview"] as const;

export type UsageStatus = (typeof USAGE_STATUSES)[number];
export type DuplicateDecision = (typeof DUPLICATE_DECISIONS)[number];
export type RenditionKind = (typeof RENDITION_KINDS)[number];

export const mediaIngestBatches = sqliteTable(
  "media_ingest_batches",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    rootPath: text("root_path").notNull(),
    mode: text("mode", { enum: BATCH_MODES }).notNull(),
    status: text("status", { enum: BATCH_STATUSES }).notNull(),
    requestedBy: integer("requested_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    startedAt: text("started_at").notNull(),
    finishedAt: text("finished_at"),
    filesSeen: integer("files_seen").notNull().default(0),
    assetsNew: integer("assets_new").notNull().default(0),
    sourcesNew: integer("sources_new").notNull().default(0),
    exactDuplicates: integer("exact_duplicates").notNull().default(0),
    unchangedSkipped: integer("unchanged_skipped").notNull().default(0),
    sourcesChanged: integer("sources_changed").notNull().default(0),
    sourcesMissing: integer("sources_missing").notNull().default(0),
    rejected: integer("rejected").notNull().default(0),
    nearDuplicateCandidates: integer("near_duplicate_candidates").notNull().default(0),
  },
  (t) => [
    check("media_batches_mode_check", sql`${t.mode} IN ('reference','copy')`),
    check(
      "media_batches_status_check",
      sql`${t.status} IN ('running','completed','failed','interrupted')`,
    ),
  ],
);

export const mediaAssets = sqliteTable(
  "media_assets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // Identity of the content: SHA-256 of the original bytes (file names repeat — evidence).
    sha256: text("sha256").notNull().unique(),
    byteSize: integer("byte_size").notNull(),
    mime: text("mime").notNull(),
    format: text("format").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    colorSpace: text("color_space"),
    channels: integer("channels"),
    hasAlpha: integer("has_alpha", { mode: "boolean" }).notNull(),
    orientation: integer("orientation"),
    // Extracted EXIF/IPTC/XMP (validated JSON). May contain location — owner-only.
    metadataJson: text("metadata_json").notNull(),
    hasLocation: integer("has_location", { mode: "boolean" }).notNull(),
    capturedAt: text("captured_at"),
    // 64-bit difference hash (16 hex chars) for near-duplicate detection.
    dhash: text("dhash").notNull(),
    storageMode: text("storage_mode", { enum: STORAGE_MODES }).notNull(),
    // Relative path inside data/media/originals when managed (write-once).
    managedPath: text("managed_path"),
    usageStatus: text("usage_status", { enum: USAGE_STATUSES }).notNull().default("unknown"),
    reviewStatus: text("review_status", { enum: REVIEW_STATUSES }).notNull().default("new"),
    title: text("title"),
    derivedFromAssetId: integer("derived_from_asset_id").references(
      (): AnySQLiteColumn => mediaAssets.id,
      {
        onDelete: "restrict",
      },
    ),
    derivationJson: text("derivation_json"),
    derivationStatus: text("derivation_status", { enum: DERIVATION_STATUSES }),
    firstBatchId: integer("first_batch_id").references(() => mediaIngestBatches.id, {
      onDelete: "restrict",
    }),
    archivedAt: text("archived_at"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    check("media_assets_storage_check", sql`${t.storageMode} IN ('referenced','managed')`),
    check(
      "media_assets_managed_path_check",
      sql`(${t.storageMode} = 'managed') = (${t.managedPath} IS NOT NULL)`,
    ),
    check(
      "media_assets_usage_check",
      sql`${t.usageStatus} IN ('unknown','post_ready','needs_work','do_not_use')`,
    ),
    check("media_assets_review_check", sql`${t.reviewStatus} IN ('new','reviewed')`),
    check(
      "media_assets_derivation_check",
      sql`${t.derivationStatus} IS NULL OR ${t.derivationStatus} IN ('proposed','accepted','rejected')`,
    ),
    check("media_assets_dhash_check", sql`length(${t.dhash}) = 16`),
    index("media_assets_review_idx").on(t.reviewStatus),
    index("media_assets_usage_idx").on(t.usageStatus),
  ],
);

export const mediaSources = sqliteTable(
  "media_sources",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    assetId: integer("asset_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    batchId: integer("batch_id")
      .notNull()
      .references(() => mediaIngestBatches.id, { onDelete: "restrict" }),
    // Absolute path where the file was found, exactly as on disk.
    sourcePath: text("source_path").notNull(),
    fileName: text("file_name").notNull(),
    // Folder relative to the batch root, e.g. "Door/Bella" — a hint, never a product link.
    folderHint: text("folder_hint").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    mtimeMs: integer("mtime_ms").notNull(),
    status: text("status", { enum: SOURCE_STATUSES }).notNull().default("present"),
    firstSeenAt: text("first_seen_at").notNull(),
    lastVerifiedAt: text("last_verified_at").notNull(),
  },
  (t) => [
    check("media_sources_status_check", sql`${t.status} IN ('present','missing','changed')`),
    uniqueIndex("media_sources_path_asset_uq").on(t.sourcePath, t.assetId),
    index("media_sources_asset_idx").on(t.assetId),
    index("media_sources_path_idx").on(t.sourcePath),
  ],
);

export const mediaIngestRejections = sqliteTable(
  "media_ingest_rejections",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    batchId: integer("batch_id")
      .notNull()
      .references(() => mediaIngestBatches.id, { onDelete: "restrict" }),
    sourcePath: text("source_path").notNull(),
    reason: text("reason").notNull(),
    detail: text("detail"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("media_rejections_batch_idx").on(t.batchId)],
);

export const mediaRenditions = sqliteTable(
  "media_renditions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    assetId: integer("asset_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    kind: text("kind", { enum: RENDITION_KINDS }).notNull(),
    // Relative to data/media/renditions. Regenerable; never an original.
    path: text("path").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    byteSize: integer("byte_size").notNull(),
    format: text("format").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    check("media_renditions_kind_check", sql`${t.kind} IN ('thumb','preview')`),
    uniqueIndex("media_renditions_asset_kind_uq").on(t.assetId, t.kind),
  ],
);

// Optional links to catalog entities. Target types are NOT fixed here because the product model
// (A1) is still open; a registry in code validates targets and is empty until Phase 2.
export const mediaLinks = sqliteTable(
  "media_links",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    assetId: integer("asset_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    targetType: text("target_type").notNull(),
    targetId: integer("target_id").notNull(),
    role: text("role").notNull(),
    position: integer("position").notNull().default(0),
    linkedBy: integer("linked_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("media_links_uq").on(t.assetId, t.targetType, t.targetId, t.role),
    index("media_links_target_idx").on(t.targetType, t.targetId),
  ],
);

export const mediaDuplicateCandidates = sqliteTable(
  "media_duplicate_candidates",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // Always stored with assetAId < assetBId so a pair appears once.
    assetAId: integer("asset_a_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    assetBId: integer("asset_b_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    method: text("method").notNull(),
    distance: integer("distance").notNull(),
    decision: text("decision", { enum: DUPLICATE_DECISIONS }).notNull().default("pending"),
    decidedBy: integer("decided_by").references(() => users.id, { onDelete: "restrict" }),
    decidedAt: text("decided_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    check("media_dup_order_check", sql`${t.assetAId} < ${t.assetBId}`),
    check(
      "media_dup_decision_check",
      sql`${t.decision} IN ('pending','same','keep_both','prefer_a','prefer_b')`,
    ),
    uniqueIndex("media_dup_pair_uq").on(t.assetAId, t.assetBId, t.method),
    index("media_dup_decision_idx").on(t.decision),
  ],
);

export const mediaReviewEvents = sqliteTable(
  "media_review_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    assetId: integer("asset_id").references(() => mediaAssets.id, { onDelete: "restrict" }),
    candidateId: integer("candidate_id").references(() => mediaDuplicateCandidates.id, {
      onDelete: "restrict",
    }),
    event: text("event").notNull(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    dataJson: text("data_json"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("media_review_events_asset_idx").on(t.assetId)],
);

// Free-form tags set by reviewers (lower-case, trimmed). One row per asset × tag.
export const mediaAssetTags = sqliteTable(
  "media_asset_tags",
  {
    assetId: integer("asset_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    tag: text("tag").notNull(),
    addedBy: integer("added_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.assetId, t.tag] }),
    check(
      "media_asset_tags_tag_check",
      sql`${t.tag} = lower(trim(${t.tag})) AND length(${t.tag}) BETWEEN 1 AND 40`,
    ),
    index("media_asset_tags_tag_idx").on(t.tag),
  ],
);
