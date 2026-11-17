import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { users } from "./auth";
import { mediaAssets } from "./media";

// Catalog & pricing, Phase 2 — sofas first (ADR-028). docs/database.md § Catalog / Pricing.
// Variants are folded into `sellables` (kind = 'variant', with dimensions) until a category needs
// more variant-only columns; sets are sellables of kind 'bundle' with `bundle_components`.

export const PRODUCT_CATEGORIES = ["sofa", "door"] as const;
// "handle": a door handle sold as its own offer line (owner, 2026-10-30; ADR-030 amendment).
export const PRODUCT_KINDS = ["sofa", "corner", "door", "handle"] as const;
export const OPTION_GROUPS = ["handle", "hinge"] as const;
export const CATALOG_STATUSES = ["active", "discontinued", "archived"] as const;
export const SELLABLE_KINDS = ["variant", "bundle"] as const;
export const UNIT_CODES = ["piece", "set"] as const;

export const products = sqliteTable(
  "products",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    category: text("category", { enum: PRODUCT_CATEGORIES }).notNull(),
    kind: text("kind", { enum: PRODUCT_KINDS }).notNull(),
    // Model name as used by Ciao Berto; never translated, not unique (ADR-021).
    name: text("name").notNull(),
    status: text("status", { enum: CATALOG_STATUSES }).notNull().default("active"),
    // Image-library folder with this model's photos (media_sources.folder_hint), e.g. "Sofa/Astana Sofa".
    photoFolder: text("photo_folder"),
    // Cover chosen by the owner (catalog tile + first photo); NULL = automatic (first photo).
    coverAssetId: integer("cover_asset_id").references(() => mediaAssets.id, {
      onDelete: "restrict",
    }),
    // Sold only in leather (owner): the list price IS the leather price — no 2 × rule (ADR-028).
    leatherOnly: integer("leather_only", { mode: "boolean" }).notNull().default(false),
    // Bilingual fact bullets and staff notes: JSON [{ sq, en }], validated by Zod on read/write.
    detailsJson: text("details_json").notNull().default("[]"),
    // Doors (ADR-030): what kind of door it is — lib/shared/door-pricing.ts DoorSpec; NULL = a
    // plain single solid door.
    doorSpecJson: text("door_spec_json"),
    notesJson: text("notes_json").notNull().default("[]"),
    sourceRef: text("source_ref").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    check("products_category_check", sql`${t.category} IN ('sofa','door')`),
    check("products_kind_check", sql`${t.kind} IN ('sofa','corner','door','handle')`),
    check("products_status_check", sql`${t.status} IN ('active','discontinued','archived')`),
    index("products_category_idx").on(t.category, t.status),
  ],
);

export const sellables = sqliteTable(
  "sellables",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    kind: text("kind", { enum: SELLABLE_KINDS }).notNull(),
    labelSq: text("label_sq").notNull(),
    labelEn: text("label_en").notNull(),
    // Exactly as printed; nullable and NOT unique (ADR-021). Search uses the normalized copy.
    sourceCode: text("source_code"),
    sourceCodeSearch: text("source_code_search"),
    unitCode: text("unit_code", { enum: UNIT_CODES }).notNull(),
    position: integer("position").notNull(),
    // Variants only. Structured only where the axes are confirmed (owner, 2026-09-30 for sofas);
    // otherwise the printed text (e.g. corner "290x290").
    widthMm: integer("width_mm"),
    depthMm: integer("depth_mm"),
    heightMm: integer("height_mm"),
    dimensionsText: text("dimensions_text"),
    status: text("status", { enum: CATALOG_STATUSES }).notNull().default("active"),
    sourceRef: text("source_ref").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    check("sellables_kind_check", sql`${t.kind} IN ('variant','bundle')`),
    check("sellables_unit_check", sql`${t.unitCode} IN ('piece','set')`),
    check("sellables_status_check", sql`${t.status} IN ('active','discontinued','archived')`),
    check(
      "sellables_dims_check",
      sql`(${t.kind} = 'variant' OR (${t.widthMm} IS NULL AND ${t.depthMm} IS NULL AND ${t.heightMm} IS NULL))
        AND coalesce(${t.widthMm}, 1) > 0 AND coalesce(${t.depthMm}, 1) > 0 AND coalesce(${t.heightMm}, 1) > 0`,
    ),
    index("sellables_product_idx").on(t.productId, t.position),
    index("sellables_code_idx").on(t.sourceCodeSearch),
  ],
);

