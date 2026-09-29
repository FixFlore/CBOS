import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { nowIso } from "../../db/client";
import { authorize } from "../../auth/permissions";
import type { Context } from "../../context";
import { FingerprintIndex } from "../../domain/media/fingerprint";
import {
  EXTENSION,
  isSystemFile,
  MIME,
  sniffFormat,
  type RejectionReason,
} from "../../domain/media/formats";
import { ConflictError, ValidationError } from "../../errors";
import { logger } from "../../logger";
import {
  computeDhash,
  extractMetadata,
  generateRenditions,
  PixelLimitError,
  readTechnical,
} from "../../media/analyze";
import {
  isInside,
  mediaDirs,
  putManagedOriginal,
  readOriginal,
  sha256,
  walkFiles,
  type ScannedFile,
} from "../../media/files";
import {
  allFingerprints,
  countSourcesForAsset,
  findAssetById,
  findAssetBySha,
  findPresentSourceByPath,
  findSource,
  hasRejection,
  insertAsset,
  insertBatch,
  insertDuplicateCandidate,
  insertRejection,
  insertSource,
  markRunningBatchesInterrupted,
  markUnseenSourcesMissing,
  promoteToManaged,
  setSourceStatus,
  updateBatch,
  upsertRendition,
  type BatchCounts,
} from "../../repositories/media";
import { recordAudit } from "../audit";

// Bulk ingestion of an existing image library (ADR-025, ADR-027, media-library.md § Ingestion).
//
// Guarantees:
// - Originals are only ever read (flag "r"). Nothing is written next to them.
// - `reference` mode indexes files in place; `copy` mode additionally stores a write-once managed copy.
// - Same bytes → same asset (exact duplicates stored once, every location recorded).
// - Near duplicates are only flagged as candidates for human review.
// - Invalid/unsupported files are recorded as rejections and left untouched.
// - Re-running is idempotent and fast: files whose size and mtime are unchanged are not re-read.

const input = z.object({
  rootPath: z.string().min(1),
  mode: z.enum(["reference", "copy"]).default("reference"),
});

export type IngestSummary = { batchId: number; status: "completed" | "failed" } & BatchCounts;

type Counters = BatchCounts;

function emptyCounters(): Counters {
  return {
    filesSeen: 0,
    assetsNew: 0,
    sourcesNew: 0,
    exactDuplicates: 0,
    unchangedSkipped: 0,
    sourcesChanged: 0,
    sourcesMissing: 0,
    rejected: 0,
    nearDuplicateCandidates: 0,
  };
}

// ponytail: in-process guard — one import at a time per server process. A CLI import running in a
// separate process at the same time is not detected; add a DB lease if that ever matters.
let importRunning = false;

export function isImportRunning(): boolean {
  return importRunning;
}

type Job = { ctx: Context; actorId: number; root: string; mode: "reference" | "copy" };

/** Authorizes, validates and claims the import slot. Throws before any work starts. */
async function prepareImport(ctx: Context, raw: unknown): Promise<Job> {
  const actor = authorize(ctx, "media.ingest");
  const parsed = input.safeParse(raw);
  if (!parsed.success) throw new ValidationError("Invalid ingestion input");
  if (importRunning) throw new ConflictError("An import is already running");
  importRunning = true; // claimed synchronously, before the first await
  try {
    const root = path.resolve(parsed.data.rootPath);
    const stat = await fs.promises.stat(root).catch(() => null);
    if (!stat?.isDirectory()) throw new ValidationError("Folder not found or not a directory");
    if (isInside(root, ctx.config.dataDir))
      throw new ValidationError("Cannot ingest BertoOS's own data directory");
    return { ctx, actorId: actor.userId, root, mode: parsed.data.mode };
  } catch (e) {
    importRunning = false;
    throw e;
  }
}

export async function ingestFolder(
  ctx: Context,
  raw: unknown,
  opts: { onProgress?: (c: Counters) => void } = {},
): Promise<IngestSummary> {
  const job = await prepareImport(ctx, raw);
  try {
    return await runImport(job, opts);
  } finally {
    importRunning = false;
  }
}

