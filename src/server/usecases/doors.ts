import { z } from "zod";
import { authorize } from "../auth/permissions";
import type { Context } from "../context";
import { nowIso } from "../db/client";
import {
  COLORS,
  DEFAULT_SPEC,
  FRAME_STD_CM,
  MOTIFS,
  colorBlock,
  configProblem,
  normalize,
  priceDoor,
  standardConfig,
  type DoorConfig,
  type DoorSpec,
} from "@/lib/shared/door-pricing";
import { getDictionary, t, type MessageKey } from "@/lib/shared/i18n";
import { NotFoundError, ValidationError } from "../errors";
import {
  currentPrices,
  findPriceList,
  findProduct,
  findProductByName,
  insertOptionPrice,
  insertOptionValue,
  insertPrice,
  insertProduct,
  insertSellable,
  listActiveProducts,
  listOptionValues,
  listSellables,
  setProductDefault,
  updateProduct,
} from "../repositories/catalog";
import {
  findAssetById,
  folderAssetsByFileName,
  listFolderAssetIds,
  listFolderGroups,
} from "../repositories/media";
import { recordAudit } from "./audit";
import { coverOf, productPhotoIds, productSlug } from "./catalog";
import { hiddenFor } from "./prototype-catalog";

// Doors (ADR-030): one product + one variant (standard size, list price) per door, with its kind
// (door_spec_json). The configurator (amended 2026-10-07) prices size, core, hinges and fanlight
// by the shared rules in lib/shared/door-pricing.ts; handles are option values with their own
// dated prices and a standard per door.

const LIST = "retail_local";
type Tx = Parameters<Parameters<Context["db"]["transaction"]>[0]>[0];
type Db = Context["db"] | Tx;
type Bilingual = { sq: string; en: string };
const bilingual = z.object({ sq: z.string(), en: z.string() });

function priceList(db: Db) {
  const list = findPriceList(db, LIST);
  if (!list) throw new NotFoundError("price list missing");
  return list;
}

// ---- import of the owner's door sheet (scripts/import-doors.ts) ------------------------------

const optionSeed = z.object({
  group: z.enum(["handle", "hinge"]),
  code: z.string().min(1),
  labelSq: z.string().min(1),
  labelEn: z.string().min(1),
  photoFolder: z.string().nullable(),
  priceEur: z.number().nonnegative().nullable(),
});
const doorSeed = z.object({
  name: z.string().min(1),
  code: z.string().nullable(),
  priceEur: z.number().positive().nullable(),
  widthCm: z.number().positive(),
  heightCm: z.number().positive(),
  photoFolder: z.string().nullable(),
  details: z.array(bilingual),
  standardHandle: z.string().nullable(), // option code
  standardHinge: z.string().nullable(),
});
const doorsSeed = z.object({
  sourceRef: z.string().min(1),
  options: z.array(optionSeed),
  doors: z.array(doorSeed),
});
export type DoorsSeed = z.input<typeof doorsSeed>;

