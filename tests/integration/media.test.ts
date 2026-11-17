import fs from "node:fs";
import path from "node:path";
import exifr from "exifr";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mediaAssets, mediaSources } from "@/server/db/schema";
import { listFolderAssetIds } from "@/server/repositories/media";
import { ingestFolder } from "@/server/usecases/media/ingest";
import {
  getAssetDetail,
  getRenditionFile,
  getReviewQueue,
  listLibrary,
} from "@/server/usecases/media/library";
import { linkAsset, registeredLinkTargets } from "@/server/usecases/media/links";
import {
  archiveAsset,
  decideDuplicate,
  markReviewed,
  setUsageStatus,
} from "@/server/usecases/media/review";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";
import { makeJpeg, makePng, snapshotTree } from "../helpers/images";

let env: TestEnv;
let config: ReturnType<typeof testConfig>;
let lib: string;
let users: Awaited<ReturnType<typeof seedUsers>>;
const owner = () => ctxFor(env.db, config, users.ownerP);
const sales = () => ctxFor(env.db, config, users.salesP);

beforeEach(async () => {
  env = await createTestDb();
  config = testConfig(env.dataDir);
  users = await seedUsers(env.db, config);
  lib = path.join(env.dir, "library"); // a stand-in for the existing Ciao Berto folders
  await makeJpeg(path.join(lib, "Door", "Bella", "25252.jpg"), { seed: 1, gps: true });
  fs.mkdirSync(path.join(lib, "Door", "Merano"), { recursive: true });
  fs.copyFileSync(
    path.join(lib, "Door", "Bella", "25252.jpg"),
    path.join(lib, "Door", "Merano", "25252.jpg"),
  ); // exact duplicate
  await makeJpeg(path.join(lib, "Sofa", "Astana", "front.jpg"), { seed: 2, exif: true });
  await makeJpeg(path.join(lib, "Sofa", "Astana", "front-small.jpg"), {
    seed: 2,
    width: 320,
    height: 240,
    quality: 60,
  }); // near duplicate
  await makePng(path.join(lib, "Kitchen", "Adore", "front.jpg"), 3); // PNG with misleading .jpg name
  await makeJpeg(path.join(lib, "Kitchen", "Wallnut", "front.jpg"), { seed: 4 }); // same file name, different content
  fs.writeFileSync(path.join(lib, "Door", "notes.txt"), "not an image");
  fs.writeFileSync(
    path.join(lib, "Door", "broken.jpg"),
    Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02]),
  );
  fs.writeFileSync(path.join(lib, "Thumbs.db"), "system file");
});
afterEach(() => env.cleanup());

