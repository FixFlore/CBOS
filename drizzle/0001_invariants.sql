-- Invariants enforced by the database (docs/database.md § Invariants).
-- IMPORTANT: SQLite table rebuilds drop triggers. src/server/db/invariants.ts lists every trigger
-- below and the migration runner fails if any is missing after migrating.

-- Users are never hard-deleted (history references them); deactivate instead.
CREATE TRIGGER `users_no_delete` BEFORE DELETE ON `users`
BEGIN SELECT RAISE(ABORT, 'users are never deleted; deactivate instead'); END;
--> statement-breakpoint

-- Audit log is append-only.
CREATE TRIGGER `audit_log_no_update` BEFORE UPDATE ON `audit_log`
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `audit_log_no_delete` BEFORE DELETE ON `audit_log`
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
--> statement-breakpoint

-- Media assets: never deleted; content facts immutable (ADR-025).
CREATE TRIGGER `media_assets_no_delete` BEFORE DELETE ON `media_assets`
BEGIN SELECT RAISE(ABORT, 'media assets are never deleted; archive instead'); END;
--> statement-breakpoint
CREATE TRIGGER `media_assets_immutable_facts` BEFORE UPDATE ON `media_assets`
WHEN NEW.sha256 IS NOT OLD.sha256
  OR NEW.byte_size IS NOT OLD.byte_size
  OR NEW.mime IS NOT OLD.mime
  OR NEW.format IS NOT OLD.format
  OR NEW.width IS NOT OLD.width
  OR NEW.height IS NOT OLD.height
  OR NEW.color_space IS NOT OLD.color_space
  OR NEW.channels IS NOT OLD.channels
  OR NEW.has_alpha IS NOT OLD.has_alpha
  OR NEW.orientation IS NOT OLD.orientation
  OR NEW.metadata_json IS NOT OLD.metadata_json
  OR NEW.has_location IS NOT OLD.has_location
  OR NEW.captured_at IS NOT OLD.captured_at
  OR NEW.dhash IS NOT OLD.dhash
  OR NEW.derived_from_asset_id IS NOT OLD.derived_from_asset_id
  OR NEW.derivation_json IS NOT OLD.derivation_json
  OR NEW.first_batch_id IS NOT OLD.first_batch_id
  OR NEW.created_at IS NOT OLD.created_at
BEGIN SELECT RAISE(ABORT, 'media asset content facts are immutable'); END;
--> statement-breakpoint
-- Storage may only be promoted referenced -> managed, and the managed path is write-once.
CREATE TRIGGER `media_assets_storage_promotion_only` BEFORE UPDATE ON `media_assets`
WHEN (OLD.storage_mode = 'managed' AND NEW.storage_mode IS NOT 'managed')
  OR (OLD.managed_path IS NOT NULL AND NEW.managed_path IS NOT OLD.managed_path)
BEGIN SELECT RAISE(ABORT, 'managed originals are write-once'); END;
--> statement-breakpoint

-- Source records: provenance immutable; only status and verification time change; never deleted.
CREATE TRIGGER `media_sources_no_delete` BEFORE DELETE ON `media_sources`
BEGIN SELECT RAISE(ABORT, 'media sources are never deleted'); END;
--> statement-breakpoint
CREATE TRIGGER `media_sources_provenance_immutable` BEFORE UPDATE ON `media_sources`
WHEN NEW.asset_id IS NOT OLD.asset_id
  OR NEW.batch_id IS NOT OLD.batch_id
  OR NEW.source_path IS NOT OLD.source_path
  OR NEW.file_name IS NOT OLD.file_name
  OR NEW.folder_hint IS NOT OLD.folder_hint
  OR NEW.size_bytes IS NOT OLD.size_bytes
  OR NEW.mtime_ms IS NOT OLD.mtime_ms
  OR NEW.first_seen_at IS NOT OLD.first_seen_at
BEGIN SELECT RAISE(ABORT, 'media source provenance is immutable'); END;
--> statement-breakpoint

-- Rejections and review events are append-only evidence.
CREATE TRIGGER `media_rejections_no_update` BEFORE UPDATE ON `media_ingest_rejections`
BEGIN SELECT RAISE(ABORT, 'media_ingest_rejections is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `media_rejections_no_delete` BEFORE DELETE ON `media_ingest_rejections`
BEGIN SELECT RAISE(ABORT, 'media_ingest_rejections is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `media_review_events_no_update` BEFORE UPDATE ON `media_review_events`
BEGIN SELECT RAISE(ABORT, 'media_review_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `media_review_events_no_delete` BEFORE DELETE ON `media_review_events`
BEGIN SELECT RAISE(ABORT, 'media_review_events is append-only'); END;
--> statement-breakpoint

-- Duplicate candidates: the detected pair is immutable; only the human decision changes.
CREATE TRIGGER `media_dup_no_delete` BEFORE DELETE ON `media_duplicate_candidates`
BEGIN SELECT RAISE(ABORT, 'duplicate candidates are never deleted'); END;
--> statement-breakpoint
CREATE TRIGGER `media_dup_pair_immutable` BEFORE UPDATE ON `media_duplicate_candidates`
WHEN NEW.asset_a_id IS NOT OLD.asset_a_id
  OR NEW.asset_b_id IS NOT OLD.asset_b_id
  OR NEW.method IS NOT OLD.method
  OR NEW.distance IS NOT OLD.distance
  OR NEW.created_at IS NOT OLD.created_at
BEGIN SELECT RAISE(ABORT, 'duplicate candidate pair is immutable'); END;