/** Owner: creates missing option values and doors (same name = skipped, never overwritten). */
export function importDoors(ctx: Context, raw: DoorsSeed) {
  const p = authorize(ctx, "products.edit");
  const seed = doorsSeed.safeParse(raw);
  if (!seed.success) throw new ValidationError("invalid door sheet", seed.error.issues);
  const { sourceRef, options, doors } = seed.data;
  return ctx.db.transaction((tx) => {
    const list = priceList(tx);
    const now = nowIso();
    const existing = listOptionValues(tx, "door");
    const byCode = new Map(existing.map((o) => [`${o.group}:${o.code}`, o.id]));
    const report = { created: [] as string[], skipped: [] as string[], options: 0, prices: 0 };
    options.forEach((o, i) => {
      if (byCode.has(`${o.group}:${o.code}`)) return;
      const v = insertOptionValue(tx, {
        category: "door",
        group: o.group,
        code: o.code,
        labelSq: o.labelSq,
        labelEn: o.labelEn,
        photoFolder: o.photoFolder,
        position: i + 1,
        sourceRef,
        createdAt: now,
      });
      byCode.set(`${o.group}:${o.code}`, v.id);
      report.options++;
      if (o.priceEur !== null) {
        insertOptionPrice(tx, {
          priceListId: list.id,
          optionValueId: v.id,
          amountMinor: Math.round(o.priceEur * 100),
          validFrom: now,
          sourceRef,
          createdBy: p.userId,
          createdAt: now,
        });
        report.prices++;
      }
    });
    for (const d of doors) {
      if (findProductByName(tx, d.name, "door")) {
        report.skipped.push(d.name);
        continue;
      }
      const product = insertProduct(tx, {
        category: "door",
        kind: "door",
        name: d.name,
        photoFolder: d.photoFolder,
        detailsJson: JSON.stringify(d.details),
        sourceRef,
        createdAt: now,
        updatedAt: now,
      });
      const s = insertSellable(tx, {
        productId: product.id,
        kind: "variant",
        labelSq: "Derë",
        labelEn: "Door",
        sourceCode: d.code,
        sourceCodeSearch: d.code?.toLowerCase().replace(/\s+/g, "") ?? null,
        unitCode: "piece",
        position: 1,
        widthMm: Math.round(d.widthCm * 10),
        heightMm: Math.round(d.heightCm * 10),
        sourceRef,
        createdAt: now,
        updatedAt: now,
      });
      if (d.priceEur !== null) {
        insertPrice(tx, {
          priceListId: list.id,
          sellableId: s.id,
          amountMinor: Math.round(d.priceEur * 100),
          validFrom: now,
          sourceRef,
          createdBy: p.userId,
          createdAt: now,
        });
        report.prices++;
      }
      for (const [group, code] of [
        ["handle", d.standardHandle],
        ["hinge", d.standardHinge],
      ] as const) {
        const id = code ? byCode.get(`${group}:${code}`) : undefined;
        if (code && !id) throw new ValidationError(`unknown ${group} ${code} for ${d.name}`);
        if (id) setProductDefault(tx, { productId: product.id, group, optionValueId: id });
      }
      report.created.push(d.name);
    }
    recordAudit(tx, {
      userId: p.userId,
      action: "catalog.import_doors",
      entity: "catalog",
      changes: { sourceRef, created: report.created.length, options: report.options },
    });
    return report;
  });
}

// ---- reading --------------------------------------------------------------------------------

const specSchema = z.object({
  leaf: z.union([z.literal(1), z.literal(1.5), z.literal(2), z.literal("s")]),
  glass: z.union([z.literal(0), z.literal("i"), z.literal("f")]),
  veneer: z.boolean().optional(),
  entry: z.boolean().optional(),
  flush: z.boolean().optional(),
  top: z.boolean().optional(),
  origOnly: z.boolean().optional(),
  nat: z.literal("right").optional(),
});
const specOf = (p: { doorSpecJson: string | null }): DoorSpec =>
  p.doorSpecJson ? specSchema.parse(JSON.parse(p.doorSpecJson)) : DEFAULT_SPEC;

export type DoorCard = {
  id: number;
  slug: string;
  name: string;
  code: string | null;
  priceMinor: number | null;
  widthCm: number | null;
  heightCm: number | null;
  coverAssetId: number | null;
  coverTall: boolean; // door-only photo (taller than 8:5): shown whole, not cropped
  photos: number;
  currency: string;
  spec: DoorSpec;
};

