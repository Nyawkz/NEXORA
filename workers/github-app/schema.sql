CREATE TABLE IF NOT EXISTS pending_github_installations (
  state TEXT PRIMARY KEY,
  firebase_uid TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pending_github_installations_expiry
  ON pending_github_installations(expires_at);

CREATE TABLE IF NOT EXISTS github_installations (
  firebase_uid TEXT PRIMARY KEY,
  installation_id TEXT NOT NULL,
  account_login TEXT,
  created_at INTEGER NOT NULL
);
