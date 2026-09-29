CREATE TABLE `media_asset_tags` (
	`asset_id` integer NOT NULL,
	`tag` text NOT NULL,
	`added_by` integer NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`asset_id`, `tag`),
	FOREIGN KEY (`asset_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`added_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "media_asset_tags_tag_check" CHECK("media_asset_tags"."tag" = lower(trim("media_asset_tags"."tag")) AND length("media_asset_tags"."tag") BETWEEN 1 AND 40)
);
--> statement-breakpoint
CREATE INDEX `media_asset_tags_tag_idx` ON `media_asset_tags` (`tag`);