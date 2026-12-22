-- 005_login_activity.sql: Track successful and failed login activity without altering existing accounts or projects

CREATE TABLE IF NOT EXISTS login_activity (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  identifier TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('login_success', 'login_failed')),
  ip_address TEXT,
  user_agent TEXT,
  failure_reason TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_login_activity_user_ts ON login_activity(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_activity_ts ON login_activity(created_at DESC);

