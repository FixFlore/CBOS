PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_products` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`photo_folder` text,
	`cover_asset_id` integer,
	`leather_only` integer DEFAULT false NOT NULL,
	`details_json` text DEFAULT '[]' NOT NULL,
	`door_spec_json` text,
	`notes_json` text DEFAULT '[]' NOT NULL,
	`source_ref` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`cover_asset_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "products_category_check" CHECK("__new_products"."category" IN ('sofa','door')),
	CONSTRAINT "products_kind_check" CHECK("__new_products"."kind" IN ('sofa','corner','door','handle')),
	CONSTRAINT "products_status_check" CHECK("__new_products"."status" IN ('active','discontinued','archived'))
);
--> statement-breakpoint
INSERT INTO `__new_products`("id", "category", "kind", "name", "status", "photo_folder", "cover_asset_id", "leather_only", "details_json", "door_spec_json", "notes_json", "source_ref", "version", "created_at", "updated_at") SELECT "id", "category", "kind", "name", "status", "photo_folder", "cover_asset_id", "leather_only", "details_json", "door_spec_json", "notes_json", "source_ref", "version", "created_at", "updated_at" FROM `products`;--> statement-breakpoint
DROP TABLE `products`;--> statement-breakpoint
ALTER TABLE `__new_products` RENAME TO `products`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`category`,`status`);