/**
 * For the web UI: validates synchronously (errors reach the user), then runs the import in the
 * background of the server process. Progress is visible through the batch record.
 */
export async function startImportInBackground(ctx: Context, raw: unknown): Promise<void> {
  const job = await prepareImport(ctx, raw);
  void runImport(job, {})
    .catch((e) => logger.error("background import failed", { error: e }))
    .finally(() => {
      importRunning = false;
    });
}

async function runImport(
  job: Job,
  opts: { onProgress?: (c: Counters) => void },
): Promise<IngestSummary> {
  const { ctx, root, mode } = job;
  const actor = { userId: job.actorId };
  const { db, config } = ctx;
  const dirs = mediaDirs(config.dataDir);
  const limits = config.media;
  const startedAt = nowIso();
  const interrupted = markRunningBatchesInterrupted(db, startedAt);
  if (interrupted)
    logger.warn("previous ingestion batches marked interrupted", { count: interrupted });

  const batch = insertBatch(db, {
    rootPath: root,
    mode,
    requestedBy: actor.userId,
    now: startedAt,
  });
  const c = emptyCounters();
  const index = new FingerprintIndex(limits.nearDuplicateMaxDistance);
  for (const f of allFingerprints(db)) index.add(f.id, f.dhash);

  const reject = (file: ScannedFile, reason: RejectionReason, detail?: string) => {
    c.rejected++;
    // Report each rejected file once; re-scans do not list it again.
    if (hasRejection(db, file.absPath, reason)) return;
    insertRejection(db, {
      batchId: batch.id,
      sourcePath: file.absPath,
      reason,
      detail: detail?.slice(0, 500) ?? null,
      now: nowIso(),
    });
  };

  let status: "completed" | "failed" = "completed";
  try {
    for await (const file of walkFiles(root, config.dataDir)) {
      if (isSystemFile(file.fileName)) continue;
      c.filesSeen++;
      await ingestOne(file);
      if (c.filesSeen % 100 === 0) {
        updateBatch(db, batch.id, c);
        opts.onProgress?.({ ...c });
      }
    }
    // Only a completed scan may conclude that files disappeared.
    c.sourcesMissing = markUnseenSourcesMissing(db, root + path.sep, startedAt, nowIso());
  } catch (e) {
    status = "failed";
    logger.error("media ingestion failed", { batchId: batch.id, error: e });
  }

  db.transaction((tx) => {
    updateBatch(tx, batch.id, { ...c, status, finishedAt: nowIso() });
    recordAudit(tx, {
      userId: actor.userId,
      action: "media.ingest_batch",
      entity: "media_ingest_batch",
      entityId: batch.id,
      changes: { mode, status, ...c },
    });
  });
  return { batchId: batch.id, status, ...c };

  async function ingestOne(file: ScannedFile): Promise<void> {
    const now = nowIso();
    const known = findPresentSourceByPath(db, file.absPath);
    if (known && known.source.sizeBytes === file.size && known.source.mtimeMs === file.mtimeMs) {
      setSourceStatus(db, known.source.id, "present", now);
      c.unchangedSkipped++;
      if (mode === "copy") await ensureManaged(known.source.assetId, file);
      return;
    }
    if (file.size > limits.maxFileBytes) return reject(file, "too_large", `${file.size} bytes`);

    let buffer: Buffer;
    try {
      buffer = await readOriginal(file.absPath);
    } catch (e) {
      return reject(file, "read_failed", (e as Error).message);
    }
    const sha = sha256(buffer);

    if (known) {
      if (known.assetSha === sha) {
        // Same bytes, only the file timestamp changed: still the same verified source.
        setSourceStatus(db, known.source.id, "present", now);
        c.unchangedSkipped++;
        return;
      }
      // The file at this path now has different content. Keep the old record, flag it.
      setSourceStatus(db, known.source.id, "changed", now);
      c.sourcesChanged++;
    }

    const existing = findAssetBySha(db, sha);
    if (existing) {
      const alreadyHere = findSource(db, file.absPath, existing.id);
      if (alreadyHere) {
        setSourceStatus(db, alreadyHere.id, "present", now);
        c.unchangedSkipped++;
      } else {
        if (countSourcesForAsset(db, existing.id) > 0) c.exactDuplicates++;
        insertSource(db, sourceValues(existing.id, file, now));
        c.sourcesNew++;
      }
      if (mode === "copy") await ensureManaged(existing.id, file, buffer);
      return;
    }

    const format = sniffFormat(buffer.subarray(0, 16));
    if (!format)
      return reject(file, "unsupported_format", path.extname(file.fileName) || "no extension");

    let prepared;
    try {
      const technical = await readTechnical(buffer, limits.maxPixels);
      const dhash = await computeDhash(buffer, limits.maxPixels);
      const extracted = await extractMetadata(buffer, technical);
      const renditions = await generateRenditions(buffer, sha, dirs, limits.maxPixels);
      const managedPath =
        mode === "copy" ? await putManagedOriginal(dirs, buffer, sha, EXTENSION[format]) : null;
      prepared = { technical, dhash, extracted, renditions, managedPath };
    } catch (e) {
      const msg = (e as Error).message ?? String(e);
      if (e instanceof PixelLimitError || /pixel limit/i.test(msg))
        return reject(file, "too_many_pixels", msg);
      return reject(file, "decode_failed", msg);
    }

    const { technical, dhash, extracted, renditions, managedPath } = prepared;
    const matches = index.query(dhash);
    const assetId = db.transaction((tx) => {
      const asset = insertAsset(tx, {
        sha256: sha,
        byteSize: buffer.length,
        mime: MIME[format],
        format,
        width: technical.width,
        height: technical.height,
        colorSpace: technical.colorSpace,
        channels: technical.channels,
        hasAlpha: technical.hasAlpha,
        orientation: technical.orientation,
        metadataJson: JSON.stringify(extracted.metadata),
        hasLocation: extracted.hasLocation,
        capturedAt: extracted.capturedAt,
        dhash,
        storageMode: managedPath ? "managed" : "referenced",
        managedPath,
        firstBatchId: batch.id,
        createdAt: now,
        updatedAt: now,
      });
      insertSource(tx, sourceValues(asset.id, file, now));
      for (const r of renditions) upsertRendition(tx, { assetId: asset.id, ...r, createdAt: now });
      for (const m of matches) {
        if (insertDuplicateCandidate(tx, asset.id, m.id, m.distance, now))
          c.nearDuplicateCandidates++;
      }
      return asset.id;
    });
    index.add(assetId, dhash);
    c.assetsNew++;
    c.sourcesNew++;
  }

  function sourceValues(assetId: number, file: ScannedFile, now: string) {
    return {
      assetId,
      batchId: batch.id,
      sourcePath: file.absPath,
      fileName: file.fileName,
      folderHint: file.relDir,
      sizeBytes: file.size,
      mtimeMs: file.mtimeMs,
      status: "present" as const,
      firstSeenAt: now,
      lastVerifiedAt: now,
    };
  }

  /** Copy mode: promote a referenced asset to the managed store (write-once, hash-verified). */
  async function ensureManaged(assetId: number, file: ScannedFile, buffer?: Buffer): Promise<void> {
    const asset = findAssetById(db, assetId);
    if (!asset || asset.storageMode === "managed") return;
    const bytes = buffer ?? (await readOriginal(file.absPath));
    if (sha256(bytes) !== asset.sha256) return; // file changed since indexing; handled on next scan
    const ext = asset.format === "png" ? "png" : "jpg";
    const rel = await putManagedOriginal(dirs, bytes, asset.sha256, ext);
    promoteToManaged(db, asset.id, rel, nowIso());
  }
}
