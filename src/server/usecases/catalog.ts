import { z } from "zod";
import { money } from "@/lib/shared/money";
import { authorize } from "../auth/permissions";
import type { Context } from "../context";
import { nowIso } from "../db/client";
import { leatherPrice } from "../domain/catalog/pricing";
import { COMPANY } from "../domain/offers/company";
import { ConflictError, NotFoundError, ValidationError } from "../errors";
import {
  CATEGORIES,
  FOLDER_ALIASES,
  SOFA_PRESENTATION,
  slugOf,
  type Bilingual,
} from "../prototype/catalog-data";
import {
  currentPrices,
  findPriceList,
  findProduct,
  findProductByName,
  findSellable,
  insertBundleComponent,
  insertPrice,
  insertProduct,
  insertSellable,
  listActiveProducts,
  listBundleComponents,
  listSellables,
  priceHistory,
  setCover,
  updateProduct,
  updateSellable,
} from "../repositories/catalog";
import {
  findAssetById,
  folderAssetsByFileName,
  listFolderAssetIds,
  listFolderGroups,
} from "../repositories/media";
import { recordAudit } from "./audit";
import { listDoorCatalog } from "./doors";
import {
  hiddenFor,
  listCatalogCategories,
  resolveSpins,
  resolveUpholstery,
} from "./prototype-catalog";

// Real sofa catalog (ADR-028): products, pieces and sets from the database; prices from the
// `retail_local` list (EUR, VAT-inclusive). Leather prices are derived: 2 × fabric.

const LIST = "retail_local";
const bilingualList = z.array(z.object({ sq: z.string(), en: z.string() }));

function priceList(ctx: Context) {
  const list = findPriceList(ctx.db, LIST);
  if (!list) throw new NotFoundError("price list missing");
  return list;
}

/** URL slug: name (+ "kend" for corners) + internal id, because names are not unique (ADR-021). */
export function productSlug(p: { id: number; name: string; kind: string }) {
  return `${slugOf(p.name)}${p.kind === "corner" ? "-kend" : ""}-${p.id}`;
}

function idFromSlug(slug: string) {
  const m = /-(\d+)$/.exec(slug);
  if (!m) throw new NotFoundError();
  return Number(m[1]);
}

/** Fabric + leather price from the stored list price. Leather-only models: the stored price IS leather. */
const withLeather = (minor: number | undefined, currency: string, leatherOnly = false) =>
  minor === undefined
    ? { priceMinor: null, leatherMinor: null }
    : leatherOnly
      ? { priceMinor: null, leatherMinor: minor }
      : { priceMinor: minor, leatherMinor: leatherPrice(money(minor, currency)).amountMinor };

export type SofaCard = {
  id: number;
  slug: string;
  name: string;
  kind: "sofa" | "corner" | "door";
  coverAssetId: number | null;
  photos: number;
  pieces: number;
  code: string | null; // when the model is a single piece
  setLabel: Bilingual | null;
  setPriceMinor: number | null;
  priceFromMinor: number | null; // cheapest single piece
  currency: string;
  leatherOnly: boolean; // prices shown are leather prices
};

/**
 * Photo folders of a model: the owner's showroom folder "Sofa/<model name>" ("<name> Corner" for
 * corners) first, then the older library folder. Alias folders (FOLDER_ALIASES) hold 360° frames
 * only and are never a gallery.
 */
function photoFolders(p: { name: string; kind: string; photoFolder: string | null }): string[] {
  const showroom = `Sofa/${p.name}${p.kind === "corner" ? " Corner" : ""}`;
  return [...new Set([FOLDER_ALIASES[showroom] ? null : showroom, p.photoFolder])].filter(
    (f): f is string => f !== null,
  );
}

type ProductRow = NonNullable<ReturnType<typeof findProduct>>;

/**
 * Special files in a sofa's folders, by name: dimension sketches ("3 seater sketch for
 * dimensiones.png", by seats; armchair = 1) and the colour-preview cut-out (a PNG named "…cut out…" /
 * "…-Photoroom.png", transparent background). They are not gallery photos.
 */
