import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config';

/**
 * One SQLite handle per process. Next.js re-evaluates modules per route chunk,
 * so the connection is cached on globalThis to avoid WAL lock contention
 * between routes.
 */
const globalRef = globalThis as typeof globalThis & {
  __stDb?: DatabaseSync;
  __stDbReady?: boolean;
};

function open(): DatabaseSync {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(config.workspaceDir, { recursive: true });

  const database = new DatabaseSync(path.join(config.dataDir, 'scans.db'));

  database.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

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
  session_id TEXT,
  user_id TEXT,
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

CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  host TEXT NOT NULL DEFAULT '',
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

CREATE INDEX IF NOT EXISTS idx_connections_provider ON connections(provider, host);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  oauth_state TEXT,
  oauth_provider TEXT,
  oauth_host TEXT,
  oauth_verifier TEXT,
  created_at TEXT NOT NULL,
  last_seen TEXT NOT NULL
);

-- Better Auth core schema (user, session, account, verification).
-- Column names are camelCase on purpose: the adapter maps them directly.
CREATE TABLE IF NOT EXISTS "user" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  emailVerified INTEGER NOT NULL DEFAULT 0,
  image TEXT,
  createdAt DATE NOT NULL DEFAULT (datetime('now')),
  updatedAt DATE NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS "session" (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  expiresAt DATE NOT NULL,
  ipAddress TEXT,
  userAgent TEXT,
  createdAt DATE NOT NULL DEFAULT (datetime('now')),
  updatedAt DATE NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_session_user ON "session"(userId);

CREATE TABLE IF NOT EXISTS "account" (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  accountId TEXT NOT NULL,
  providerId TEXT NOT NULL,
  accessToken TEXT,
  refreshToken TEXT,
  accessTokenExpiresAt DATE,
  refreshTokenExpiresAt DATE,
  scope TEXT,
  idToken TEXT,
  password TEXT,
  createdAt DATE NOT NULL DEFAULT (datetime('now')),
  updatedAt DATE NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_account_user ON "account"(userId);
CREATE INDEX IF NOT EXISTS idx_account_provider ON "account"(providerId, accountId);

CREATE TABLE IF NOT EXISTS "verification" (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expiresAt DATE NOT NULL,
  createdAt DATE NOT NULL DEFAULT (datetime('now')),
  updatedAt DATE NOT NULL DEFAULT (datetime('now'))
);

-- Editable runtime settings (currently the Runner section).
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Git credentials managed from the Credentials page. Secrets are encrypted.
CREATE TABLE IF NOT EXISTS credentials (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'token',
  provider TEXT NOT NULL DEFAULT 'custom',
  base_url TEXT NOT NULL,
  username TEXT,
  token TEXT,
  client_id TEXT,
  client_secret TEXT,
  headers TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS session_connections (
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  connection_id TEXT NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
  PRIMARY KEY (session_id, provider)
);
`);

  // Additive migrations for databases from earlier versions.
  const columnsOf = (table: string) =>
    new Set((database.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name));

  const scanColumns = columnsOf('scans');
  const scanMigrations: [string, string][] = [
    ['needs_token', 'INTEGER NOT NULL DEFAULT 0'],
    ['cloned_with_token', 'INTEGER NOT NULL DEFAULT 0'],
    ['session_id', 'TEXT'],
    ['user_id', 'TEXT'],
  ];
  for (const [name, ddl] of scanMigrations) {
    if (!scanColumns.has(name)) database.exec(`ALTER TABLE scans ADD COLUMN ${name} ${ddl}`);
  }

  // Self-hosted instances: connections and OAuth flows are scoped by host.
  if (!columnsOf('connections').has('host')) {
    database.exec("ALTER TABLE connections ADD COLUMN host TEXT NOT NULL DEFAULT ''");
  }
  if (!columnsOf('sessions').has('oauth_host')) {
    database.exec('ALTER TABLE sessions ADD COLUMN oauth_host TEXT');
  }

  return database;
}

/**
 * Lazily opened handle.
 *
 * `next build` imports every route module to collect page data. Opening SQLite
 * at module scope meant several build workers raced for the same file and
 * failed with `database is locked`. Deferring the open until the first real
 * query keeps the build side-effect free while runtime behaviour is unchanged.
 */
function getDb(): DatabaseSync {
  if (!globalRef.__stDb) globalRef.__stDb = open();
  return globalRef.__stDb;
}

export const db: DatabaseSync = new Proxy({} as DatabaseSync, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance as object, prop, instance);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
  set(_target, prop, value) {
    return Reflect.set(getDb() as object, prop, value);
  },
  has(_target, prop) {
    return prop in (getDb() as object);
  },
});

export function now(): string {
  return new Date().toISOString();
}
