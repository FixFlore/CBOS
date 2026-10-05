CREATE TABLE `offer_approvals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`revision_id` integer NOT NULL,
	`content_hash` text NOT NULL,
	`decision` text NOT NULL,
	`note` text,
	`decided_by` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`revision_id`) REFERENCES `offer_revisions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`decided_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "offer_approvals_decision_check" CHECK("offer_approvals"."decision" IN ('approved','rejected'))
);
--> statement-breakpoint
CREATE INDEX `offer_approvals_revision_idx` ON `offer_approvals` (`revision_id`);--> statement-breakpoint
CREATE TABLE `offer_number_counters` (
	`year` integer PRIMARY KEY NOT NULL,
	`last` integer NOT NULL
);
--> statement-breakpoint
-- The offer_lines triggers read offer_revisions; SQLite cannot rename a table they reference
-- while it is rebuilt. They are dropped here and recreated unchanged in 0015.
DROP TRIGGER `offer_lines_insert_draft_only`;--> statement-breakpoint
DROP TRIGGER `offer_lines_update_draft_only`;--> statement-breakpoint
DROP TRIGGER `offer_lines_delete_draft_only`;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_offer_revisions` (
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
	`content_hash` text,
	`valid_until` text,
	`sent_at` text,
	`sent_by` integer,
	`document_json` text,
	`decided_at` text,
	`decided_by` integer,
	`created_by` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`sent_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`decided_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "offer_revisions_status_check" CHECK("__new_offer_revisions"."status" IN ('draft','discarded','sent','accepted','rejected','superseded')),
	CONSTRAINT "offer_revisions_extra_check" CHECK("__new_offer_revisions"."extra_discount_minor" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_offer_revisions`("id", "offer_id", "revision_no", "status", "locale", "designer", "delivery_text", "notes", "extra_discount_minor", "vat_rate_bp", "advance_bp", "valid_days", "content_hash", "valid_until", "sent_at", "sent_by", "document_json", "decided_at", "decided_by", "created_by", "version", "created_at", "updated_at") SELECT "id", "offer_id", "revision_no", "status", "locale", "designer", "delivery_text", "notes", "extra_discount_minor", "vat_rate_bp", "advance_bp", "valid_days", NULL, NULL, NULL, NULL, NULL, NULL, NULL, "created_by", "version", "created_at", "updated_at" FROM `offer_revisions`;--> statement-breakpoint
DROP TABLE `offer_revisions`;--> statement-breakpoint
ALTER TABLE `__new_offer_revisions` RENAME TO `offer_revisions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `offer_revisions_no_unique` ON `offer_revisions` (`offer_id`,`revision_no`);--> statement-breakpoint
CREATE UNIQUE INDEX `offer_revisions_one_draft` ON `offer_revisions` (`offer_id`) WHERE "offer_revisions"."status" = 'draft';