function sofaSpecialFiles(ctx: Context, p: ProductRow) {
  const sketches = new Map<number, number>();
  // A picture of each piece alone, by seats (armchair = 1), for the catalog document. Best first:
  // a front cut-out ("3 seater front-Photoroom.png"), any cut-out, then a front photo on a white
  // background ("3 Seater front.jpg"; not "side" or "45" views).
  const pieces = new Map<number, { id: number; rank: number }>();
  let colorPreview: number | null = null;
  if (p.category !== "sofa")
    return { sketches, colorPreview, pieceImages: new Map<number, number>() };
  const seatsOf = (file: string) =>
    /armchair|^1[\s-]*seat/i.test(file) ? 1 : Number(/(\d)[\s-]*seat/i.exec(file)?.[1]);
  // A whole-set picture ("3+1 seater cut out.png") is not a piece.
  const offer = (file: string, id: number, rank: number) => {
    const n = /\d\s*\+\s*\d/.test(file) ? 0 : seatsOf(file);
    if (n && rank > (pieces.get(n)?.rank ?? 0)) pieces.set(n, { id, rank });
  };
  // A 360° alias folder (e.g. Sofa/Astana) is no gallery, but its cut-outs show single pieces.
  const showroom = `Sofa/${p.name}${p.kind === "corner" ? " Corner" : ""}`;
  const spinOnly = FOLDER_ALIASES[showroom] ? [showroom] : [];
  for (const f of [...photoFolders(p), ...spinOnly])
    for (const [file, id] of folderAssetsByFileName(ctx.db, f, hiddenFor(ctx))) {
      if (spinOnly.includes(f)) {
        if (/cut|photoroom/i.test(file) && /\.png$/i.test(file))
          offer(file, id, /front/i.test(file) ? 3 : 2);
        continue;
      }
      if (/cut|photoroom/i.test(file) && /\.png$/i.test(file)) {
        colorPreview ??= id;
        offer(file, id, /front/i.test(file) ? 3 : 2);
        continue;
      }
      if (/sketch/i.test(file)) {
        const n = seatsOf(file);
        if (n && !sketches.has(n)) sketches.set(n, id);
        continue;
      }
      if (/front/i.test(file) && !/side|45/i.test(file)) offer(file, id, 1);
    }
  return {
    sketches,
    colorPreview,
    pieceImages: new Map([...pieces].map(([n, c]) => [n, c.id])),
  };
}

/** Every visible photo of a product (sofas: showroom + library folder; doors: own folder), cover first. */
export function productPhotoIds(ctx: Context, p: ProductRow): number[] {
  const folders = p.category === "sofa" ? photoFolders(p) : p.photoFolder ? [p.photoFolder] : [];
  const special = sofaSpecialFiles(ctx, p);
  const skip = new Set([...special.sketches.values(), special.colorPreview]);
  const ids = [
    ...new Set(folders.flatMap((f) => listFolderAssetIds(ctx.db, f, hiddenFor(ctx)))),
  ].filter((id) => !skip.has(id));
  const cover = p.coverAssetId ?? namedCover(ctx, p);
  return cover !== null && ids.includes(cover) ? [cover, ...ids.filter((i) => i !== cover)] : ids;
}

/** The owner's "Cover.jpg" / "Main Image.jpg" in a sofa's folders: first until a cover is chosen. */
function namedCover(ctx: Context, p: ProductRow): number | null {
  if (p.category !== "sofa") return null;
  for (const f of photoFolders(p))
    for (const [file, id] of folderAssetsByFileName(ctx.db, f, hiddenFor(ctx)))
      if (/cover|main/i.test(file) && !/\.png$/i.test(file)) return id;
  return null;
}

/** The owner's chosen cover when it is still visible to this user, else the automatic one. */
export function coverOf(ctx: Context, p: ProductRow, automatic: number | null): number | null {
  if (p.coverAssetId === null) return automatic;
  const a = findAssetById(ctx.db, p.coverAssetId);
  const visible = a && !a.archivedAt && !hiddenFor(ctx).includes(a.usageStatus);
  return visible ? p.coverAssetId : automatic;
}

