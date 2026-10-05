CREATE TABLE `role_permissions` (
	`role_key` text NOT NULL,
	`permission` text NOT NULL,
	`scope` text DEFAULT 'all' NOT NULL,
	PRIMARY KEY(`role_key`, `permission`),
	FOREIGN KEY (`role_key`) REFERENCES `roles`(`key`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "role_permissions_scope_check" CHECK("role_permissions"."scope" IN ('all','showroom','own'))
);
--> statement-breakpoint
CREATE TABLE `roles` (
	`key` text PRIMARY KEY NOT NULL,
	`name_sq` text NOT NULL,
	`name_en` text NOT NULL,
	`all_permissions` integer DEFAULT false NOT NULL,
	`scoped` integer DEFAULT false NOT NULL,
	`locked` integer DEFAULT false NOT NULL,
	`position` integer NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `showrooms` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`address` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `user_showrooms` (
	`user_id` integer NOT NULL,
	`showroom_id` integer NOT NULL,
	PRIMARY KEY(`user_id`, `showroom_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`showroom_id`) REFERENCES `showrooms`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`phone` text,
	`last_login_at` text,
	`created_by` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`role`) REFERENCES `roles`(`key`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "users_status_check" CHECK("__new_users"."status" IN ('active','suspended','disabled')),
	CONSTRAINT "users_email_lower_check" CHECK("__new_users"."email" = lower("__new_users"."email"))
);
--> statement-breakpoint
INSERT INTO `__new_users`("id", "name", "email", "password_hash", "role", "status", "active", "phone", "last_login_at", "created_by", "version", "created_at", "updated_at") SELECT "id", "name", "email", "password_hash", "role", CASE WHEN "active" = 1 THEN 'active' ELSE 'disabled' END, "active", NULL, NULL, NULL, "version", "created_at", "updated_at" FROM `users`;--> statement-breakpoint
DROP TABLE `users`;--> statement-breakpoint
ALTER TABLE `__new_users` RENAME TO `users`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
ALTER TABLE `clients` ADD `showroom_id` integer REFERENCES showrooms(id);--> statement-breakpoint
ALTER TABLE `offers` ADD `showroom_id` integer REFERENCES showrooms(id);