describe("image ingestion", () => {
  it("never modifies, moves or adds files in the source library (reference mode)", async () => {
    const before = snapshotTree(lib);
    const r = await ingestFolder(owner(), { rootPath: lib, mode: "reference" });
    expect(r.status).toBe("completed");
    expect(snapshotTree(lib)).toEqual(before);
    // All assets are referenced in place; no managed copies were created.
    expect(
      env.db
        .select()
        .from(mediaAssets)
        .all()
        .every((a) => a.storageMode === "referenced"),
    ).toBe(true);
    expect(fs.existsSync(path.join(env.dataDir, "media", "originals"))).toBe(false);
  });

  it("stores exact duplicates once and records every location; same file name ≠ same image", async () => {
    const r = await ingestFolder(owner(), { rootPath: lib });
    expect(r.assetsNew).toBe(5); // bella(=merano), astana front, astana small, adore png, wallnut
    expect(r.exactDuplicates).toBe(1);
    expect(r.sourcesNew).toBe(6);
    const bella = env.db
      .select()
      .from(mediaSources)
      .all()
      .filter((s) => s.fileName === "25252.jpg");
    expect(new Set(bella.map((s) => s.assetId)).size).toBe(1);
    expect(bella.map((s) => s.folderHint).sort()).toEqual(["Door/Bella", "Door/Merano"]);
    const fronts = env.db
      .select()
      .from(mediaSources)
      .all()
      .filter((s) => s.fileName === "front.jpg");
    expect(new Set(fronts.map((s) => s.assetId)).size).toBe(3);
  });

  it("finds a folder's photos also when the folder itself was the scan root", async () => {
    await ingestFolder(owner(), { rootPath: path.join(lib, "Sofa", "Astana") });
    expect(listFolderAssetIds(env.db, "Sofa/Astana", [])).toHaveLength(2);
    expect(listFolderAssetIds(env.db, "Astana", [])).toHaveLength(2);
    expect(listFolderAssetIds(env.db, "Sofa/Other", [])).toHaveLength(0);
  });

  it("flags near duplicates for human review without merging anything", async () => {
    const r = await ingestFolder(owner(), { rootPath: lib });
    expect(r.nearDuplicateCandidates).toBeGreaterThanOrEqual(1);
    const q = getReviewQueue(owner());
    expect(q.pendingDuplicates.length).toBeGreaterThanOrEqual(1);
    const pair = q.pendingDuplicates[0]!;
    const names = [pair.assetAId, pair.assetBId]
      .map((id) => getAssetDetail(owner(), id).fileName)
      .sort();
    expect(names).toEqual(["front-small.jpg", "front.jpg"]);
    // Both assets still exist and are untouched.
    expect(env.db.select().from(mediaAssets).all()).toHaveLength(5);
    decideDuplicate(owner(), { candidateId: pair.id, decision: "keep_both" });
    expect(getReviewQueue(owner()).pendingDuplicates.find((d) => d.id === pair.id)).toBeUndefined();
  });

  it("does not show near duplicates among 3D render layers (owner, 2026-11-17)", async () => {
    await makeJpeg(path.join(lib, "Dyer", "RIGA", "3D", "leaf_a.jpg"), { seed: 7 });
    await makeJpeg(path.join(lib, "Dyer", "RIGA", "3D", "leaf_b.jpg"), {
      seed: 7,
      width: 320,
      height: 240,
      quality: 60,
    });
    const r = await ingestFolder(owner(), { rootPath: lib });
    expect(r.nearDuplicateCandidates).toBeGreaterThanOrEqual(2); // still recorded, nothing decided
    const shown = getReviewQueue(owner()).pendingDuplicates.flatMap((d) => [
      getAssetDetail(owner(), d.assetAId).fileName,
      getAssetDetail(owner(), d.assetBId).fileName,
    ]);
    expect(shown.sort()).toEqual(["front-small.jpg", "front.jpg"]); // the ordinary pair only
  });

  it("extracts metadata, including location (owner-only), and detects format by content", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const assets = env.db.select().from(mediaAssets).all();
    const gps = assets.find((a) => a.hasLocation)!;
    expect(gps).toBeDefined();
    expect(gps.capturedAt).toBe("2024-05-06T07:08:09");
    const ownerView = getAssetDetail(owner(), gps.id);
    expect(ownerView.metadata).toMatchObject({ Make: "TestCam", latitude: expect.any(Number) });
    const salesView = getAssetDetail(sales(), gps.id);
    expect(salesView.hasLocation).toBeUndefined();
    expect(JSON.stringify(salesView.metadata)).not.toMatch(/latitude|longitude|GPS/i);
    expect(salesView.sources).toBeUndefined();
    const png = assets.find((a) => a.format === "png")!;
    expect(png.mime).toBe("image/png");
    expect(png.width).toBe(320);
  });

  it("generates renditions separately from originals, without metadata", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const gps = env.db
      .select()
      .from(mediaAssets)
      .all()
      .find((a) => a.hasLocation)!;
    for (const kind of ["thumb", "preview"]) {
      const f = getRenditionFile(owner(), gps.id, kind);
      expect(f.absPath.startsWith(path.join(env.dataDir, "media", "renditions"))).toBe(true);
      expect(f.absPath.startsWith(lib)).toBe(false);
      const buf = fs.readFileSync(f.absPath);
      expect(buf.subarray(8, 12).toString("ascii")).toBe("WEBP");
      const meta = await exifr.parse(buf, { gps: true }).catch(() => undefined);
      expect(meta?.latitude).toBeUndefined();
    }
  });

  it("records invalid files as rejections and leaves them untouched", async () => {
    const r = await ingestFolder(owner(), { rootPath: lib });
    expect(r.rejected).toBe(2); // notes.txt, broken.jpg (Thumbs.db is skipped silently)
    const reasons = getReviewQueue(owner())
      .rejections.map((x) => `${path.basename(x.path)}:${x.reason}`)
      .sort();
    expect(reasons).toEqual(["broken.jpg:decode_failed", "notes.txt:unsupported_format"]);
    expect(fs.readFileSync(path.join(lib, "Door", "notes.txt"), "utf8")).toBe("not an image");
  });

  it("re-running is idempotent and skips unchanged files without re-reading", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const second = await ingestFolder(owner(), { rootPath: lib });
    expect(second.assetsNew).toBe(0);
    expect(second.sourcesNew).toBe(0);
    expect(second.unchangedSkipped).toBe(6);
    expect(env.db.select().from(mediaAssets).all()).toHaveLength(5);
  });

  it("detects changed and missing source files on re-scan, keeping history", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const wallnut = path.join(lib, "Kitchen", "Wallnut", "front.jpg");
    await makeJpeg(wallnut, { seed: 99 }); // changed externally (by someone else, not BertoOS)
    fs.rmSync(path.join(lib, "Door", "Merano", "25252.jpg")); // removed externally
    const r = await ingestFolder(owner(), { rootPath: lib });
    expect(r.sourcesChanged).toBe(1);
    expect(r.sourcesMissing).toBe(1);
    expect(r.assetsNew).toBe(1);
    const statuses = env.db
      .select()
      .from(mediaSources)
      .all()
      .map((s) => s.status);
    expect(statuses.filter((s) => s === "changed")).toHaveLength(1);
    expect(statuses.filter((s) => s === "missing")).toHaveLength(1);
    expect(env.db.select().from(mediaAssets).all()).toHaveLength(6); // old asset record kept
  });

  it("copy mode stores write-once, read-only, hash-verified managed originals and still leaves the source untouched", async () => {
    const before = snapshotTree(lib);
    await ingestFolder(owner(), { rootPath: lib, mode: "copy" });
    expect(snapshotTree(lib)).toEqual(before);
    const assets = env.db.select().from(mediaAssets).all();
    expect(assets.every((a) => a.storageMode === "managed" && a.managedPath)).toBe(true);
    const managed = snapshotTree(path.join(env.dataDir, "media", "originals"));
    for (const a of assets) {
      const entry = managed[a.managedPath!];
      expect(entry?.sha256).toBe(a.sha256);
    }
    const one = path.join(env.dataDir, "media", "originals", assets[0]!.managedPath!);
    expect(() => fs.writeFileSync(one, "tamper")).toThrow();
  });

  it("promotes previously referenced assets when re-run in copy mode", async () => {
    await ingestFolder(owner(), { rootPath: lib, mode: "reference" });
    await ingestFolder(owner(), { rootPath: lib, mode: "copy" });
    expect(
      env.db
        .select()
        .from(mediaAssets)
        .all()
        .every((a) => a.storageMode === "managed"),
    ).toBe(true);
  });

  it("database rejects changes to content facts and deletion of assets", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    expect(() =>
      env.db
        .update(mediaAssets)
        .set({ sha256: "0".repeat(64) })
        .run(),
    ).toThrow(/immutable/);
    expect(() => env.db.delete(mediaAssets).run()).toThrow(/never deleted/);
    expect(() => env.db.delete(mediaSources).run()).toThrow(/never deleted/);
  });

  it("refuses to ingest BertoOS's own data directory or a missing folder", async () => {
    await expect(ingestFolder(owner(), { rootPath: env.dataDir })).rejects.toMatchObject({
      code: "validation",
    });
    await expect(
      ingestFolder(owner(), { rootPath: path.join(env.dir, "nope") }),
    ).rejects.toMatchObject({ code: "validation" });
  });
});