export const bundleComponents = sqliteTable(
  "bundle_components",
  {
    bundleId: integer("bundle_id")
      .notNull()
      .references(() => sellables.id, { onDelete: "restrict" }),
    componentId: integer("component_id")
      .notNull()
      .references(() => sellables.id, { onDelete: "restrict" }),
    // Thousandths (ADR-022): 3+3+1 = 3-seat × 2000 + armchair × 1000.
    qtyMilli: integer("qty_milli").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.bundleId, t.componentId] }),
    check("bundle_components_qty_check", sql`${t.qtyMilli} > 0`),
    check("bundle_components_not_self", sql`${t.bundleId} <> ${t.componentId}`),
  ],
);

export const priceLists = sqliteTable(
  "price_lists",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    key: text("key").notNull().unique(),
    currency: text("currency").notNull(),
    taxMode: text("tax_mode", { enum: ["gross", "net"] }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [check("price_lists_tax_mode_check", sql`${t.taxMode} IN ('gross','net')`)],
);

export const priceListItems = sqliteTable(
  "price_list_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    priceListId: integer("price_list_id")
      .notNull()
      .references(() => priceLists.id, { onDelete: "restrict" }),
    sellableId: integer("sellable_id")
      .notNull()
      .references(() => sellables.id, { onDelete: "restrict" }),
    // Minor units in the list's currency (ADR-010). Price with FABRIC; leather is derived (ADR-028).
    amountMinor: integer("amount_minor").notNull(),
    validFrom: text("valid_from").notNull(),
    sourceRef: text("source_ref").notNull(),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "restrict" }),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    check("price_list_items_amount_check", sql`${t.amountMinor} >= 0`),
    uniqueIndex("price_list_items_unique").on(t.priceListId, t.sellableId, t.validFrom),
  ],
);

// ---- options (doors: handles and hinges; ADR-030) ----------------------------------------------
// Every door has a standard handle and standard hinges included in its price; another value adds
// its own full price (owner, 2026-10-01). Values are shared by every door of the category.

export const optionValues = sqliteTable(
  "option_values",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    category: text("category", { enum: PRODUCT_CATEGORIES }).notNull(),
    group: text("option_group", { enum: OPTION_GROUPS }).notNull(),
    // Exactly as printed in the catalog ("001", "H12"); not unique (ADR-021).
    code: text("code"),
    labelSq: text("label_sq").notNull(),
    labelEn: text("label_en").notNull(),
    photoFolder: text("photo_folder"),
    position: integer("position").notNull(),
    status: text("status", { enum: CATALOG_STATUSES }).notNull().default("active"),
    sourceRef: text("source_ref").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    check("option_values_group_check", sql`${t.group} IN ('handle','hinge')`),
    check("option_values_status_check", sql`${t.status} IN ('active','discontinued','archived')`),
    index("option_values_idx").on(t.category, t.group, t.position),
  ],
);

/** Dated option prices per list — append-only like price_list_items (database.md invariant 3). */
export const optionPrices = sqliteTable(
  "option_prices",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    priceListId: integer("price_list_id")
      .notNull()
      .references(() => priceLists.id, { onDelete: "restrict" }),
    optionValueId: integer("option_value_id")
      .notNull()
      .references(() => optionValues.id, { onDelete: "restrict" }),
    amountMinor: integer("amount_minor").notNull(),
    validFrom: text("valid_from").notNull(),
    sourceRef: text("source_ref").notNull(),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "restrict" }),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    check("option_prices_amount_check", sql`${t.amountMinor} >= 0`),
    uniqueIndex("option_prices_unique").on(t.priceListId, t.optionValueId, t.validFrom),
  ],
);

/** The standard value of each option group per product (included in the product's price). */
export const productOptionDefaults = sqliteTable(
  "product_option_defaults",
  {
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    group: text("option_group", { enum: OPTION_GROUPS }).notNull(),
    optionValueId: integer("option_value_id")
      .notNull()
      .references(() => optionValues.id, { onDelete: "restrict" }),
  },
  (t) => [primaryKey({ columns: [t.productId, t.group] })],
);
