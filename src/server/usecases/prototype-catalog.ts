import { authorize, can } from "../auth/permissions";
import type { Context } from "../context";
import type { UsageStatus } from "../db/schema";
import { NotFoundError } from "../errors";
import {
  CATEGORIES,
  DINING_CHAIRS,
  FACTS,
  FOLDER_ALIASES,
  FABRIC_COLLECTIONS,
  FABRIC_TYPE,
  UPHOLSTERY,
  UPHOLSTERY_CATEGORIES,
  nameOf,
  slugOf,
  type ProductFacts,
  type Spin,
  type Texture,
  type Upholstery,
  type Bilingual,
} from "../prototype/catalog-data";
import {
  folderAssetsByFileName,
  listFolderAssetIds,
  listFolderGroups,
} from "../repositories/media";

// PROTOTYPE showroom catalog (read-only). Products = image-library photo folders + verified facts.
// No product tables exist yet (product-model gate, CLAUDE.md); Phase 2 replaces this module.

export type ProductCard = {
  slug: string;
  name: string;
  coverAssetId: number;
  photos: number;
  code: string | null;
  priceEur: number | null;
  setPriceEur: number | null;
  set: string | null;
  variantCount: number;
};

// `folder` names the product ("Bedroom/Stina"); `photoFolder` is where its photos are.
type Group = { folder: string; photos: number; coverId: number; photoFolder?: string };

export type ResolvedUpholstery = Omit<Upholstery, "swatch"> & {
  swatch: { color: string; texture: Texture } | { assetId: number };
};

/**
 * One group per product. Alias folders (FOLDER_ALIASES, showroom photos for 360° views) never
 * become products of their own and do not count as gallery photos — unless the product has no
 * photo folder of its own yet.
 */
function productGroups(
  ctx: Context,
  cat: { folder: string; showroom?: string; showroomOnly?: boolean },
): Group[] {
  const topFolder = cat.folder;
  const own = new Map<string, Group>();
  const aliasOnly = new Map<string, Group>();
  const library = cat.showroomOnly ? [] : listFolderGroups(ctx.db, topFolder, hiddenFor(ctx));
  for (const g of library) {
    const product = FOLDER_ALIASES[g.folder];
    if (product === undefined) own.set(g.folder, g);
    else if (!aliasOnly.has(product)) aliasOnly.set(product, { ...g, folder: product });
  }
  for (const [product, g] of aliasOnly) if (!own.has(product)) own.set(product, g);
  // The owner's showroom folder replaces the library photos of the same model.
  if (cat.showroom)
    for (const g of listFolderGroups(ctx.db, cat.showroom, hiddenFor(ctx))) {
      if (g.folder.endsWith(`/${VIEWS_FOLDER}`)) continue; // part of its model, not a product
      const ids = galleryIds(ctx, g.folder);
      if (!ids.length) continue;
      const folder = `${topFolder}/${nameOf(g.folder)}`;
      own.set(folder, { folder, photos: ids.length, coverId: ids[0]!, photoFolder: g.folder });
    }
  return [...own.values()].sort((a, b) => a.folder.localeCompare(b.folder));
}

/** The owner's sub-folder with a table's white-background views (Showroom/Tryezari/Lisa/New folder). */
const VIEWS_FOLDER = "New folder";

