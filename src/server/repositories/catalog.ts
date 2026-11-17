import { and, asc, desc, eq, inArray, lte } from "drizzle-orm";
import type { Db } from "../db/client";
import {
  bundleComponents,
  optionPrices,
  optionValues,
  priceListItems,
  priceLists,
  productOptionDefaults,
  products,
  sellables,
} from "../db/schema";

// Query-only data access for catalog & pricing (bertoos-database rule 2). Imported only by use cases.
type Tx = Pick<Db, "select" | "insert" | "update">;

export function findPriceList(db: Tx, key: string) {
  return db.select().from(priceLists).where(eq(priceLists.key, key)).get();
}

export function listActiveProducts(db: Tx, category: "sofa" | "door") {
  return db
    .select()
    .from(products)
    .where(and(eq(products.category, category), eq(products.status, "active")))
    .orderBy(desc(products.kind), asc(products.name), asc(products.id)) // sofas before corners
    .all();
}

export function findProduct(db: Tx, id: number) {
  return db.select().from(products).where(eq(products.id, id)).get();
}

export function findProductByName(
  db: Tx,
  name: string,
  kind: "sofa" | "corner" | "door" | "handle",
) {
  return db
    .select()
    .from(products)
    .where(and(eq(products.name, name), eq(products.kind, kind)))
    .get();
}

export function listSellables(db: Tx, productIds: number[]) {
  if (!productIds.length) return [];
  return db
    .select()
    .from(sellables)
    .where(and(inArray(sellables.productId, productIds), eq(sellables.status, "active")))
    .orderBy(asc(sellables.productId), asc(sellables.position))
    .all();
}

export function findSellable(db: Tx, id: number) {
  return db.select().from(sellables).where(eq(sellables.id, id)).get();
}

export function listBundleComponents(db: Tx, bundleIds: number[]) {
  if (!bundleIds.length) return [];
  return db
    .select()
    .from(bundleComponents)
    .where(inArray(bundleComponents.bundleId, bundleIds))
    .all();
}

/** Price in effect at `at` per sellable = latest row with valid_from <= at (docs/product-model.md § 2). */
export function currentPrices(db: Tx, priceListId: number, sellableIds: number[], at: string) {
  const out = new Map<
    number,
    { id: number; amountMinor: number; validFrom: string; sourceRef: string }
  >();
  if (!sellableIds.length) return out;
  const rows = db
    .select()
    .from(priceListItems)
    .where(
      and(
        eq(priceListItems.priceListId, priceListId),
        inArray(priceListItems.sellableId, sellableIds),
        lte(priceListItems.validFrom, at),
      ),
    )
    .orderBy(asc(priceListItems.validFrom))
    .all();
  for (const r of rows) out.set(r.sellableId, r); // ascending → the latest wins
  return out;
}

export function priceHistory(db: Tx, priceListId: number, sellableId: number) {
  return db
    .select()
    .from(priceListItems)
    .where(
      and(eq(priceListItems.priceListId, priceListId), eq(priceListItems.sellableId, sellableId)),
    )
    .orderBy(desc(priceListItems.validFrom))
    .all();
}

export function insertProduct(db: Tx, v: typeof products.$inferInsert) {
  return db.insert(products).values(v).returning({ id: products.id }).get();
}

export function insertSellable(db: Tx, v: typeof sellables.$inferInsert) {
  return db.insert(sellables).values(v).returning({ id: sellables.id }).get();
}

export function insertBundleComponent(db: Tx, v: typeof bundleComponents.$inferInsert) {
  db.insert(bundleComponents).values(v).run();
}

export function insertPrice(db: Tx, v: typeof priceListItems.$inferInsert) {
  return db.insert(priceListItems).values(v).returning({ id: priceListItems.id }).get();
}

export function updateProduct(
  db: Tx,
  id: number,
  version: number,
  v: Partial<
    Pick<typeof products.$inferInsert, "status" | "notesJson" | "leatherOnly" | "photoFolder">
  > & {
    updatedAt: string;
  },
) {
  return db
    .update(products)
    .set({ ...v, version: version + 1 })
    .where(and(eq(products.id, id), eq(products.version, version)))
    .run().changes;
}

export function setCover(
  db: Tx,
  id: number,
  version: number,
  coverAssetId: number | null,
  updatedAt: string,
) {
  return db
    .update(products)
    .set({ coverAssetId, version: version + 1, updatedAt })
    .where(and(eq(products.id, id), eq(products.version, version)))
    .run().changes;
}

export function updateSellable(
  db: Tx,
  id: number,
  v: Partial<
    Pick<
      typeof sellables.$inferInsert,
      | "sourceCode"
      | "sourceCodeSearch"
      | "widthMm"
      | "depthMm"
      | "heightMm"
      | "dimensionsText"
      | "labelSq"
      | "labelEn"
    >
  > & { updatedAt: string },
) {
  db.update(sellables).set(v).where(eq(sellables.id, id)).run();
}

// ---- options (doors: handles, hinges; ADR-030) -------------------------------------------------

export function listOptionValues(db: Tx, category: "door") {
  return db
    .select()
    .from(optionValues)
    .where(and(eq(optionValues.category, category), eq(optionValues.status, "active")))
    .orderBy(asc(optionValues.group), asc(optionValues.position), asc(optionValues.id))
    .all();
}

export function findOptionValue(db: Tx, id: number) {
  return db.select().from(optionValues).where(eq(optionValues.id, id)).get();
}

export function insertOptionValue(db: Tx, v: typeof optionValues.$inferInsert) {
  return db.insert(optionValues).values(v).returning().get();
}

export function insertOptionPrice(db: Tx, v: typeof optionPrices.$inferInsert) {
  return db.insert(optionPrices).values(v).returning().get();
}

/** Option price in effect at `at` = latest row with valid_from <= at. */
export function currentOptionPrices(db: Tx, priceListId: number, ids: number[], at: string) {
  const out = new Map<number, { id: number; amountMinor: number }>();
  if (!ids.length) return out;
  const rows = db
    .select()
    .from(optionPrices)
    .where(
      and(
        eq(optionPrices.priceListId, priceListId),
        inArray(optionPrices.optionValueId, ids),
        lte(optionPrices.validFrom, at),
      ),
    )
    .orderBy(asc(optionPrices.validFrom))
    .all();
  for (const r of rows) out.set(r.optionValueId, r);
  return out;
}

export function listProductDefaults(db: Tx, productIds: number[]) {
  if (!productIds.length) return [];
  return db
    .select()
    .from(productOptionDefaults)
    .where(inArray(productOptionDefaults.productId, productIds))
    .all();
}

export function setProductDefault(
  db: Tx,
  v: { productId: number; group: "handle" | "hinge"; optionValueId: number },
) {
  db.insert(productOptionDefaults)
    .values(v)
    .onConflictDoUpdate({
      target: [productOptionDefaults.productId, productOptionDefaults.group],
      set: { optionValueId: v.optionValueId },
    })
    .run();
}