function doorCards(ctx: Context, products: ReturnType<typeof listActiveProducts>): DoorCard[] {
  const list = priceList(ctx.db);
  const covers = new Map(
    listFolderGroups(ctx.db, "Dyer", hiddenFor(ctx)).map((g) => [g.folder, g]),
  );
  const sells = listSellables(
    ctx.db,
    products.map((p) => p.id),
  );
  const prices = currentPrices(
    ctx.db,
    list.id,
    sells.map((s) => s.id),
    nowIso(),
  );
  return products.map((p) => {
    const s = sells.find((x) => x.productId === p.id);
    const cover = p.photoFolder ? covers.get(p.photoFolder) : undefined;
    return {
      id: p.id,
      slug: productSlug(p),
      name: p.name,
      code: s?.sourceCode ?? null,
      priceMinor: (s && prices.get(s.id)?.amountMinor) ?? null,
      widthCm: s?.widthMm ? s.widthMm / 10 : null,
      heightCm: s?.heightMm ? s.heightMm / 10 : null,
      ...coverInfo(ctx, coverOf(ctx, p, cover?.coverId ?? null)),
      photos: cover?.photos ?? 0,
      currency: list.currency,
      spec: specOf(p),
    };
  });
}

/** Cover id + whether it is a tall door-only photo (height > 1.6 × width). */
function coverInfo(ctx: Context, id: number | null) {
  const a = id === null ? undefined : findAssetById(ctx.db, id);
  return { coverAssetId: id, coverTall: !!a && a.height > a.width * 1.6 };
}

export function listDoorCatalog(ctx: Context): DoorCard[] {
  authorize(ctx, "products.view");
  authorize(ctx, "products.prices.view");
  return doorCards(
    ctx,
    listActiveProducts(ctx.db, "door").filter((p) => p.kind === "door"),
  );
}

export type DoorOption = {
  id: number;
  code: string | null;
  label: Bilingual;
  priceMinor: number | null; // full price; null = awaiting
  photoAssetId: number | null;
  standard: boolean;
};

const firstPhoto = (ctx: Context, folder: string | null) =>
  folder ? (listFolderAssetIds(ctx.db, folder, hiddenFor(ctx))[0] ?? null) : null;

/** A handle's tile: its cut-out product shot (transparent image) when it has one, else the first photo. */
function handlePhoto(ctx: Context, folder: string | null) {
  if (!folder) return null;
  const ids = listFolderAssetIds(ctx.db, folder, hiddenFor(ctx));
  return ids.find((id) => findAssetById(ctx.db, id)?.hasAlpha) ?? ids[0] ?? null;
}

/**
 * The handles: products of kind "handle", sold as their own offer line (owner, 2026-10-30) — the
 * door's price does not include one. `id` is the handle's sellable.
 */
function doorHandles(ctx: Context): DoorOption[] {
  const handles = listActiveProducts(ctx.db, "door").filter((p) => p.kind === "handle");
  const sells = listSellables(
    ctx.db,
    handles.map((h) => h.id),
  );
  const prices = currentPrices(
    ctx.db,
    priceList(ctx.db).id,
    sells.map((s) => s.id),
    nowIso(),
  );
  return handles
    .map((h) => ({ h, s: sells.find((s) => s.productId === h.id) }))
    .filter((x): x is { h: (typeof handles)[number]; s: (typeof sells)[number] } => !!x.s)
    .sort((a, b) => a.s.position - b.s.position || a.h.id - b.h.id)
    .map(({ h, s }) => ({
      id: s.id,
      code: s.sourceCode,
      label: { sq: s.labelSq, en: s.labelEn },
      priceMinor: prices.get(s.id)?.amountMinor ?? null,
      photoAssetId: handlePhoto(ctx, h.photoFolder),
      standard: false,
    }));
}

// ---- door handles (sold separately; owner's list "Dorezat e Dyerve", 2026-10-30) -------------

const handleSeed = z.object({
  code: z.string().min(1), // as numbered in the owner's list
  labelSq: z.string().min(1),
  labelEn: z.string().min(1),
  priceEur: z.number().nonnegative(),
  photoFolder: z.string().nullable(),
});
const handlesSync = z.object({ sourceRef: z.string().min(1), handles: z.array(handleSeed) });
export type HandlesSync = z.input<typeof handlesSync>;

/**
 * Owner: applies the handle list. New handles become products (kind "handle") with one sellable;
 * changed prices are new dated rows (history kept); handles not in the list are archived.
 */
