CREATE TABLE `clients` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`phone` text,
	`email` text,
	`address` text,
	`building` text,
	`floor` text,
	`vat_number` text,
	`anonymized_at` text,
	`created_by` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "clients_type_check" CHECK("clients"."type" IN ('individual','company'))
);
--> statement-breakpoint
CREATE TABLE `offer_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`offer_id` integer NOT NULL,
	`revision_id` integer,
	`event` text NOT NULL,
	`user_id` integer NOT NULL,
	`data_json` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`revision_id`) REFERENCES `offer_revisions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `offer_events_offer_idx` ON `offer_events` (`offer_id`);--> statement-breakpoint
CREATE TABLE `offer_lines` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`revision_id` integer NOT NULL,
	`position` integer NOT NULL,
	`kind` text NOT NULL,
	`sellable_id` integer,
	`price_source_id` integer,
	`group_label` text,
	`display_code` text,
	`name` text NOT NULL,
	`description` text,
	`material` text,
	`material_text` text,
	`dimensions_text` text,
	`components_json` text,
	`unit_code` text NOT NULL,
	`qty_milli` integer NOT NULL,
	`unit_price_minor` integer NOT NULL,
	`discount_bp` integer DEFAULT 0 NOT NULL,
	`gross_minor` integer NOT NULL,
	`discount_minor` integer NOT NULL,
	`net_minor` integer NOT NULL,
	FOREIGN KEY (`revision_id`) REFERENCES `offer_revisions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`sellable_id`) REFERENCES `sellables`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`price_source_id`) REFERENCES `price_list_items`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "offer_lines_kind_check" CHECK("offer_lines"."kind" IN ('variant','bundle','custom')),
	CONSTRAINT "offer_lines_custom_check" CHECK(("offer_lines"."kind" = 'custom') = ("offer_lines"."sellable_id" IS NULL)),
	CONSTRAINT "offer_lines_qty_check" CHECK("offer_lines"."qty_milli" > 0 AND "offer_lines"."qty_milli" <= 1000000000 AND "offer_lines"."qty_milli" % 1000 = 0),
	CONSTRAINT "offer_lines_money_check" CHECK("offer_lines"."unit_price_minor" >= 0 AND "offer_lines"."discount_bp" BETWEEN 0 AND 10000
        AND "offer_lines"."net_minor" = "offer_lines"."gross_minor" - "offer_lines"."discount_minor" AND "offer_lines"."net_minor" >= 0)
);
--> statement-breakpoint
CREATE INDEX `offer_lines_revision_idx` ON `offer_lines` (`revision_id`,`position`);--> statement-breakpoint
CREATE TABLE `offer_revisions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`offer_id` integer NOT NULL,
	`revision_no` integer NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`locale` text DEFAULT 'sq' NOT NULL,
	`designer` text,
	`delivery_text` text,
	`notes` text,
	`extra_discount_minor` integer DEFAULT 0 NOT NULL,
	`vat_rate_bp` integer NOT NULL,
	`advance_bp` integer NOT NULL,
	`valid_days` integer NOT NULL,
	`created_by` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "offer_revisions_status_check" CHECK("offer_revisions"."status" IN ('draft','discarded')),
	CONSTRAINT "offer_revisions_extra_check" CHECK("offer_revisions"."extra_discount_minor" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `offer_revisions_no_unique` ON `offer_revisions` (`offer_id`,`revision_no`);--> statement-breakpoint
CREATE UNIQUE INDEX `offer_revisions_one_draft` ON `offer_revisions` (`offer_id`) WHERE "offer_revisions"."status" = 'draft';--> statement-breakpoint
CREATE TABLE `offers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`number` text,
	`client_id` integer NOT NULL,
	`salesperson_id` integer NOT NULL,
	`kind` text NOT NULL,
	`currency` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`salesperson_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "offers_kind_check" CHECK("offers"."kind" IN ('domestic','export'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `offers_number_unique` ON `offers` (`number`);--> statement-breakpoint
CREATE INDEX `offers_salesperson_idx` ON `offers` (`salesperson_id`);