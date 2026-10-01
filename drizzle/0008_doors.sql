CREATE TABLE `option_prices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`price_list_id` integer NOT NULL,
	`option_value_id` integer NOT NULL,
	`amount_minor` integer NOT NULL,
	`valid_from` text NOT NULL,
	`source_ref` text NOT NULL,
	`created_by` integer,
	`created_at` text NOT NULL,
	FOREIGN KEY (`price_list_id`) REFERENCES `price_lists`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`option_value_id`) REFERENCES `option_values`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "option_prices_amount_check" CHECK("option_prices"."amount_minor" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `option_prices_unique` ON `option_prices` (`price_list_id`,`option_value_id`,`valid_from`);--> statement-breakpoint
CREATE TABLE `option_values` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category` text NOT NULL,
	`option_group` text NOT NULL,
	`code` text,
	`label_sq` text NOT NULL,
	`label_en` text NOT NULL,
	`photo_folder` text,
	`position` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`source_ref` text NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT "option_values_group_check" CHECK("option_values"."option_group" IN ('handle','hinge')),
	CONSTRAINT "option_values_status_check" CHECK("option_values"."status" IN ('active','discontinued','archived'))
);
--> statement-breakpoint
CREATE INDEX `option_values_idx` ON `option_values` (`category`,`option_group`,`position`);--> statement-breakpoint
CREATE TABLE `product_option_defaults` (
	`product_id` integer NOT NULL,
	`option_group` text NOT NULL,
	`option_value_id` integer NOT NULL,
	PRIMARY KEY(`product_id`, `option_group`),
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`option_value_id`) REFERENCES `option_values`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_products` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`photo_folder` text,
	`leather_only` integer DEFAULT false NOT NULL,
	`details_json` text DEFAULT '[]' NOT NULL,
	`notes_json` text DEFAULT '[]' NOT NULL,
	`source_ref` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "products_category_check" CHECK("__new_products"."category" IN ('sofa','door')),
	CONSTRAINT "products_kind_check" CHECK("__new_products"."kind" IN ('sofa','corner','door')),
	CONSTRAINT "products_status_check" CHECK("__new_products"."status" IN ('active','discontinued','archived'))
);
--> statement-breakpoint
INSERT INTO `__new_products`("id", "category", "kind", "name", "status", "photo_folder", "leather_only", "details_json", "notes_json", "source_ref", "version", "created_at", "updated_at") SELECT "id", "category", "kind", "name", "status", "photo_folder", "leather_only", "details_json", "notes_json", "source_ref", "version", "created_at", "updated_at" FROM `products`;--> statement-breakpoint
DROP TABLE `products`;--> statement-breakpoint
ALTER TABLE `__new_products` RENAME TO `products`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`category`,`status`);--> statement-breakpoint
ALTER TABLE `offer_lines` ADD `options_json` text;