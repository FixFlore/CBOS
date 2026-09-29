import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mediaAssets, mediaIngestBatches, mediaIngestRejections } from "@/server/db/schema";
import {
  ingestFolder,
  isImportRunning,
  startImportInBackground,
} from "@/server/usecases/media/ingest";
import {
  getAssetDetail,
  getOriginalFile,
  listLibrary,
  listTags,
} from "@/server/usecases/media/library";
import { setTags, setUsageStatus } from "@/server/usecases/media/review";
import { listAudit } from "@/server/usecases/audit";
import { createTestDb, type TestEnv } from "../helpers/db";
import { ctxFor, seedUsers, testConfig } from "../helpers/context";
import { makeJpeg } from "../helpers/images";

let env: TestEnv;
let config: ReturnType<typeof testConfig>;
let lib: string;
let users: Awaited<ReturnType<typeof seedUsers>>;
const owner = () => ctxFor(env.db, config, users.ownerP);
const sales = () => ctxFor(env.db, config, users.salesP);
const assetByName = (name: string) =>
  env.db
    .select()
    .from(mediaAssets)
    .all()
    .find((a) => getAssetDetail(owner(), a.id).fileName === name)!;

beforeEach(async () => {
  env = await createTestDb();
  config = testConfig(env.dataDir);
  users = await seedUsers(env.db, config);
  lib = path.join(env.dir, "library");
  await makeJpeg(path.join(lib, "Sofa", "Astana", "astana.jpg"), { seed: 11 });
  await makeJpeg(path.join(lib, "Door", "Aspen", "aspen.jpg"), { seed: 12 });
  fs.writeFileSync(path.join(lib, "Door", "price-list.pdf"), "%PDF-1.4 not an image");
});
afterEach(() => env.cleanup());

describe("rejections are reported once", () => {
  it("a re-scan does not list the same rejected file again", async () => {
    const first = await ingestFolder(owner(), { rootPath: lib });
    const second = await ingestFolder(owner(), { rootPath: lib });
    expect(first.rejected).toBe(1);
    expect(second.rejected).toBe(1); // still counted per scan…
    expect(env.db.select().from(mediaIngestRejections).all()).toHaveLength(1); // …but listed once
  });
});

describe("imports from the UI (background)", () => {
  it("allows only one import at a time", async () => {
    const running = ingestFolder(owner(), { rootPath: lib });
    await expect(ingestFolder(owner(), { rootPath: lib })).rejects.toMatchObject({
      code: "conflict",
    });
    await running;
    expect(isImportRunning()).toBe(false);
  });

  it("validates before starting, then runs to completion in the background", async () => {
    await expect(
      startImportInBackground(owner(), { rootPath: path.join(env.dir, "missing") }),
    ).rejects.toMatchObject({ code: "validation" });
    expect(isImportRunning()).toBe(false);
    await expect(startImportInBackground(sales(), { rootPath: lib })).rejects.toMatchObject({
      code: "forbidden",
    });

    await startImportInBackground(owner(), { rootPath: lib });
    for (let i = 0; i < 200 && isImportRunning(); i++) await new Promise((r) => setTimeout(r, 25));
    const batch = env.db.select().from(mediaIngestBatches).all().at(-1)!;
    expect(batch).toMatchObject({ status: "completed", assetsNew: 2 });
  });
});

describe("tags and search", () => {
  it("normalizes tags, makes them searchable and filterable, and audits changes", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const astana = assetByName("astana.jpg");
    const r = setTags(owner(), {
      assetId: astana.id,
      tags: [" Sofa ", "SOFA", "living   room", ""],
    });
    expect(r.tags).toEqual(["living room", "sofa"]);
    expect(getAssetDetail(owner(), astana.id).tags).toEqual(["living room", "sofa"]);

    expect(listLibrary(owner(), { q: "LIVING" }).items.map((i) => i.id)).toEqual([astana.id]);
    expect(listLibrary(owner(), { tag: "Sofa" }).items.map((i) => i.id)).toEqual([astana.id]);
    expect(listLibrary(owner(), { q: "aspen" }).items).toHaveLength(1); // folder name still works
    expect(listTags(owner())).toEqual([
      { tag: "living room", n: 1 },
      { tag: "sofa", n: 1 },
    ]);
    expect(listAudit(owner()).some((e) => e.action === "media.tags_set")).toBe(true);

    setTags(owner(), { assetId: astana.id, tags: ["sofa"] });
    expect(getAssetDetail(owner(), astana.id).tags).toEqual(["sofa"]);
  });

  it("only reviewers may tag; sales do not see tags of hidden images", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const aspen = assetByName("aspen.jpg");
    expect(() => setTags(sales(), { assetId: aspen.id, tags: ["door"] })).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    setTags(owner(), { assetId: aspen.id, tags: ["door"] });
    setUsageStatus(owner(), {
      assetId: aspen.id,
      version: aspen.version,
      usageStatus: "do_not_use",
    });
    expect(listTags(sales())).toEqual([]);
    expect(listTags(owner())).toEqual([{ tag: "door", n: 1 }]);
  });

  it("rejects over-long tags", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const aspen = assetByName("aspen.jpg");
    expect(() => setTags(owner(), { assetId: aspen.id, tags: ["x".repeat(41)] })).toThrow(
      expect.objectContaining({ code: "validation" }),
    );
  });
});

describe("original download (owner only)", () => {
  it("serves the untouched original of a referenced image", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const aspen = assetByName("aspen.jpg");
    const f = getOriginalFile(owner(), aspen.id);
    expect(f.absPath).toBe(path.join(lib, "Door", "Aspen", "aspen.jpg"));
    expect(f.fileName).toBe("aspen.jpg");
    expect(fs.statSync(f.absPath).size).toBe(aspen.byteSize);
  });

  it("is forbidden for sales and anonymous users", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const aspen = assetByName("aspen.jpg");
    expect(() => getOriginalFile(sales(), aspen.id)).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
    expect(() => getOriginalFile(ctxFor(env.db, config, null), aspen.id)).toThrow(
      expect.objectContaining({ code: "unauthenticated" }),
    );
  });

  it("refuses when the file on disk changed since indexing", async () => {
    await ingestFolder(owner(), { rootPath: lib });
    const aspen = assetByName("aspen.jpg");
    await makeJpeg(path.join(lib, "Door", "Aspen", "aspen.jpg"), { seed: 99 });
    expect(() => getOriginalFile(owner(), aspen.id)).toThrow(
      expect.objectContaining({ code: "conflict" }),
    );
  });

  it("serves managed originals from the write-once store", async () => {
    await ingestFolder(owner(), { rootPath: lib, mode: "copy" });
    const aspen = assetByName("aspen.jpg");
    const f = getOriginalFile(owner(), aspen.id);
    expect(f.absPath.startsWith(path.join(env.dataDir, "media", "originals"))).toBe(true);
    expect(f.fileName).toBe("aspen.jpg");
  });
});