/** Owner: one of the product's photos becomes its cover (null = automatic again). Audited. */
export function setProductCover(ctx: Context, input: { slug: string; assetId: number | null }) {
  const p = authorize(ctx, "products.edit");
  const product = findProduct(ctx.db, idFromSlug(input.slug));
  if (!product || product.status !== "active" || productSlug(product) !== input.slug)
    throw new NotFoundError();
  if (input.assetId !== null && !productPhotoIds(ctx, product).includes(input.assetId))
    throw new ValidationError("not a photo of this product");
  ctx.db.transaction((tx) => {
    if (!setCover(tx, product.id, product.version, input.assetId, nowIso()))
      throw new ConflictError();
    recordAudit(tx, {
      userId: p.userId,
      action: "catalog.cover_set",
      entity: "product",
      entityId: product.id,
      changes: { from: product.coverAssetId, to: input.assetId },
    });
  });
}

/** Display order of pieces: most seats first (4-seat, 3-seat, armchair). */
const seats = (labelEn: string) => Number(/(\d)-seat/.exec(labelEn)?.[1] ?? 1);

function cards(ctx: Context, products: ReturnType<typeof listActiveProducts>): SofaCard[] {
  const list = priceList(ctx);
  const covers = new Map(
    listFolderGroups(ctx.db, "Sofa", hiddenFor(ctx)).map((g) => [g.folder, g]),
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
    const mine = sells.filter((s) => s.productId === p.id);
    const pieces = mine.filter((s) => s.kind === "variant");
    const set = mine.find((s) => s.kind === "bundle");
    const piecePrices = pieces
      .map((s) => prices.get(s.id)?.amountMinor)
      .filter((v): v is number => v !== undefined);
    const groups = photoFolders(p).flatMap((f) => covers.get(f) ?? []);
    return {
      id: p.id,
      slug: productSlug(p),
      name: p.name,
      kind: p.kind,
      coverAssetId: coverOf(ctx, p, namedCover(ctx, p) ?? groups[0]?.coverId ?? null),
      photos: groups.reduce((n, g) => n + g.photos, 0),
      pieces: pieces.length,
      code: pieces.length === 1 ? (pieces[0]!.sourceCode ?? null) : null,
      setLabel: set ? { sq: set.labelSq, en: set.labelEn } : null,
      setPriceMinor: set ? (prices.get(set.id)?.amountMinor ?? null) : null,
      priceFromMinor: piecePrices.length ? Math.min(...piecePrices) : null,
      currency: list.currency,
      leatherOnly: p.leatherOnly,
    };
  });
}

/** Sofa and corner models for the catalog grid (sales and owner). */
export function listSofaCatalog(ctx: Context): SofaCard[] {
  authorize(ctx, "products.view");
  authorize(ctx, "products.prices.view");
  return cards(ctx, listActiveProducts(ctx.db, "sofa"));
}

