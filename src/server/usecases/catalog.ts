import { z } from "zod";
import { money } from "@/lib/shared/money";
import { authorize } from "../auth/permissions";
import type { Context } from "../context";
import { nowIso } from "../db/client";
import { leatherPrice } from "../domain/catalog/pricing";
import { ConflictError, NotFoundError, ValidationError } from "../errors";
import { CATEGORIES, SOFA_PRESENTATION, slugOf, type Bilingual } from "../prototype/catalog-data";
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
} from "../repositories/catalog";
import { listFolderAssetIds, listFolderGroups } from "../repositories/media";
import { recordAudit } from "./audit";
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
export function productSlug(p: { id: number; name: string; kind: "sofa" | "corner" }) {
  return `${slugOf(p.name)}${p.kind === "corner" ? "-kend" : ""}-${p.id}`;
}

function idFromSlug(slug: string) {
  const m = /-(\d+)$/.exec(slug);
  if (!m) throw new NotFoundError();
  return Number(m[1]);
}

const withLeather = (minor: number | undefined, currency: string) =>
  minor === undefined
    ? { priceMinor: null, leatherMinor: null }
    : { priceMinor: minor, leatherMinor: leatherPrice(money(minor, currency)).amountMinor };

export type SofaCard = {
  id: number;
  slug: string;
  name: string;
  kind: "sofa" | "corner";
  coverAssetId: number | null;
  photos: number;
  pieces: number;
  code: string | null; // when the model is a single piece
  setLabel: Bilingual | null;
  setPriceMinor: number | null;
  priceFromMinor: number | null; // cheapest single piece
  currency: string;
};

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
    const cover = p.photoFolder ? covers.get(p.photoFolder) : undefined;
    return {
      id: p.id,
      slug: productSlug(p),
      name: p.name,
      kind: p.kind,
      coverAssetId: cover?.coverId ?? null,
      photos: cover?.photos ?? 0,
      pieces: pieces.length,
      code: pieces.length === 1 ? (pieces[0]!.sourceCode ?? null) : null,
      setLabel: set ? { sq: set.labelSq, en: set.labelEn } : null,
      setPriceMinor: set ? (prices.get(set.id)?.amountMinor ?? null) : null,
      priceFromMinor: piecePrices.length ? Math.min(...piecePrices) : null,
      currency: list.currency,
    };
  });
}

/** Sofa and corner models for the catalog grid (sales and owner). */
export function listSofaCatalog(ctx: Context): SofaCard[] {
  authorize(ctx, "catalog.read");
  authorize(ctx, "price.read.local");
  return cards(ctx, listActiveProducts(ctx.db, "sofa"));
}

/** One sofa or corner model with its pieces, sets, prices (fabric + leather) and media. */
export function getSofaProduct(ctx: Context, slug: string) {
  authorize(ctx, "catalog.read");
  authorize(ctx, "price.read.local");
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
  const pieces = sells
    .filter((s) => s.kind === "variant")
    .map((s) => ({
      id: s.id,
      label: { sq: s.labelSq, en: s.labelEn },
      code: s.sourceCode,
      widthCm: s.widthMm === null ? null : s.widthMm / 10,
      depthCm: s.depthMm === null ? null : s.depthMm / 10,
      heightCm: s.heightMm === null ? null : s.heightMm / 10,
      dimensionsText: s.dimensionsText,
      ...withLeather(prices.get(s.id)?.amountMinor, list.currency),
    }));
  const sets = bundles.map((b) => ({
    id: b.id,
    label: { sq: b.labelSq, en: b.labelEn },
    components: comps
      .filter((c) => c.bundleId === b.id)
      .map((c) => ({ pieceId: c.componentId, qty: c.qtyMilli / 1000 })),
    ...withLeather(prices.get(b.id)?.amountMinor, list.currency),
  }));
  const presentation = product.photoFolder ? SOFA_PRESENTATION[product.photoFolder] : undefined;
  const related = listActiveProducts(ctx.db, "sofa").filter(
    (p) => p.id !== product.id && p.kind === product.kind && p.photoFolder,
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
    photoIds: product.photoFolder
      ? listFolderAssetIds(ctx.db, product.photoFolder, hiddenFor(ctx))
      : [],
    spins: resolveSpins(ctx, presentation?.spins ?? []),
    drawing: presentation?.drawing,
    upholstery: resolveUpholstery(ctx),
    related: cards(ctx, related.slice(0, 4)),
  };
}

