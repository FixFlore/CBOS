import { authorize } from "../auth/permissions";
import type { Context } from "../context";
import type { UsageStatus } from "../db/schema";
import { NotFoundError } from "../errors";
import { CATEGORIES, FACTS, nameOf, slugOf, type ProductFacts } from "../prototype/catalog-data";
import { listFolderAssetIds, listFolderGroups } from "../repositories/media";

// PROTOTYPE showroom catalog (read-only). Products = image-library photo folders + verified facts.
// No product tables exist yet (product-model gate, CLAUDE.md); Phase 2 replaces this module.

export type ProductCard = {
  slug: string;
  name: string;
  coverAssetId: number;
  photos: number;
  code: string | null;
  priceEur: number | null;
  variantCount: number;
};

function hiddenFor(ctx: Context): UsageStatus[] {
  return ctx.principal?.role === "owner" ? [] : ["do_not_use"];
}

function summary(facts: ProductFacts | undefined) {
  const variants = facts?.variants ?? [];
  const prices = variants.map((v) => v.priceEur).filter((p): p is number => p !== undefined);
  return {
    code: variants.length === 1 ? (variants[0]!.code ?? null) : null,
    priceEur: prices.length ? Math.min(...prices) : null,
    variantCount: variants.length,
  };
}

export function listCatalogCategories(ctx: Context) {
  authorize(ctx, "catalog.read");
  return CATEGORIES.map((c) => {
    const groups = listFolderGroups(ctx.db, c.folder, hiddenFor(ctx));
    return {
      key: c.key,
      label: c.label,
      products: groups.length,
      coverAssetId: groups[0]?.coverId ?? null,
    };
  }).filter((c) => c.products > 0);
}

function categoryOf(categoryKey: string) {
  const cat = CATEGORIES.find((c) => c.key === categoryKey);
  if (!cat) throw new NotFoundError();
  return cat;
}

function card(g: { folder: string; photos: number; coverId: number }): ProductCard {
  return {
    slug: slugOf(g.folder),
    name: nameOf(g.folder),
    coverAssetId: g.coverId,
    photos: g.photos,
    ...summary(FACTS[g.folder]),
  };
}

export function listCatalogCategory(ctx: Context, categoryKey: string) {
  authorize(ctx, "catalog.read");
  const cat = categoryOf(categoryKey);
  const products = listFolderGroups(ctx.db, cat.folder, hiddenFor(ctx)).map(card);
  return { key: cat.key, label: cat.label, products };
}

export function getCatalogProduct(ctx: Context, categoryKey: string, slug: string) {
  authorize(ctx, "catalog.read");
  const cat = categoryOf(categoryKey);
  const groups = listFolderGroups(ctx.db, cat.folder, hiddenFor(ctx));
  const group = groups.find((g) => slugOf(g.folder) === slug);
  if (!group) throw new NotFoundError();
  return {
    category: { key: cat.key, label: cat.label },
    name: nameOf(group.folder),
    photoIds: listFolderAssetIds(ctx.db, group.folder, hiddenFor(ctx)),
    facts: FACTS[group.folder] ?? null,
    related: groups
      .filter((g) => g !== group)
      .slice(0, 4)
      .map(card),
  };
}
