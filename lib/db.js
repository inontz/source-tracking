import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(config.workspaceDir, { recursive: true });

export const db = new DatabaseSync(path.join(config.dataDir, 'scans.db'));

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS scans (
  id TEXT PRIMARY KEY,
  repo_url TEXT NOT NULL,
  provider TEXT NOT NULL,
  owner TEXT,
  name TEXT,
  ref TEXT,
  options TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  stage TEXT,
  progress INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  commit_sha TEXT,
  default_branch TEXT,
  image_tag TEXT,
  clone_path TEXT,
  needs_token INTEGER NOT NULL DEFAULT 0,
  cloned_with_token INTEGER NOT NULL DEFAULT 0,
  stats TEXT,
  score INTEGER,
  created_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS stages (
  scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  detail TEXT,
  started_at TEXT,
  finished_at TEXT,
  duration_ms INTEGER,
  PRIMARY KEY (scan_id, key)
);

CREATE TABLE IF NOT EXISTS findings (
  id TEXT PRIMARY KEY,
  scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  file TEXT,
  line INTEGER,
  resource TEXT,
  rule_id TEXT,
  cve TEXT,
  package_name TEXT,
  installed_version TEXT,
  fixed_version TEXT,
  url TEXT,
  fingerprint TEXT,
  raw TEXT
);

CREATE INDEX IF NOT EXISTS idx_findings_scan ON findings(scan_id);
CREATE INDEX IF NOT EXISTS idx_findings_severity ON findings(scan_id, severity);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  ts TEXT NOT NULL,
  level TEXT NOT NULL,
  stage TEXT,
  message TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_scan ON events(scan_id, id);

-- OAuth-linked provider accounts. Tokens are stored encrypted (see lib/crypto.js).
CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  remote_user TEXT,
  display_name TEXT,
  avatar_url TEXT,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  token_type TEXT,
  scope TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_connections_provider ON connections(provider);

-- Browser sessions bind the OAuth flow's CSRF state and remember which
-- connection belongs to which visitor.
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  oauth_state TEXT,
  oauth_provider TEXT,
  oauth_verifier TEXT,
  created_at TEXT NOT NULL,
  last_seen TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS session_connections (
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  connection_id TEXT NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
  PRIMARY KEY (session_id, provider)
);
`);

// Additive migrations for databases created by earlier versions.
const scanColumns = new Set(
  db.prepare('PRAGMA table_info(scans)').all().map((c) => c.name),
);
for (const [name, ddl] of [
  ['needs_token', 'INTEGER NOT NULL DEFAULT 0'],
  ['cloned_with_token', 'INTEGER NOT NULL DEFAULT 0'],
  ['session_id', 'TEXT'],
]) {
  if (!scanColumns.has(name)) {
    db.exec(`ALTER TABLE scans ADD COLUMN ${name} ${ddl}`);
  }
}

export function now() {
  return new Date().toISOString();
}