export function syncDoorHandles(ctx: Context, raw: HandlesSync) {
  const p = authorize(ctx, "products.edit");
  authorize(ctx, "products.prices.edit");
  const parsed = handlesSync.safeParse(raw);
  if (!parsed.success) throw new ValidationError("invalid handle list", parsed.error.issues);
  const { sourceRef, handles } = parsed.data;
  return ctx.db.transaction((tx) => {
    const list = priceList(tx);
    const now = nowIso();
    const report = { created: [] as string[], prices: 0, archived: [] as string[] };
    const keep = new Set<number>();
    handles.forEach((h, i) => {
      const name = `Doreza ${h.code}`;
      let product = findProductByName(tx, name, "handle");
      if (!product) {
        const created = insertProduct(tx, {
          category: "door",
          kind: "handle",
          name,
          photoFolder: h.photoFolder,
          sourceRef,
          createdAt: now,
          updatedAt: now,
        });
        product = findProduct(tx, created.id)!;
        insertSellable(tx, {
          productId: product.id,
          kind: "variant",
          labelSq: h.labelSq,
          labelEn: h.labelEn,
          sourceCode: h.code,
          sourceCodeSearch: h.code.toLowerCase(),
          unitCode: "piece",
          position: i + 1,
          sourceRef,
          createdAt: now,
          updatedAt: now,
        });
        report.created.push(name);
      } else if (product.status !== "active" || product.photoFolder !== h.photoFolder) {
        updateProduct(tx, product.id, product.version, {
          status: "active",
          photoFolder: h.photoFolder,
          updatedAt: now,
        });
      }
      keep.add(product.id);
      const s = listSellables(tx, [product.id])[0]!;
      const amount = Math.round(h.priceEur * 100);
      if (currentPrices(tx, list.id, [s.id], now).get(s.id)?.amountMinor !== amount) {
        insertPrice(tx, {
          priceListId: list.id,
          sellableId: s.id,
          amountMinor: amount,
          validFrom: now,
          sourceRef,
          createdBy: p.userId,
          createdAt: now,
        });
        report.prices++;
      }
    });
    for (const old of listActiveProducts(tx, "door")) {
      if (old.kind !== "handle" || keep.has(old.id)) continue;
      updateProduct(tx, old.id, old.version, { status: "archived", updatedAt: now });
      report.archived.push(old.name);
    }
    recordAudit(tx, {
      userId: p.userId,
      action: "catalog.sync_handles",
      entity: "catalog",
      changes: { sourceRef, ...report },
    });
    return report;
  });
}

/** The door's catalogue photo: its most upright photo (the door alone), else its cover. */
function catalogPhoto(ctx: Context, folder: string | null, cover: number | null) {
  const ids = folder ? listFolderAssetIds(ctx.db, folder, hiddenFor(ctx)) : [];
  let best: { id: number; ratio: number } | null = null;
  for (const id of ids) {
    const a = findAssetById(ctx.db, id);
    if (a && (!best || a.height / a.width > best.ratio)) best = { id, ratio: a.height / a.width };
  }
  return best ? { id: best.id, doorOnly: best.ratio > 1.6 } : { id: cover, doorOnly: false };
}

/**
 * 3D renders of a door as layers (owner pilot, 2026-10-28): "<photo folder>/3D" holds transparent
 * PNGs of one size — leaf_<colour>.png, frame_<colour>.png, handle.png, hinges_visible.png,
 * frame_shadow.png, handle_<handle code>.png (a catalogue handle on this door) — rendered with
 * the hinges on the right. Null when the door has none.
 */