/** One sofa or corner model with its pieces, sets, prices (fabric + leather) and media. */
export function getSofaProduct(ctx: Context, slug: string) {
  authorize(ctx, "products.view");
  authorize(ctx, "products.prices.view");
  const product = findProduct(ctx.db, idFromSlug(slug));
  if (
    !product ||
    product.category !== "sofa" ||
    product.status !== "active" ||
    productSlug(product) !== slug
  )
    throw new NotFoundError();
  const list = priceList(ctx);
  const sells = listSellables(ctx.db, [product.id]);
  const prices = currentPrices(
    ctx.db,
    list.id,
    sells.map((s) => s.id),
    nowIso(),
  );
  const bundles = sells.filter((s) => s.kind === "bundle");
  const comps = listBundleComponents(
    ctx.db,
    bundles.map((b) => b.id),
  );
  const { sketches, colorPreview, pieceImages } = sofaSpecialFiles(ctx, product);
  const pieces = sells
    .filter((s) => s.kind === "variant")
    .map((s) => ({
      // The owner's sketch for this piece (seats; armchairs only for 1), else the drawn one.
      sketchPhotoId:
        (/-seat|armchair/i.test(s.labelEn) ? sketches.get(seats(s.labelEn)) : undefined) ?? null,
      // A picture of this piece alone on white (catalog document).
      imageId:
        (/-seat|armchair/i.test(s.labelEn) ? pieceImages.get(seats(s.labelEn)) : undefined) ?? null,
      id: s.id,
      label: { sq: s.labelSq, en: s.labelEn },
      code: s.sourceCode,
      widthCm: s.widthMm === null ? null : s.widthMm / 10,
      depthCm: s.depthMm === null ? null : s.depthMm / 10,
      heightCm: s.heightMm === null ? null : s.heightMm / 10,
      dimensionsText: s.dimensionsText,
      ...withLeather(prices.get(s.id)?.amountMinor, list.currency, product.leatherOnly),
    }))
    .sort((a, b) => seats(b.label.en) - seats(a.label.en));
  const sets = bundles.map((b) => ({
    id: b.id,
    label: { sq: b.labelSq, en: b.labelEn },
    components: comps
      .filter((c) => c.bundleId === b.id)
      .map((c) => ({ pieceId: c.componentId, qty: c.qtyMilli / 1000 })),
    ...withLeather(prices.get(b.id)?.amountMinor, list.currency, product.leatherOnly),
  }));
  const presentation = product.photoFolder ? SOFA_PRESENTATION[product.photoFolder] : undefined;
  const related = listActiveProducts(ctx.db, "sofa").filter(
    (p) => p.id !== product.id && p.kind === product.kind,
  );
  return {
    id: product.id,
    name: product.name,
    kind: product.kind,
    currency: list.currency,
    details: bilingualList.parse(JSON.parse(product.detailsJson)),
    notes: bilingualList.parse(JSON.parse(product.notesJson)),
    sourceRef: product.sourceRef,
    pieces,
    sets,
    photoIds: productPhotoIds(ctx, product),
    colorPreviewId: colorPreview, // cut-out photo recoloured with the chosen fabric / leather
    chosenCoverId: product.coverAssetId,
    spins: resolveSpins(ctx, presentation?.spins ?? []),
    drawing: presentation?.drawing,
    upholstery: resolveUpholstery(ctx).filter((u) => !product.leatherOnly || u.kind === "leather"),
    leatherOnly: product.leatherOnly,
    related: cards(ctx, related.slice(0, 4)),
  };
}

/** Owner: every piece and set of a model with its current price and full price history. */
export function getSofaPrices(ctx: Context, slug: string) {
  authorize(ctx, "products.prices.edit");
  const product = findProduct(ctx.db, idFromSlug(slug));
  if (
    !product ||
    (product.category !== "sofa" && product.category !== "door") ||
    productSlug(product) !== slug
  )
    throw new NotFoundError();
  const list = priceList(ctx);
  return {
    id: product.id,
    name: product.name,
    kind: product.kind,
    currency: list.currency,
    leatherOnly: product.leatherOnly,
    items: listSellables(ctx.db, [product.id]).map((s) => {
      const history = priceHistory(ctx.db, list.id, s.id).map((h) => ({
        amountMinor: h.amountMinor,
        validFrom: h.validFrom,
        sourceRef: h.sourceRef,
      }));
      const now = nowIso();
      const current = history.find((h) => h.validFrom <= now);
      return {
        id: s.id,
        kind: s.kind,
        label: { sq: s.labelSq, en: s.labelEn },
        code: s.sourceCode,
        ...withLeather(current?.amountMinor, list.currency, product.leatherOnly),
        history,
      };
    }),
  };
}

const setPriceInput = z.object({
  sellableId: z.number().int().positive(),
  amountMinor: z.number().int().min(0).max(100_000_000),
});

/** Owner: a new price (with fabric, VAT-inclusive) takes effect now. History is never changed. */
export function setSellablePrice(ctx: Context, input: z.input<typeof setPriceInput>) {
  const principal = authorize(ctx, "products.prices.edit");
  const parsed = setPriceInput.safeParse(input);
  if (!parsed.success) throw new ValidationError("invalid price");
  const { sellableId, amountMinor } = parsed.data;
  const list = priceList(ctx);
  return ctx.db.transaction((tx) => {
    const s = findSellable(tx, sellableId);
    if (!s || s.status !== "active") throw new NotFoundError();
    const now = nowIso();
    const current = currentPrices(tx, list.id, [s.id], now).get(s.id);
    if (current?.amountMinor === amountMinor) throw new ConflictError("same_price");
    insertPrice(tx, {
      priceListId: list.id,
      sellableId: s.id,
      amountMinor,
      validFrom: now,
      sourceRef: `BertoOS (${principal.name})`,
      createdBy: principal.userId,
      createdAt: now,
    });
    recordAudit(tx, {
      userId: principal.userId,
      action: "price.set",
      entity: "sellable",
      entityId: s.id,
      changes: { list: LIST, from: current?.amountMinor ?? null, to: amountMinor },
    });
    return { sellableId: s.id, amountMinor, validFrom: now };
  });
}

