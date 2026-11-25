import { KITCHEN_VIEWS, type KitchenView } from "@/lib/shared/kitchen-options";
import type { Context } from "../context";
import { authorize } from "../auth/permissions";
import { folderAssetsByFileName } from "../repositories/media";
import { hiddenFor } from "./prototype-catalog";

// Kitchen designs for the 3D configurator (catalogue only, owner 2026-11-25; options in
// lib/shared/kitchen-options.ts). Renders: Desktop\3D Test\Kitchen (configurator.py), copied
// byte-for-byte into the showroom folder below and ingested like any photo (ADR-025).
// ponytail: one fixed list; a table when the designers start adding kitchens themselves.
export const KITCHEN_DESIGNS = [
  // slug = the kitchen's catalog product (catalog/kitchen/<slug>); renders of the showroom kitchen Nero.
  { slug: "nero", name: "Nero", folder: "Kuzhina 3D/Showroom" },
] as const;

export type KitchenViewLayers = { bg: number; layers: Record<string, number> };

/** One view's files: bg.png plus "<group>_<id>.png" layers. */
export function kitchenViewLayers(files: Map<string, number>): KitchenViewLayers | null {
  const bg = files.get("bg.png");
  if (bg === undefined) return null;
  const layers: Record<string, number> = {};
  for (const [file, id] of files)
    if (file.endsWith(".png") && file !== "bg.png") layers[file.slice(0, -4)] = id;
  return { bg, layers };
}

function designViews(ctx: Context, folder: string) {
  const views: Partial<Record<KitchenView, KitchenViewLayers>> = {};
  for (const v of KITCHEN_VIEWS) {
    const layers = kitchenViewLayers(
      folderAssetsByFileName(ctx.db, `${folder}/3D/${v}`, hiddenFor(ctx)),
    );
    if (layers) views[v] = layers;
  }
  return views;
}

/** Designs that have at least one rendered view (for the catalog link). */
export function listKitchenDesigns(ctx: Context) {
  authorize(ctx, "products.view");
  return KITCHEN_DESIGNS.map((d) => ({
    slug: d.slug,
    name: d.name,
    views: designViews(ctx, d.folder),
  }))
    .filter((d) => Object.keys(d.views).length > 0)
    .map((d) => ({
      slug: d.slug,
      name: d.name,
      coverAssetId: (d.views.island ?? Object.values(d.views)[0])!.bg,
    }));
}

/** The 3D configurator of a kitchen product, or null when it has none. */
export function findKitchenDesign(ctx: Context, slug: string) {
  authorize(ctx, "products.view");
  const d = KITCHEN_DESIGNS.find((x) => x.slug === slug);
  if (!d) return null;
  const views = designViews(ctx, d.folder);
  return Object.keys(views).length ? { slug: d.slug, name: d.name, views } : null;
}