/** A showroom folder's photos: "Cover…" first; "price.JPG" and numbered files ("1.jpg") left out. */
function galleryIds(ctx: Context, folder: string, page = false): number[] {
  const folders = [folder, `${folder}/${VIEWS_FOLDER}`];
  const names = new Map(
    folders
      .flatMap((f) => [...folderAssetsByFileName(ctx.db, f, hiddenFor(ctx))])
      .map(([f, id]) => [id, f]),
  );
  // Left out: the price-tag photo and the owner's numbered working files ("1.jpg", used elsewhere).
  // Dining tables: numbered files are the room photos, and the tag may keep its phone name.
  const leftOut = folder.startsWith("Tryezari/") ? /price|^IMG_\d+/i : /price|^\d+\.[a-z]+$/i;
  const ids = folders
    .flatMap((f) => listFolderAssetIds(ctx.db, f, hiddenFor(ctx)))
    .filter((id) => !leftOut.test(names.get(id) ?? ""));
  // Dining: "Room 00/01" (or "0.jpeg") is the table alone, later rooms show it with chairs. The card leads with
  // a random chair room; the product page with the table alone (chairs are chosen there).
  const rooms = ids
    .filter((id) => /^room \d+|^\d+\.[a-z]+$/i.test(names.get(id) ?? ""))
    .sort((a, b) => names.get(a)!.localeCompare(names.get(b)!, undefined, { numeric: true }));
  const withChairs = rooms.slice(1);
  const main = ids.find((id) => /cover|main/i.test(names.get(id) ?? ""));
  const lead = (cover: number | undefined, list: number[]) =>
    cover === undefined ? list : [cover, ...list.filter((id) => id !== cover)];
  // Page: the table alone, then the white-background shots; chair rooms show only when chosen.
  if (page && rooms.length)
    return [
      rooms[0]!,
      ...lead(
        main,
        ids.filter((id) => !rooms.includes(id)),
      ),
    ];
  return lead(
    withChairs.length ? withChairs[Math.floor(Math.random() * withChairs.length)] : main,
    ids,
  );
}

export function hiddenFor(ctx: Context): UsageStatus[] {
  return can(ctx, "media.hidden.view") ? [] : ["do_not_use"];
}

/** 360° views: frames in the configured order; missing or hidden photos are skipped. */
export function resolveSpins(ctx: Context, spins: Spin[]) {
  return spins
    .map((s) => {
      const byName = folderAssetsByFileName(ctx.db, s.folder, hiddenFor(ctx));
      const frameIds = s.frames
        .map((f) => byName.get(f))
        .filter((id): id is number => id !== undefined);
      return { label: s.label, frameIds, cutout: s.cutout ?? false };
    })
    .filter((s) => s.frameIds.length > 1);
}

/** Upholstery choices (same for every sofa/armchair); real swatches resolve to library photos. */
export function resolveUpholstery(ctx: Context): ResolvedUpholstery[] {
  const fabrics = FABRIC_COLLECTIONS.flatMap(({ collection, folder }) =>
    [...folderAssetsByFileName(ctx.db, folder, hiddenFor(ctx))]
      .map(([file, assetId]) => ({ colour: colourOf(file, collection), assetId }))
      .filter(({ colour }) => /\d/.test(colour)) // colours are numbered; "pfp" is a cover photo
      .sort((a, b) => a.colour.localeCompare(b.colour, undefined, { numeric: true }))
      .map(({ colour, assetId }): ResolvedUpholstery => ({
        name: { sq: colour, en: colour },
        collection,
        kind: "fabric",
        type: FABRIC_TYPE,
        swatch: { assetId },
        test: false,
      })),
  );
  return [
    ...fabrics,
    ...UPHOLSTERY.flatMap((u): ResolvedUpholstery[] => {
      if ("color" in u.swatch)
        return [{ ...u, swatch: { color: u.swatch.color, texture: u.swatch.texture } }];
      const id = folderAssetsByFileName(ctx.db, u.swatch.folder, hiddenFor(ctx)).get(u.swatch.file);
      return id === undefined ? [] : [{ ...u, swatch: { assetId: id } }];
    }),
  ];
}

/** "ADVENTURE - Adventure 01.jpg" in "Davis Adventure" → "01"; other names stay whole. */
export function colourOf(file: string, collection: string) {
  const stem = file
    .replace(/\.[^.]+$/, "")
    .split(" - ")
    .at(-1)!
    .trim();
  const word = collection.replace(/^Davis /, "");
  return stem.toLowerCase().startsWith(`${word.toLowerCase()} `)
    ? stem.slice(word.length).trim()
    : stem;
}

function summary(facts: ProductFacts | undefined) {
  const variants = facts?.variants ?? [];
  const prices = variants.map((v) => v.priceEur).filter((p): p is number => p !== undefined);
  return {
    code: variants.length === 1 ? (variants[0]!.code ?? null) : null,
    priceEur: prices.length ? Math.min(...prices) : null,
    setPriceEur: facts?.setPriceEur ?? null,
    set: facts?.set ?? null,
    variantCount: variants.length,
  };
}

