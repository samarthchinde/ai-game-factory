-- 003_asset_metadata.sql: Extend assets table with content-addressed storage, dimensions, format, and attribution

ALTER TABLE assets ADD COLUMN sha256 TEXT;
ALTER TABLE assets ADD COLUMN storage_key TEXT;
ALTER TABLE assets ADD COLUMN format TEXT;
ALTER TABLE assets ADD COLUMN size_bytes INTEGER;
ALTER TABLE assets ADD COLUMN width INTEGER;
ALTER TABLE assets ADD COLUMN height INTEGER;
ALTER TABLE assets ADD COLUMN attribution TEXT;
ALTER TABLE assets ADD COLUMN metadata_json TEXT;

CREATE INDEX IF NOT EXISTS idx_assets_sha256 ON assets(sha256);
CREATE INDEX IF NOT EXISTS idx_assets_storage_key ON assets(storage_key);

