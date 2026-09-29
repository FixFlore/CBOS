CREATE TABLE `login_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`ip` text NOT NULL,
	`succeeded` integer NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `login_attempts_email_idx` ON `login_attempts` (`email`,`created_at`);--> statement-breakpoint
CREATE INDEX `login_attempts_ip_idx` ON `login_attempts` (`ip`,`created_at`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`token_hash` text NOT NULL,
	`user_id` integer NOT NULL,
	`created_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_hash_unique` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "users_role_check" CHECK("users"."role" IN ('owner','sales')),
	CONSTRAINT "users_email_lower_check" CHECK("users"."email" = lower("users"."email"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text,
	`changes_json` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `audit_log_entity_idx` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE INDEX `audit_log_created_idx` ON `audit_log` (`created_at`);--> statement-breakpoint
CREATE TABLE `media_assets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sha256` text NOT NULL,
	`byte_size` integer NOT NULL,
	`mime` text NOT NULL,
	`format` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`color_space` text,
	`channels` integer,
	`has_alpha` integer NOT NULL,
	`orientation` integer,
	`metadata_json` text NOT NULL,
	`has_location` integer NOT NULL,
	`captured_at` text,
	`dhash` text NOT NULL,
	`storage_mode` text NOT NULL,
	`managed_path` text,
	`usage_status` text DEFAULT 'unknown' NOT NULL,
	`review_status` text DEFAULT 'new' NOT NULL,
	`title` text,
	`derived_from_asset_id` integer,
	`derivation_json` text,
	`derivation_status` text,
	`first_batch_id` integer,
	`archived_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`derived_from_asset_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`first_batch_id`) REFERENCES `media_ingest_batches`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "media_assets_storage_check" CHECK("media_assets"."storage_mode" IN ('referenced','managed')),
	CONSTRAINT "media_assets_managed_path_check" CHECK(("media_assets"."storage_mode" = 'managed') = ("media_assets"."managed_path" IS NOT NULL)),
	CONSTRAINT "media_assets_usage_check" CHECK("media_assets"."usage_status" IN ('unknown','post_ready','needs_work','do_not_use')),
	CONSTRAINT "media_assets_review_check" CHECK("media_assets"."review_status" IN ('new','reviewed')),
	CONSTRAINT "media_assets_derivation_check" CHECK("media_assets"."derivation_status" IS NULL OR "media_assets"."derivation_status" IN ('proposed','accepted','rejected')),
	CONSTRAINT "media_assets_dhash_check" CHECK(length("media_assets"."dhash") = 16)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_assets_sha256_unique` ON `media_assets` (`sha256`);--> statement-breakpoint
CREATE INDEX `media_assets_review_idx` ON `media_assets` (`review_status`);--> statement-breakpoint
CREATE INDEX `media_assets_usage_idx` ON `media_assets` (`usage_status`);--> statement-breakpoint
CREATE TABLE `media_duplicate_candidates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`asset_a_id` integer NOT NULL,
	`asset_b_id` integer NOT NULL,
	`method` text NOT NULL,
	`distance` integer NOT NULL,
	`decision` text DEFAULT 'pending' NOT NULL,
	`decided_by` integer,
	`decided_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`asset_a_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`asset_b_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`decided_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "media_dup_order_check" CHECK("media_duplicate_candidates"."asset_a_id" < "media_duplicate_candidates"."asset_b_id"),
	CONSTRAINT "media_dup_decision_check" CHECK("media_duplicate_candidates"."decision" IN ('pending','same','keep_both','prefer_a','prefer_b'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_dup_pair_uq` ON `media_duplicate_candidates` (`asset_a_id`,`asset_b_id`,`method`);--> statement-breakpoint
CREATE INDEX `media_dup_decision_idx` ON `media_duplicate_candidates` (`decision`);--> statement-breakpoint
CREATE TABLE `media_ingest_batches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`root_path` text NOT NULL,
	`mode` text NOT NULL,
	`status` text NOT NULL,
	`requested_by` integer NOT NULL,
	`started_at` text NOT NULL,
	`finished_at` text,
	`files_seen` integer DEFAULT 0 NOT NULL,
	`assets_new` integer DEFAULT 0 NOT NULL,
	`sources_new` integer DEFAULT 0 NOT NULL,
	`exact_duplicates` integer DEFAULT 0 NOT NULL,
	`unchanged_skipped` integer DEFAULT 0 NOT NULL,
	`sources_changed` integer DEFAULT 0 NOT NULL,
	`sources_missing` integer DEFAULT 0 NOT NULL,
	`rejected` integer DEFAULT 0 NOT NULL,
	`near_duplicate_candidates` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`requested_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "media_batches_mode_check" CHECK("media_ingest_batches"."mode" IN ('reference','copy')),
	CONSTRAINT "media_batches_status_check" CHECK("media_ingest_batches"."status" IN ('running','completed','failed','interrupted'))
);
--> statement-breakpoint
CREATE TABLE `media_ingest_rejections` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`batch_id` integer NOT NULL,
	`source_path` text NOT NULL,
	`reason` text NOT NULL,
	`detail` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`batch_id`) REFERENCES `media_ingest_batches`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `media_rejections_batch_idx` ON `media_ingest_rejections` (`batch_id`);--> statement-breakpoint
CREATE TABLE `media_links` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`asset_id` integer NOT NULL,
	`target_type` text NOT NULL,
	`target_id` integer NOT NULL,
	`role` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`linked_by` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`linked_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_links_uq` ON `media_links` (`asset_id`,`target_type`,`target_id`,`role`);--> statement-breakpoint
CREATE INDEX `media_links_target_idx` ON `media_links` (`target_type`,`target_id`);--> statement-breakpoint
CREATE TABLE `media_renditions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`asset_id` integer NOT NULL,
	`kind` text NOT NULL,
	`path` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`byte_size` integer NOT NULL,
	`format` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "media_renditions_kind_check" CHECK("media_renditions"."kind" IN ('thumb','preview'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_renditions_asset_kind_uq` ON `media_renditions` (`asset_id`,`kind`);--> statement-breakpoint
CREATE TABLE `media_review_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`asset_id` integer,
	`candidate_id` integer,
	`event` text NOT NULL,
	`user_id` integer NOT NULL,
	`data_json` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`candidate_id`) REFERENCES `media_duplicate_candidates`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `media_review_events_asset_idx` ON `media_review_events` (`asset_id`);--> statement-breakpoint
CREATE TABLE `media_sources` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`asset_id` integer NOT NULL,
	`batch_id` integer NOT NULL,
	`source_path` text NOT NULL,
	`file_name` text NOT NULL,
	`folder_hint` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`mtime_ms` integer NOT NULL,
	`status` text DEFAULT 'present' NOT NULL,
	`first_seen_at` text NOT NULL,
	`last_verified_at` text NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`batch_id`) REFERENCES `media_ingest_batches`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "media_sources_status_check" CHECK("media_sources"."status" IN ('present','missing','changed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_sources_path_asset_uq` ON `media_sources` (`source_path`,`asset_id`);--> statement-breakpoint
CREATE INDEX `media_sources_asset_idx` ON `media_sources` (`asset_id`);--> statement-breakpoint
CREATE INDEX `media_sources_path_idx` ON `media_sources` (`source_path`);