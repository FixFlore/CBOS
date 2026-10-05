import { z } from "zod";
import { authorize } from "../auth/permissions";
import type { Context } from "../context";
import { nowIso } from "../db/client";
import { optionPriceMinor, sizeSurchargeMinor } from "@/lib/shared/door-pricing";
import { NotFoundError, ValidationError } from "../errors";
import {
  currentOptionPrices,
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
  listProductDefaults,
  listSellables,
  setProductDefault,
} from "../repositories/catalog";
import { findAssetById, listFolderAssetIds, listFolderGroups } from "../repositories/media";
import { recordAudit } from "./audit";
import { coverOf, productPhotoIds, productSlug } from "./catalog";
import { hiddenFor } from "./prototype-catalog";

// Doors (ADR-030): one product + one variant (standard size, list price) per door; handles and
// hinges are shared option values with their own dated prices; each door has a standard handle
// and standard hinges included in its price.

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
  return doorCards(ctx, listActiveProducts(ctx.db, "door"));
}

export type DoorOption = {
  id: number;
  group: "handle" | "hinge";
  code: string | null;
  label: Bilingual;
  priceMinor: number | null; // full price; null = awaiting
  photoAssetId: number | null;
  standard: boolean;
};

function doorOptions(ctx: Context, productId: number): DoorOption[] {
  const values = listOptionValues(ctx.db, "door");
  const prices = currentOptionPrices(
    ctx.db,
    priceList(ctx.db).id,
    values.map((v) => v.id),
    nowIso(),
  );
  const defaults = listProductDefaults(ctx.db, [productId]);
  return values.map((v) => ({
    id: v.id,
    group: v.group,
    code: v.code,
    label: { sq: v.labelSq, en: v.labelEn },
    priceMinor: prices.get(v.id)?.amountMinor ?? null,
    photoAssetId: v.photoFolder
      ? (listFolderAssetIds(ctx.db, v.photoFolder, hiddenFor(ctx))[0] ?? null)
      : null,
    standard: defaults.some((d) => d.group === v.group && d.optionValueId === v.id),
  }));
}

export function getDoorProduct(ctx: Context, slug: string) {
  authorize(ctx, "products.view");
  authorize(ctx, "products.prices.view");
  const id = Number(/-(\d+)$/.exec(slug)?.[1]);
  const product = id ? findProduct(ctx.db, id) : undefined;
  if (
    !product ||
    product.category !== "door" ||
    product.status !== "active" ||
    productSlug(product) !== slug
  )
    throw new NotFoundError();
  const card = doorCards(ctx, [product])[0]!;
  const sellable = listSellables(ctx.db, [product.id])[0];
  if (!sellable) throw new NotFoundError();
  return {
    ...card,
    sellableId: sellable.id,
    details: z.array(bilingual).parse(JSON.parse(product.detailsJson)),
    photoIds: productPhotoIds(ctx, product),
    chosenCoverId: product.coverAssetId,
    options: doorOptions(ctx, product.id),
  };
}

// ---- offer line pricing ---------------------------------------------------------------------

export const doorChoice = z.object({
  widthCm: z.number().int().min(40).max(400).nullable().default(null),
  heightCm: z.number().int().min(100).max(400).nullable().default(null),
  handleId: z.number().int().positive().nullable().default(null),
  hingeId: z.number().int().positive().nullable().default(null),
});
export type DoorChoice = z.output<typeof doorChoice>;

export type LineOption = {
  group: "size" | "handle" | "hinge";
  code: string | null;
  label: string;
  priceMinor: number;
  standard: boolean;
};

/**
 * Local unit price (VAT incl.) of a door with the chosen size and options, plus the snapshot of
 * every choice. Missing size/option = the door's standard. An option without a price can only be
 * chosen when it is the door's standard.
 */
export function priceDoorLine(
  db: Db,
  productId: number,
  sellable: { id: number; widthMm: number | null; heightMm: number | null },
  basePriceMinor: number,
  choice: DoorChoice,
) {
  if (sellable.widthMm === null || sellable.heightMm === null)
    throw new ValidationError("door without standard size", { reason: "no_price" });
  const base = { widthMm: sellable.widthMm, heightMm: sellable.heightMm };
  const chosen = {
    widthMm: choice.widthCm === null ? base.widthMm : choice.widthCm * 10,
    heightMm: choice.heightCm === null ? base.heightMm : choice.heightCm * 10,
  };
  const options: LineOption[] = [];
  const sizeMinor = sizeSurchargeMinor(base, chosen);
  const sizeText = `${chosen.widthMm / 10} × ${chosen.heightMm / 10} cm`;
  options.push({
    group: "size",
    code: null,
    label: sizeText,
    priceMinor: sizeMinor,
    standard: sizeMinor === 0,
  });

  const values = listOptionValues(db, "door");
  const prices = currentOptionPrices(
    db,
    priceList(db).id,
    values.map((v) => v.id),
    nowIso(),
  );
  const defaults = listProductDefaults(db, [productId]);
  let optionsMinor = 0;
  for (const group of ["handle", "hinge"] as const) {
    const standardId = defaults.find((d) => d.group === group)?.optionValueId ?? null;
    const chosenId = (group === "handle" ? choice.handleId : choice.hingeId) ?? standardId;
    if (chosenId === null) continue; // no standard recorded yet: the line says nothing
    const v = values.find((x) => x.id === chosenId);
    if (!v) throw new NotFoundError();
    const add = optionPriceMinor(chosenId, standardId, prices.get(chosenId)?.amountMinor ?? null);
    if (add === null)
      throw new ValidationError("option without price", { reason: "option_no_price" });
    optionsMinor += add;
    options.push({
      group,
      code: v.code,
      label: v.labelSq,
      priceMinor: add,
      standard: chosenId === standardId,
    });
  }
  return {
    unitPriceMinor: basePriceMinor + sizeMinor + optionsMinor,
    dimensionsText: sizeText,
    options,
  };
}