function doorLayers(ctx: Context, folder: string | null) {
  if (!folder) return null;
  const files = folderAssetsByFileName(ctx.db, `${folder}/3D`, hiddenFor(ctx));
  const pick = (prefix: string) =>
    Object.fromEntries(
      [...files]
        .filter(([f]) => f.startsWith(prefix) && f.endsWith(".png") && f !== "frame_shadow.png")
        .map(([f, id]) => [f.slice(prefix.length, -4), id]),
    ) as Record<string, number>;
  const leaf = pick("leaf_");
  if (!Object.keys(leaf).length) return null;
  return {
    leaf,
    frame: pick("frame_"),
    handle: files.get("handle.png") ?? null,
    handles: pick("handle_"), // handle code → asset
    hinges: files.get("hinges_visible.png") ?? null,
    shadow: files.get("frame_shadow.png") ?? null,
    // The opening film as frames (3D/open/open_000.jpg …), in order.
    opening: [...folderAssetsByFileName(ctx.db, `${folder}/3D/open`, hiddenFor(ctx))]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, id]) => id),
    hingeSide: "right" as const,
    // The ambient room drawn behind the layers ("Ambient/room-plate.jpg", geometry in ROOM_PLATE).
    room: folderAssetsByFileName(ctx.db, "Ambient", hiddenFor(ctx)).get("room-plate.jpg") ?? null,
  };
}

export function getDoorProduct(ctx: Context, slug: string) {
  authorize(ctx, "products.view");
  authorize(ctx, "products.prices.view");
  const id = Number(/-(\d+)$/.exec(slug)?.[1]);
  const product = id ? findProduct(ctx.db, id) : undefined;
  if (
    !product ||
    product.category !== "door" ||
    product.kind !== "door" ||
    product.status !== "active" ||
    productSlug(product) !== slug
  )
    throw new NotFoundError();
  const card = doorCards(ctx, [product])[0]!;
  const sellable = listSellables(ctx.db, [product.id])[0];
  if (!sellable) throw new NotFoundError();
  const hinges = listOptionValues(ctx.db, "door").filter((v) => v.group === "hinge");
  return {
    ...card,
    sellableId: sellable.id,
    details: z.array(bilingual).parse(JSON.parse(product.detailsJson)),
    photoIds: productPhotoIds(ctx, product),
    chosenCoverId: product.coverAssetId,
    catalogPhoto: catalogPhoto(ctx, product.photoFolder, card.coverAssetId),
    handles: doorHandles(ctx),
    layers: doorLayers(ctx, product.photoFolder),
    // Photos for the two hinge choices (H12 3D = concealed, H11 = visible).
    hingePhotos: {
      hidden: firstPhoto(ctx, hinges.find((h) => h.code === "H12")?.photoFolder ?? null),
      visible: firstPhoto(ctx, hinges.find((h) => h.code === "H11")?.photoFolder ?? null),
    },
  };
}

// ---- offer line pricing ---------------------------------------------------------------------

const cm = (min: number, max: number) => z.number().int().min(min).max(max);
const colorId = (none: string) =>
  z.string().refine((c) => c === none || /^ral:\d{4}$/.test(c) || COLORS.some((x) => x.id === c));

/** The configurator's choices; anything left out = the door's standard. */
export const doorChoice = z.object({
  widthCm: cm(40, 400).nullable().default(null),
  heightCm: cm(100, 400).nullable().default(null),
  handleId: z.number().int().positive().nullable().default(null),
  side: z.enum(["left", "right"]).optional(),
  color: colorId("orig").optional(),
  frame: colorId("same").optional(),
  wallCm: cm(1, 100).optional(),
  frameTopCm: cm(1, 100).optional(),
  frameSideCm: cm(1, 100).optional(),
  motif: z.enum(MOTIFS).optional(),
  transom: z.boolean().optional(),
  transomCm: cm(1, 200).optional(),
  core: z.enum(["honeycomb", "tubular"]).optional(),
  hinge: z.enum(["hidden", "visible"]).optional(),
  lock: z.enum(["key", "none", "wc"]).optional(),
});
export type DoorChoice = z.output<typeof doorChoice>;

export type LineOption = {
  group: string; // size, color, frame, side, wall, frame_ext, transom, core, hinge, handle, lock
  code: string | null;
  label: string;
  priceMinor: number;
  standard: boolean;
};

type Dict = ReturnType<typeof getDictionary>;

