CREATE TABLE `bundle_components` (
	`bundle_id` integer NOT NULL,
	`component_id` integer NOT NULL,
	`qty_milli` integer NOT NULL,
	PRIMARY KEY(`bundle_id`, `component_id`),
	FOREIGN KEY (`bundle_id`) REFERENCES `sellables`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`component_id`) REFERENCES `sellables`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "bundle_components_qty_check" CHECK("bundle_components"."qty_milli" > 0),
	CONSTRAINT "bundle_components_not_self" CHECK("bundle_components"."bundle_id" <> "bundle_components"."component_id")
);
--> statement-breakpoint
CREATE TABLE `price_list_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`price_list_id` integer NOT NULL,
	`sellable_id` integer NOT NULL,
	`amount_minor` integer NOT NULL,
	`valid_from` text NOT NULL,
	`source_ref` text NOT NULL,
	`created_by` integer,
	`created_at` text NOT NULL,
	FOREIGN KEY (`price_list_id`) REFERENCES `price_lists`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`sellable_id`) REFERENCES `sellables`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "price_list_items_amount_check" CHECK("price_list_items"."amount_minor" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `price_list_items_unique` ON `price_list_items` (`price_list_id`,`sellable_id`,`valid_from`);--> statement-breakpoint
CREATE TABLE `price_lists` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text NOT NULL,
	`currency` text NOT NULL,
	`tax_mode` text NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT "price_lists_tax_mode_check" CHECK("price_lists"."tax_mode" IN ('gross','net'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `price_lists_key_unique` ON `price_lists` (`key`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`photo_folder` text,
	`details_json` text DEFAULT '[]' NOT NULL,
	`notes_json` text DEFAULT '[]' NOT NULL,
	`source_ref` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "products_category_check" CHECK("products"."category" IN ('sofa')),
	CONSTRAINT "products_kind_check" CHECK("products"."kind" IN ('sofa','corner')),
	CONSTRAINT "products_status_check" CHECK("products"."status" IN ('active','discontinued','archived'))
);
--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`category`,`status`);--> statement-breakpoint
CREATE TABLE `sellables` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`kind` text NOT NULL,
	`label_sq` text NOT NULL,
	`label_en` text NOT NULL,
	`source_code` text,
	`source_code_search` text,
	`unit_code` text NOT NULL,
	`position` integer NOT NULL,
	`width_mm` integer,
	`depth_mm` integer,
	`height_mm` integer,
	`dimensions_text` text,
	`status` text DEFAULT 'active' NOT NULL,
	`source_ref` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "sellables_kind_check" CHECK("sellables"."kind" IN ('variant','bundle')),
	CONSTRAINT "sellables_unit_check" CHECK("sellables"."unit_code" IN ('piece','set')),
	CONSTRAINT "sellables_status_check" CHECK("sellables"."status" IN ('active','discontinued','archived')),
	CONSTRAINT "sellables_dims_check" CHECK(("sellables"."kind" = 'variant' OR ("sellables"."width_mm" IS NULL AND "sellables"."depth_mm" IS NULL AND "sellables"."height_mm" IS NULL))
        AND coalesce("sellables"."width_mm", 1) > 0 AND coalesce("sellables"."depth_mm", 1) > 0 AND coalesce("sellables"."height_mm", 1) > 0)
);
--> statement-breakpoint
CREATE INDEX `sellables_product_idx` ON `sellables` (`product_id`,`position`);--> statement-breakpoint
CREATE INDEX `sellables_code_idx` ON `sellables` (`source_code_search`);