// ---- one-time import of the owner's data sheet (scripts/import-sofas.ts) -------------------

const cm = z.number().positive().nullable();
const pieceSeed = z.object({
  labelSq: z.string().min(1),
  labelEn: z.string().min(1),
  code: z.string().nullable(),
  widthCm: cm,
  depthCm: cm,
  heightCm: cm,
  dimensionsText: z.string().nullable().optional(),
  priceEur: z.number().nonnegative().nullable(),
});
const setSeed = z.object({
  labelSq: z.string().min(1),
  labelEn: z.string().min(1),
  components: z.array(z.tuple([z.number().int().min(0), z.number().int().positive()])).min(1),
  priceEur: z.number().nonnegative().nullable(),
});
const productSeed = z.object({
  name: z.string().trim().min(1),
  kind: z.enum(["sofa", "corner"]),
  photoFolder: z.string().nullable(),
  sourceRef: z.string().optional(),
  leatherOnly: z.boolean().optional(),
  details: bilingualList,
  notes: bilingualList,
  pieces: z.array(pieceSeed).min(1),
  sets: z.array(setSeed),
});
const seedSchema = z.object({ sourceRef: z.string().min(1), products: z.array(productSeed) });
export type CatalogSeed = z.input<typeof seedSchema>;

const mm = (v: number | null) => (v === null ? null : Math.round(v * 10));
const minor = (eur: number) => Math.round(eur * 100);
const codeSearch = (code: string | null) => (code ? code.replace(/\s+/g, "").toLowerCase() : null);

type Tx = Parameters<Parameters<Context["db"]["transaction"]>[0]>[0];
type Writer = {
  tx: Tx;
  userId: number;
  listId: number;
  ref: string;
  now: string;
  report: { prices: number };
};

/** New price row (from now) unless the price in effect is already the same. */
function addPrice(w: Writer, sellableId: number, eur: number | null) {
  if (eur === null) return;
  const current = currentPrices(w.tx, w.listId, [sellableId], w.now).get(sellableId);
  if (current?.amountMinor === minor(eur)) return;
  insertPrice(w.tx, {
    priceListId: w.listId,
    sellableId,
    amountMinor: minor(eur),
    validFrom: w.now,
    sourceRef: w.ref,
    createdBy: w.userId,
    createdAt: w.now,
  });
  w.report.prices++;
}

function addPiece(w: Writer, productId: number, x: z.infer<typeof pieceSeed>, position: number) {
  const { id } = insertSellable(w.tx, {
    productId,
    kind: "variant",
    labelSq: x.labelSq,
    labelEn: x.labelEn,
    sourceCode: x.code,
    sourceCodeSearch: codeSearch(x.code),
    unitCode: "piece",
    position,
    widthMm: mm(x.widthCm),
    depthMm: mm(x.depthCm),
    heightMm: mm(x.heightCm),
    dimensionsText: x.dimensionsText ?? null,
    sourceRef: w.ref,
    createdAt: w.now,
    updatedAt: w.now,
  });
  addPrice(w, id, x.priceEur);
  return id;
}

function addSet(
  w: Writer,
  productId: number,
  s: z.infer<typeof setSeed>,
  pieceIds: number[],
  position: number,
) {
  const { id } = insertSellable(w.tx, {
    productId,
    kind: "bundle",
    labelSq: s.labelSq,
    labelEn: s.labelEn,
    sourceCode: null,
    sourceCodeSearch: null,
    unitCode: "set",
    position,
    sourceRef: w.ref,
    createdAt: w.now,
    updatedAt: w.now,
  });
  for (const [index, qty] of s.components) {
    const componentId = pieceIds[index];
    if (componentId === undefined) throw new ValidationError(`set component ${index} missing`);
    insertBundleComponent(w.tx, { bundleId: id, componentId, qtyMilli: qty * 1000 });
  }
  addPrice(w, id, s.priceEur);
}