/** "Blu Notte (≈ RAL 5026)", "RAL 7039 (sipas kërkesës)" or the original finish. */
function colorText(d: Dict, c: string) {
  if (c === "orig" || c === "same") return t(d, "doors.c_orig");
  if (c.startsWith("ral:")) return t(d, "doors.c_ral", { code: c.slice(4) });
  const p = COLORS.find((x) => x.id === c)!;
  return `${t(d, `doors.c_${p.id}` as MessageKey)} (≈ RAL ${p.ral})`;
}

/**
 * Local unit price (VAT incl.) of a configured door, plus the snapshot of every choice (in
 * Albanian, the document language). Choices the door does not allow fall back to its default,
 * exactly as on the configurator; sizes outside production are refused.
 */
export function priceDoorLine(
  db: Db,
  product: { id: number; doorSpecJson: string | null },
  sellable: { id: number; widthMm: number | null; heightMm: number | null },
  basePriceMinor: number,
  choice: DoorChoice,
) {
  if (sellable.widthMm === null || sellable.heightMm === null)
    throw new ValidationError("door without standard size", { reason: "no_price" });
  const spec = specOf(product);
  const std = { widthCm: sellable.widthMm / 10, heightCm: sellable.heightMm / 10 };
  // handleId: older carts may still send one; the handle is its own line now.
  const { handleId: _handle, widthCm, heightCm, ...rest } = choice;
  void _handle;
  const chosen = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
  const cfg: DoorConfig = normalize(spec, {
    ...standardConfig(spec, std),
    ...chosen,
    widthCm: widthCm ?? std.widthCm,
    heightCm: heightCm ?? std.heightCm,
  });
  if (configProblem(spec, std, cfg))
    throw new ValidationError("door size out of range", { reason: "door_size" });
  const { lines } = priceDoor(spec, std, basePriceMinor, cfg);
  const minor = (...keys: string[]) =>
    lines.filter((l) => keys.includes(l.key)).reduce((s, l) => s + l.minor, 0);
  const d = getDictionary("sq");
  const opt = (group: string, label: string, priceMinor = 0, standard = priceMinor === 0) => ({
    group,
    code: null,
    label,
    priceMinor,
    standard,
  });
  const sizeText = `${cfg.widthCm} × ${cfg.heightCm} cm`;
  const options: LineOption[] = [opt("size", sizeText, minor("wide", "tall"))];
  if (!colorBlock(spec))
    options.push(opt("color", colorText(d, cfg.color), 0, cfg.color === "orig"));
  if (cfg.frame !== "same") options.push(opt("frame", colorText(d, cfg.frame), 0, false));
  if (spec.leaf !== "s") options.push(opt("side", t(d, `doors.side_${cfg.side}`)));
  if (cfg.wallCm !== 12) options.push(opt("wall", `${cfg.wallCm} cm`, 0, false));
  if (cfg.frameTopCm !== FRAME_STD_CM || cfg.frameSideCm !== FRAME_STD_CM)
    options.push(
      opt(
        "frame_ext",
        `${t(d, "doors.ext_value", { a: cfg.frameTopCm, b: cfg.frameSideCm })}, ${t(d, `doors.m_${cfg.motif}`)}`,
        0,
        false,
      ),
    );
  if (cfg.transom) options.push(opt("transom", `${cfg.transomCm} cm`, minor("transom"), false));
  if (cfg.core === "tubular")
    options.push(opt("core", t(d, "doors.core_tubular"), minor("tubular"), false));
  if (spec.leaf !== "s")
    options.push(
      opt(
        "hinge",
        t(d, `doors.hinge_${cfg.hinge}`),
        minor("hinge_visible"),
        cfg.hinge === "hidden",
      ),
    );

  // The handle is not part of the door: it is sold as its own offer line (2026-10-30).
  options.push(opt("lock", t(d, `doors.lock_${cfg.lock}`)));
  return {
    unitPriceMinor: lines.reduce((s, l) => s + l.minor, 0),
    dimensionsText: sizeText,
    options,
  };
}