export function listCatalogCategories(ctx: Context) {
  authorize(ctx, "products.view");
  // Sofas and doors come from the database (ADR-028, ADR-030), no longer from the prototype.
  return CATEGORIES.filter((c) => c.key !== "sofa" && c.key !== "door")
    .map((c) => {
      const groups = productGroups(ctx, c);
      return {
        key: c.key,
        label: c.label,
        products: groups.length,
        coverAssetId: groups[0]?.coverId ?? null,
      };
    })
    .filter((c) => c.products > 0);
}

function categoryOf(categoryKey: string) {
  const cat = CATEGORIES.find((c) => c.key === categoryKey);
  if (!cat) throw new NotFoundError();
  return cat;
}

function card(g: Group): ProductCard {
  return {
    slug: slugOf(g.folder),
    name: nameOf(g.folder),
    coverAssetId: g.coverId,
    photos: g.photos,
    ...summary(FACTS[g.folder]),
  };
}

export function listCatalogCategory(ctx: Context, categoryKey: string) {
  authorize(ctx, "products.view");
  const cat = categoryOf(categoryKey);
  const products = productGroups(ctx, cat).map(card);
  return { key: cat.key, label: cat.label, products };
}

export function getCatalogProduct(ctx: Context, categoryKey: string, slug: string) {
  authorize(ctx, "products.view");
  const cat = categoryOf(categoryKey);
  const groups = productGroups(ctx, cat);
  const group = groups.find((g) => slugOf(g.folder) === slug);
  if (!group) throw new NotFoundError();
  const facts = FACTS[group.folder] ?? null;
  const photoIds = group.photoFolder
    ? galleryIds(ctx, group.photoFolder, true)
    : listFolderAssetIds(ctx.db, group.folder, hiddenFor(ctx));
  const byName = folderAssetsByFileName(ctx.db, group.photoFolder ?? group.folder, hiddenFor(ctx));
  const chairPhotos = facts?.chairPhotos;
  const chairModels = folderAssetsByFileName(ctx.db, "Karriget", hiddenFor(ctx));
  return {
    category: { key: cat.key, label: cat.label },
    name: nameOf(group.folder),
    photoIds,
    // Each piece's own photo, named after it ("Dollapi.jpeg", "Bed.jpeg"): shown when it is chosen.
    variantPhotoIds: piecePhotos(
      ctx,
      group.photoFolder ?? group.folder,
      photoIds,
      facts?.variants ?? [],
    ),
    spins: resolveSpins(ctx, facts?.spins ?? []),
    // Dining: every chair of the pricelist; its photo with this table when one exists.
    chairs: chairPhotos
      ? DINING_CHAIRS.map((c) => ({
          ...c,
          photoId: byName.get(chairPhotos[c.name] ?? "") ?? null,
          // Cut-out of the chair model (Showroom/Karriget/<name>.png, from Desktop/CHAIRS).
          modelId: chairModels.get(`${c.name}.png`) ?? null,
        }))
      : [],
    upholstery: UPHOLSTERY_CATEGORIES.includes(cat.key) ? resolveUpholstery(ctx) : [],
    facts,
    related: groups
      .filter((g) => g !== group)
      .slice(0, 4)
      .map(card),
  };
}

function piecePhotos(
  ctx: Context,
  folder: string,
  photoIds: number[],
  variants: { label: Bilingual }[],
): (number | null)[] {
  const files = [...folderAssetsByFileName(ctx.db, folder, hiddenFor(ctx))]
    .filter(([, id]) => photoIds.includes(id))
    .map(([file, id]) => ({
      stem: file
        .replace(/\.[^.]+$/, "")
        .trim()
        .toLowerCase(),
      id,
    }));
  return variants.map((v) => {
    // Spaces ignored: "nightstand" = "Night stands".
    const labels = [v.label.sq, v.label.en].map((l) => l.toLowerCase().replace(/\s+/g, ""));
    // "Drawer and Wardrobe.jpeg" shows two pieces: each name in it counts.
    const names = (stem: string) => stem.split(/\s+(?:and|dhe)\s+|\s*[,&+]\s*/);
    return (
      files.find((f) =>
        names(f.stem)
          .map((n) => n.replace(/\s+/g, ""))
          .some((n) => n.length >= 3 && labels.some((l) => l.includes(n))),
      )?.id ?? null
    );
  });
}