describe("image library authorization and review", () => {
  it("only owners may ingest or review; unauthenticated access is rejected everywhere", async () => {
    await expect(ingestFolder(sales(), { rootPath: lib })).rejects.toMatchObject({
      code: "forbidden",
    });
    const anon = ctxFor(env.db, config, null);
    await expect(ingestFolder(anon, { rootPath: lib })).rejects.toMatchObject({
      code: "unauthenticated",
    });
    expect(() => listLibrary(anon)).toThrow(expect.objectContaining({ code: "unauthenticated" }));
    expect(() => getRenditionFile(anon, 1, "thumb")).toThrow(
      expect.objectContaining({ code: "unauthenticated" }),
    );
    await ingestFolder(owner(), { rootPath: lib });
    const a = env.db.select().from(mediaAssets).all()[0]!;
    expect(() =>
      setUsageStatus(sales(), { assetId: a.id, version: a.version, usageStatus: "post_ready" }),
    ).toThrow(expect.objectContaining({ code: "forbidden" }));
    expect(() => getReviewQueue(sales())).toThrow(expect.objectContaining({ code: "forbidden" }));
  });

  it("review decisions are explicit, versioned, and hide do_not_use assets from sales", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const a = env.db.select().from(mediaAssets).all()[0]!;
    expect(a.usageStatus).toBe("unknown"); // never auto-marked post-ready
    const r1 = setUsageStatus(owner(), {
      assetId: a.id,
      version: a.version,
      usageStatus: "do_not_use",
    });
    expect(() => markReviewed(owner(), { assetId: a.id, version: a.version })).toThrow(
      /Changed by someone else/,
    );
    markReviewed(owner(), { assetId: a.id, version: r1.version });
    expect(listLibrary(sales()).items.map((i) => i.id)).not.toContain(a.id);
    expect(() => getAssetDetail(sales(), a.id)).toThrow(
      expect.objectContaining({ code: "not_found" }),
    );
    expect(() => getRenditionFile(sales(), a.id, "thumb")).toThrow(
      expect.objectContaining({ code: "not_found" }),
    );
    expect(getAssetDetail(owner(), a.id).events?.map((e) => e.event)).toEqual([
      "marked_reviewed",
      "usage_status_set",
    ]);
  });

  it("archiving hides without deleting anything", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const a = env.db.select().from(mediaAssets).all()[0]!;
    archiveAsset(owner(), { assetId: a.id, version: a.version });
    expect(listLibrary(owner()).items.map((i) => i.id)).not.toContain(a.id);
    expect(env.db.select().from(mediaAssets).all()).toHaveLength(5);
  });

  it("product linking is architected but no target types exist until Phase 2 (A1 open)", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const a = env.db.select().from(mediaAssets).all()[0]!;
    expect(registeredLinkTargets()).toEqual([]);
    expect(() =>
      linkAsset(owner(), { assetId: a.id, targetType: "product", targetId: 1, role: "primary" }),
    ).toThrow(/Phase 2/);
    expect(() =>
      linkAsset(sales(), { assetId: a.id, targetType: "product", targetId: 1, role: "primary" }),
    ).toThrow(expect.objectContaining({ code: "forbidden" }));
    // Images are valid without any product link.
    expect(getAssetDetail(owner(), a.id).links).toEqual([]);
  });
});
