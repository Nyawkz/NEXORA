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


CREATE TABLE IF NOT EXISTS developer_games (
  id TEXT PRIMARY KEY,
  firebase_uid TEXT NOT NULL,
  repo_full_name TEXT NOT NULL,
  branch TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  executable_path TEXT NOT NULL,
  cover_portrait TEXT NOT NULL,
  cover_landscape TEXT NOT NULL,
  screenshots_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_developer_games_owner_updated
  ON developer_games(firebase_uid, updated_at DESC);
