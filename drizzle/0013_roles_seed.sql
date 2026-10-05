-- Roles, permissions, showrooms (ADR-031, owner decisions 2026-10-05).
-- IMPORTANT: triggers are listed in src/server/db/invariants.ts — table rebuilds drop triggers.

-- 0011 rebuilt `users`; the rebuild dropped this trigger: restore it.
CREATE TRIGGER `users_no_delete` BEFORE DELETE ON `users`
BEGIN SELECT RAISE(ABORT, 'users are never deleted; disable them instead'); END;
--> statement-breakpoint
CREATE TRIGGER `showrooms_no_delete` BEFORE DELETE ON `showrooms`
BEGIN SELECT RAISE(ABORT, 'showrooms are never deleted; deactivate them instead'); END;
--> statement-breakpoint
CREATE TRIGGER `roles_no_delete` BEFORE DELETE ON `roles`
BEGIN SELECT RAISE(ABORT, 'roles are never deleted'); END;
--> statement-breakpoint

INSERT INTO `showrooms` (`name`, `address`, `created_at`, `updated_at`) VALUES
  ('Prishtina', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Vushtrri', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
--> statement-breakpoint

INSERT INTO `roles` (`key`, `name_sq`, `name_en`, `all_permissions`, `scoped`, `locked`, `position`, `created_at`) VALUES
  ('owner', 'Pronar', 'Owner', 1, 0, 1, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('showroom_manager', 'Menaxher i sallonit', 'Showroom manager', 0, 1, 0, 2, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('sales', 'Shitje', 'Sales team', 0, 1, 0, 3, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('system_admin', 'Administrator i sistemit', 'System admin', 0, 0, 0, 4, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
--> statement-breakpoint

-- Showroom manager: their showrooms' customers, offers, sales users and audit; catalog read.
INSERT INTO `role_permissions` (`role_key`, `permission`, `scope`) VALUES
  ('showroom_manager', 'products.view', 'all'),
  ('showroom_manager', 'products.prices.view', 'all'),
  ('showroom_manager', 'media.view', 'all'),
  ('showroom_manager', 'customers.view', 'showroom'),
  ('showroom_manager', 'customers.create', 'showroom'),
  ('showroom_manager', 'customers.edit', 'showroom'),
  ('showroom_manager', 'offers.view', 'showroom'),
  ('showroom_manager', 'offers.create', 'showroom'),
  ('showroom_manager', 'offers.edit', 'showroom'),
  ('showroom_manager', 'offers.discard', 'showroom'),
  ('showroom_manager', 'users.view', 'showroom'),
  ('showroom_manager', 'users.create', 'showroom'),
  ('showroom_manager', 'users.edit', 'showroom'),
  ('showroom_manager', 'users.disable', 'showroom'),
  ('showroom_manager', 'showroom.view', 'showroom'),
  ('showroom_manager', 'audit.view', 'showroom'),
-- Sales team: sees everything of their showroom (owner, 2026-10-05), edits only their own.
  ('sales', 'products.view', 'all'),
  ('sales', 'products.prices.view', 'all'),
  ('sales', 'media.view', 'all'),
  ('sales', 'customers.view', 'showroom'),
  ('sales', 'customers.create', 'showroom'),
  ('sales', 'customers.edit', 'own'),
  ('sales', 'offers.view', 'showroom'),
  ('sales', 'offers.create', 'showroom'),
  ('sales', 'offers.edit', 'own'),
  ('sales', 'offers.discard', 'own'),
  ('sales', 'showroom.view', 'showroom'),
  ('sales', 'audit.view', 'own');
-- System admin: no business permissions (ADR-031). Owner: all permissions (all_permissions = 1).
--> statement-breakpoint

-- Existing data belongs to Prishtina (owner may move it in Settings).
INSERT INTO `user_showrooms` (`user_id`, `showroom_id`)
  SELECT `id`, (SELECT `id` FROM `showrooms` WHERE `name` = 'Prishtina') FROM `users` WHERE `role` <> 'owner';
--> statement-breakpoint
UPDATE `clients` SET `showroom_id` = (SELECT `id` FROM `showrooms` WHERE `name` = 'Prishtina') WHERE `showroom_id` IS NULL;
--> statement-breakpoint
UPDATE `offers` SET `showroom_id` = (SELECT `id` FROM `showrooms` WHERE `name` = 'Prishtina') WHERE `showroom_id` IS NULL;
