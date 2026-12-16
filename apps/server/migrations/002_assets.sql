-- 002_assets.sql: Asset registry with provenance and commercial-use tracking

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version_id TEXT NOT NULL REFERENCES versions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  asset_type TEXT NOT NULL,
  provider TEXT NOT NULL,
  model_id TEXT NOT NULL,
  model_version TEXT,
  source TEXT NOT NULL,
  licence TEXT NOT NULL,
  commercial_safe TEXT NOT NULL CHECK (commercial_safe IN ('yes', 'restricted', 'unknown')),
  prompt TEXT,
  path TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assets_project ON assets(project_id);
CREATE INDEX IF NOT EXISTS idx_assets_version ON assets(version_id);