function createModel(w: Writer, p: z.infer<typeof productSeed>) {
  const { id: productId } = insertProduct(w.tx, {
    category: "sofa",
    kind: p.kind,
    name: p.name,
    photoFolder: p.photoFolder,
    leatherOnly: p.leatherOnly ?? false,
    detailsJson: JSON.stringify(p.details),
    notesJson: JSON.stringify(p.notes),
    sourceRef: w.ref,
    createdAt: w.now,
    updatedAt: w.now,
  });
  const pieceIds = p.pieces.map((x, i) => addPiece(w, productId, x, i));
  p.sets.forEach((s, i) => addSet(w, productId, s, pieceIds, p.pieces.length + i));
  recordAudit(w.tx, {
    userId: w.userId,
    action: "catalog.import",
    entity: "product",
    entityId: productId,
    changes: { model: p.name, kind: p.kind, pieces: p.pieces.length, sets: p.sets.length },
  });
}

/** Owner: imports models that do not exist yet (same name + kind are skipped, never overwritten). */
export function importCatalog(ctx: Context, seed: CatalogSeed) {
  const principal = authorize(ctx, "products.edit");
  authorize(ctx, "products.prices.edit");
  const parsed = seedSchema.safeParse(seed);
  if (!parsed.success) throw new ValidationError("invalid catalog data", parsed.error.issues);
  const data = parsed.data;
  const list = priceList(ctx);
  return ctx.db.transaction((tx) => {
    const report = { created: [] as string[], skipped: [] as string[], prices: 0 };
    for (const p of data.products) {
      if (findProductByName(tx, p.name, p.kind)) {
        report.skipped.push(`${p.name} (${p.kind})`);
        continue;
      }
      createModel(
        {
          tx,
          userId: principal.userId,
          listId: list.id,
          ref: p.sourceRef ?? data.sourceRef,
          now: nowIso(),
          report,
        },
        p,
      );
      report.created.push(`${p.name} (${p.kind})`);
    }
    return report;
  });
}

// ---- sync with an owner-approved sofa list ---------------------------------------------------

const syncSchema = z.object({
  sourceRef: z.string().min(1),
  // Sofas not in the list are archived (never deleted). Corners are left untouched.
  archiveMissingSofas: z.boolean(),
  // Models to archive by name (e.g. a duplicate merged into another model).
  archive: z.array(z.string().trim().min(1)).default([]),
  models: z.array(productSeed.extend({ kind: z.literal("sofa"), notes: bilingualList.optional() })),
});
export type SofaSync = z.input<typeof syncSchema>;

/**
 * Owner: applies an approved sofa list. New models are created; for existing ones, codes and
 * dimensions are updated, changed prices become new dated rows (history kept), a missing set is
 * added; notes, "leather only" and the photo folder are replaced when given. One transaction,
 * audited per model.
 */
