import { db, now } from './db';
import { config } from './config';
import { encrypt, decrypt, randomId } from './crypto';
import { refreshAccessToken, defaultHost } from './oauth';
import type { Provider } from './repo';
import type { TokenSet, RemoteUser } from './oauth';

export type Connection = {
  id: string;
  provider: Provider;
  host: string;
  remoteUser: string;
  displayName: string;
  avatarUrl: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  tokenType: string | null;
  scope: string | null;
  expiresAt: string | null;
};

export type SessionRow = {
  id: string;
  oauth_state: string | null;
  oauth_provider: string | null;
  oauth_host: string | null;
  oauth_verifier: string | null;
  created_at: string;
  last_seen: string;
};

// ---------------------------------------------------------------- sessions
export function createSession(): string {
  const id = randomId(32);
  const ts = now();
  db.prepare('INSERT INTO sessions (id, created_at, last_seen) VALUES (?, ?, ?)').run(id, ts, ts);
  return id;
}

export function getSession(id: string | null | undefined): SessionRow | null {
  if (!id) return null;
  const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as SessionRow | undefined;
  if (!row) return null;
  if (isExpired(row.last_seen)) {
    deleteSession(id);
    return null;
  }
  db.prepare('UPDATE sessions SET last_seen = ? WHERE id = ?').run(now(), id);
  return row;
}

export function deleteSession(id: string | null | undefined): void {
  if (!id) return;
  db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
}

export function setSessionOAuth(
  id: string,
  { state, provider, host, verifier }: {
    state: string;
    provider: Provider;
    host?: string | null;
    verifier: string | null;
  },
): void {
  db.prepare(
    `UPDATE sessions
       SET oauth_state = ?, oauth_provider = ?, oauth_host = ?, oauth_verifier = ?, last_seen = ?
     WHERE id = ?`,
  ).run(state || null, provider || null, host || null, verifier || null, now(), id);
}

export function clearSessionOAuth(id: string): void {
  db.prepare(
    `UPDATE sessions
       SET oauth_state = NULL, oauth_provider = NULL, oauth_host = NULL, oauth_verifier = NULL
     WHERE id = ?`,
  ).run(id);
}

function isExpired(lastSeen: string): boolean {
  const t = Date.parse(lastSeen);
  if (!Number.isFinite(t)) return true;
  return Date.now() - t > config.sessionTtlMs;
}

export function purgeExpiredSessions(): void {
  const cutoff = new Date(Date.now() - config.sessionTtlMs).toISOString();
  db.prepare('DELETE FROM sessions WHERE last_seen < ?').run(cutoff);
}

// ---------------------------------------------------------------- connections
function normalizeHost(provider: Provider, host?: string | null): string {
  return (host || defaultHost(provider)).toLowerCase();
}

export function upsertConnection({
  provider, host, token, user,
}: {
  provider: Provider;
  host?: string | null;
  token: TokenSet;
  user: RemoteUser;
}): string {
  const ts = now();
  const resolvedHost = normalizeHost(provider, host);

  const existing = db.prepare(
    'SELECT * FROM connections WHERE provider = ? AND host = ? AND remote_user = ?',
  ).get(provider, resolvedHost, user.remoteUser || '') as { id: string } | undefined;

  if (existing) {
    db.prepare(`
      UPDATE connections SET display_name = ?, avatar_url = ?, access_token = ?, refresh_token = ?,
        token_type = ?, scope = ?, expires_at = ?, updated_at = ? WHERE id = ?
    `).run(
      user.displayName, user.avatarUrl, encrypt(token.accessToken), encrypt(token.refreshToken),
      token.tokenType, token.scope, token.expiresAt, ts, existing.id,
    );
    return existing.id;
  }

  const id = randomId(16);
  db.prepare(`
    INSERT INTO connections (id, provider, host, remote_user, display_name, avatar_url, access_token,
      refresh_token, token_type, scope, expires_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, provider, resolvedHost, user.remoteUser, user.displayName, user.avatarUrl,
    encrypt(token.accessToken), encrypt(token.refreshToken), token.tokenType, token.scope,
    token.expiresAt, ts, ts,
  );
  return id;
}

export function linkSessionConnection(sessionId: string, provider: Provider, connectionId: string): void {
  db.prepare(`
    INSERT INTO session_connections (session_id, provider, connection_id) VALUES (?, ?, ?)
    ON CONFLICT(session_id, provider) DO UPDATE SET connection_id = excluded.connection_id
  `).run(sessionId, provider, connectionId);
}

export function getSessionConnection(
  sessionId: string | null | undefined,
  provider: Provider,
  host?: string | null,
): Connection | null {
  if (!sessionId) return null;
  const resolvedHost = normalizeHost(provider, host);
  const row = db.prepare(`
    SELECT c.* FROM session_connections sc
    JOIN connections c ON c.id = sc.connection_id
    WHERE sc.session_id = ? AND sc.provider = ? AND c.host = ?
  `).get(sessionId, provider, resolvedHost) as any;
  return row ? hydrate(row) : null;
}

export function listSessionConnections(sessionId: string | null | undefined): Connection[] {
  if (!sessionId) return [];
  const rows = db.prepare(`
    SELECT c.* FROM session_connections sc
    JOIN connections c ON c.id = sc.connection_id
    WHERE sc.session_id = ?
    ORDER BY c.host
  `).all(sessionId) as any[];
  return rows.map(hydrate);
}

export function unlinkSessionConnection(sessionId: string, provider: Provider): void {
  db.prepare('DELETE FROM session_connections WHERE session_id = ? AND provider = ?')
    .run(sessionId, provider);
}

export function unlinkAllForSession(sessionId: string): void {
  db.prepare('DELETE FROM session_connections WHERE session_id = ?').run(sessionId);
}

/** Decrypt the stored token fields into a usable record. */
function hydrate(row: any): Connection {
  return {
    id: row.id,
    provider: row.provider,
    host: row.host || defaultHost(row.provider),
    remoteUser: row.remote_user,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    accessToken: decrypt(row.access_token),
    refreshToken: decrypt(row.refresh_token),
    tokenType: row.token_type,
    scope: row.scope,
    expiresAt: row.expires_at,
  };
}

function isTokenExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  // Treat as expired slightly early so a scan never starts with a dead token.
  return Date.parse(expiresAt) - 60_000 < Date.now();
}

/**
 * Return a valid access token for a connection, refreshing it first when it is
 * close to expiry (GitLab tokens expire every two hours). The refresh call is
 * sent to the same host the connection belongs to.
 */
export async function freshAccessToken(connection: Connection | null): Promise<string | null> {
  if (!connection || !connection.accessToken) return null;
  if (!isTokenExpired(connection.expiresAt)) return connection.accessToken;
  if (!connection.refreshToken) return null;

  try {
    const token = await refreshAccessToken(
      connection.provider,
      connection.refreshToken,
      connection.host,
    );
    db.prepare(`
      UPDATE connections SET access_token = ?, refresh_token = ?, scope = ?, expires_at = ?, updated_at = ?
      WHERE id = ?
    `).run(
      encrypt(token.accessToken), encrypt(token.refreshToken || connection.refreshToken),
      token.scope, token.expiresAt, now(), connection.id,
    );
    return token.accessToken;
  } catch {
    // Refresh failed (revoked or expired refresh token) — caller must reconnect.
    return null;
  }
}

export function touchSession(id: string | null | undefined): void {
  if (id) db.prepare('UPDATE sessions SET last_seen = ? WHERE id = ?').run(now(), id);
}
