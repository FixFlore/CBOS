CREATE TABLE `company_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`data_json` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "company_settings_single_row" CHECK("company_settings"."id" = 1)
);