export function syncSofaCatalog(ctx: Context, input: SofaSync) {
  const principal = authorize(ctx, "products.edit");
  authorize(ctx, "products.prices.edit");
  const parsed = syncSchema.safeParse(input);
  if (!parsed.success) throw new ValidationError("invalid sofa list", parsed.error.issues);
  const data = parsed.data;
  const list = priceList(ctx);
  return ctx.db.transaction((tx) => {
    const now = nowIso();
    const report = {
      created: [] as string[],
      updated: [] as string[],
      archived: [] as string[],
      prices: 0,
    };
    const w: Writer = {
      tx,
      userId: principal.userId,
      listId: list.id,
      ref: data.sourceRef,
      now,
      report,
    };
    for (const m of data.models) {
      const product = findProductByName(tx, m.name, "sofa");
      if (!product) {
        createModel(w, { ...m, notes: m.notes ?? [] });
        report.created.push(m.name);
        continue;
      }
      const before = report.prices;
      const changes: string[] = [];
      const leatherOnly = m.leatherOnly ?? product.leatherOnly;
      const notesJson = m.notes ? JSON.stringify(m.notes) : product.notesJson;
      const photoFolder = m.photoFolder ?? product.photoFolder;
      if (
        product.status !== "active" ||
        leatherOnly !== product.leatherOnly ||
        notesJson !== product.notesJson ||
        photoFolder !== product.photoFolder
      ) {
        const n = updateProduct(tx, product.id, product.version, {
          status: "active",
          leatherOnly,
          notesJson,
          photoFolder,
          updatedAt: now,
        });
        if (n !== 1) throw new ConflictError("product changed meanwhile");
        changes.push("product");
      }
      const sells = listSellables(tx, [product.id]);
      const pieceIds = m.pieces.map((x, i) => {
        const s = sells.find((y) => y.kind === "variant" && y.labelSq === x.labelSq);
        if (!s) {
          changes.push(`+${x.labelSq}`);
          return addPiece(w, product.id, x, sells.length + i);
        }
        const next = {
          sourceCode: x.code,
          widthMm: mm(x.widthCm),
          depthMm: mm(x.depthCm),
          heightMm: mm(x.heightCm),
        };
        if (
          next.sourceCode !== s.sourceCode ||
          next.widthMm !== s.widthMm ||
          next.depthMm !== s.depthMm ||
          next.heightMm !== s.heightMm
        ) {
          updateSellable(tx, s.id, {
            ...next,
            sourceCodeSearch: codeSearch(x.code),
            updatedAt: now,
          });
          changes.push(x.labelSq);
        }
        addPrice(w, s.id, x.priceEur);
        return s.id;
      });
      const set = m.sets[0];
      const bundle = sells.find((y) => y.kind === "bundle");
      if (set && !bundle) {
        addSet(w, product.id, set, pieceIds, sells.length + m.pieces.length);
        changes.push("+set");
      } else if (set && bundle) addPrice(w, bundle.id, set.priceEur);
      if (report.prices > before) changes.push(`${report.prices - before} price(s)`);
      if (changes.length) {
        recordAudit(tx, {
          userId: principal.userId,
          action: "catalog.sync",
          entity: "product",
          entityId: product.id,
          changes: { model: m.name, changed: changes },
        });
        report.updated.push(`${m.name}: ${changes.join(", ")}`);
      }
    }
    const keep = new Set(data.models.map((m) => m.name));
    for (const p of listActiveProducts(tx, "sofa")) {
      const drop = data.archive.includes(p.name) || (data.archiveMissingSofas && !keep.has(p.name));
      if (p.kind !== "sofa" || !drop) continue;
      const n = updateProduct(tx, p.id, p.version, { status: "archived", updatedAt: now });
      if (n !== 1) throw new ConflictError("product changed meanwhile");
      recordAudit(tx, {
        userId: principal.userId,
        action: "catalog.archive",
        entity: "product",
        entityId: p.id,
        changes: { model: p.name },
      });
      report.archived.push(p.name);
    }
    return report;
  });
}

/** Category tiles: sofas and doors from the database, the others from the design prototype. */
export function listCategories(ctx: Context) {
  const tile = (key: string, items: { coverAssetId: number | null }[]) => {
    const c = CATEGORIES.find((x) => x.key === key)!;
    return items.length
      ? [
          {
            key: c.key,
            label: c.label,
            products: items.length,
            coverAssetId: items.find((s) => s.coverAssetId !== null)?.coverAssetId ?? null,
          },
        ]
      : [];
  };
  // Owner-chosen covers: photos in the "Kategori" folder named after the category key
  // (e.g. Kategori/sofa.jpg); without one, the first product's cover is used.
  const chosen = new Map(
    [...folderAssetsByFileName(ctx.db, COVER_FOLDER, hiddenFor(ctx))].map(([file, id]) => [
      file.replace(/\.[^.]+$/, "").toLowerCase(),
      id,
    ]),
  );
  return [
    ...tile("sofa", listSofaCatalog(ctx)),
    ...tile("door", listDoorCatalog(ctx)),
    ...listCatalogCategories(ctx),
  ].map((c) => ({ ...c, coverAssetId: chosen.get(c.key) ?? c.coverAssetId }));
}

const COVER_FOLDER = "Kategori";

/** Contact details for the catalog document's back cover (same constants as on offers). */
export function catalogDocumentCompany(ctx: Context) {
  authorize(ctx, "products.view");
  const { web, email, phone, headquarters, address } = COMPANY;
  return { web, email, phone, headquarters, address };
}