/** Owner: every piece and set of a model with its current price and full price history. */
export function getSofaPrices(ctx: Context, slug: string) {
  authorize(ctx, "price.write");
  const product = findProduct(ctx.db, idFromSlug(slug));
  if (!product || product.category !== "sofa" || productSlug(product) !== slug)
    throw new NotFoundError();
  const list = priceList(ctx);
  return {
    id: product.id,
    name: product.name,
    kind: product.kind,
    currency: list.currency,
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
        ...withLeather(current?.amountMinor, list.currency),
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
  const principal = authorize(ctx, "price.write");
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
const seedSchema = z.object({
  sourceRef: z.string().min(1),
  products: z.array(
    z.object({
      name: z.string().trim().min(1),
      kind: z.enum(["sofa", "corner"]),
      photoFolder: z.string().nullable(),
      sourceRef: z.string().optional(),
      details: bilingualList,
      notes: bilingualList,
      pieces: z
        .array(
          z.object({
            labelSq: z.string().min(1),
            labelEn: z.string().min(1),
            code: z.string().nullable(),
            widthCm: cm,
            depthCm: cm,
            heightCm: cm,
            dimensionsText: z.string().nullable().optional(),
            priceEur: z.number().nonnegative().nullable(),
          }),
        )
        .min(1),
      sets: z.array(
        z.object({
          labelSq: z.string().min(1),
          labelEn: z.string().min(1),
          components: z
            .array(z.tuple([z.number().int().min(0), z.number().int().positive()]))
            .min(1),
          priceEur: z.number().nonnegative().nullable(),
        }),
      ),
    }),
  ),
});
export type CatalogSeed = z.input<typeof seedSchema>;

const mm = (v: number | null) => (v === null ? null : Math.round(v * 10));
const minor = (eur: number) => Math.round(eur * 100);
const codeSearch = (code: string | null) => (code ? code.replace(/\s+/g, "").toLowerCase() : null);

/** Owner: imports models that do not exist yet (same name + kind are skipped, never overwritten). */
export function importCatalog(ctx: Context, seed: CatalogSeed) {
  const principal = authorize(ctx, "catalog.write");
  authorize(ctx, "price.write");
  const parsed = seedSchema.safeParse(seed);
  if (!parsed.success) throw new ValidationError("invalid catalog data", parsed.error.issues);
  const data = parsed.data;
  const list = priceList(ctx);
  return ctx.db.transaction((tx) => {
    const now = nowIso();
    const report = { created: [] as string[], skipped: [] as string[], prices: 0 };
    for (const p of data.products) {
      if (findProductByName(tx, p.name, p.kind)) {
        report.skipped.push(`${p.name} (${p.kind})`);
        continue;
      }
      const ref = p.sourceRef ?? data.sourceRef;
      const { id: productId } = insertProduct(tx, {
        category: "sofa",
        kind: p.kind,
        name: p.name,
        photoFolder: p.photoFolder,
        detailsJson: JSON.stringify(p.details),
        notesJson: JSON.stringify(p.notes),
        sourceRef: ref,
        createdAt: now,
        updatedAt: now,
      });
      const price = (sellableId: number, eur: number | null) => {
        if (eur === null) return;
        insertPrice(tx, {
          priceListId: list.id,
          sellableId,
          amountMinor: minor(eur),
          validFrom: now,
          sourceRef: ref,
          createdBy: principal.userId,
          createdAt: now,
        });
        report.prices++;
      };
      const pieceIds = p.pieces.map((x, i) => {
        const { id } = insertSellable(tx, {
          productId,
          kind: "variant",
          labelSq: x.labelSq,
          labelEn: x.labelEn,
          sourceCode: x.code,
          sourceCodeSearch: codeSearch(x.code),
          unitCode: "piece",
          position: i,
          widthMm: mm(x.widthCm),
          depthMm: mm(x.depthCm),
          heightMm: mm(x.heightCm),
          dimensionsText: x.dimensionsText ?? null,
          sourceRef: ref,
          createdAt: now,
          updatedAt: now,
        });
        price(id, x.priceEur);
        return id;
      });
      p.sets.forEach((s, i) => {
        const { id } = insertSellable(tx, {
          productId,
          kind: "bundle",
          labelSq: s.labelSq,
          labelEn: s.labelEn,
          sourceCode: null,
          sourceCodeSearch: null,
          unitCode: "set",
          position: p.pieces.length + i,
          sourceRef: ref,
          createdAt: now,
          updatedAt: now,
        });
        for (const [index, qty] of s.components) {
          const componentId = pieceIds[index];
          if (componentId === undefined)
            throw new ValidationError(`set component ${index} missing in ${p.name}`);
          insertBundleComponent(tx, { bundleId: id, componentId, qtyMilli: qty * 1000 });
        }
        price(id, s.priceEur);
      });
      recordAudit(tx, {
        userId: principal.userId,
        action: "catalog.import",
        entity: "product",
        entityId: productId,
        changes: { model: p.name, kind: p.kind, pieces: p.pieces.length, sets: p.sets.length },
      });
      report.created.push(`${p.name} (${p.kind})`);
    }
    return report;
  });
}

/** Category tiles: sofas from the database, the other categories from the design prototype. */
export function listCategories(ctx: Context) {
  const sofas = listSofaCatalog(ctx);
  const sofa = CATEGORIES.find((c) => c.key === "sofa")!;
  const sofaTile = {
    key: sofa.key,
    label: sofa.label,
    products: sofas.length,
    coverAssetId: sofas.find((s) => s.coverAssetId !== null)?.coverAssetId ?? null,
  };
  return [...(sofas.length ? [sofaTile] : []), ...listCatalogCategories(ctx)];
}
