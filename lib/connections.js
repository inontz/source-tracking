import { db, now } from './db.js';
import { config } from './config.js';
import { encrypt, decrypt, randomId } from './crypto.js';
import { refreshAccessToken } from './oauth.js';

// ---------------------------------------------------------------- sessions
export function createSession() {
  const id = randomId(32);
  const ts = now();
  db.prepare('INSERT INTO sessions (id, created_at, last_seen) VALUES (?, ?, ?)').run(id, ts, ts);
  return id;
}

export function getSession(id) {
  if (!id) return null;
  const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
  if (!row) return null;
  if (isExpired(row.last_seen)) {
    deleteSession(id);
    return null;
  }
  db.prepare('UPDATE sessions SET last_seen = ? WHERE id = ?').run(now(), id);
  return row;
}

export function deleteSession(id) {
  if (!id) return;
  db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
}

export function setSessionOAuth(id, { state, provider, verifier }) {
  db.prepare('UPDATE sessions SET oauth_state = ?, oauth_provider = ?, oauth_verifier = ?, last_seen = ? WHERE id = ?')
    .run(state || null, provider || null, verifier || null, now(), id);
}

export function clearSessionOAuth(id) {
  db.prepare('UPDATE sessions SET oauth_state = NULL, oauth_provider = NULL, oauth_verifier = NULL WHERE id = ?')
    .run(id);
}

function isExpired(lastSeen) {
  const t = Date.parse(lastSeen);
  if (!Number.isFinite(t)) return true;
  return Date.now() - t > config.sessionTtlMs;
}

export function purgeExpiredSessions() {
  const cutoff = new Date(Date.now() - config.sessionTtlMs).toISOString();
  db.prepare('DELETE FROM sessions WHERE last_seen < ?').run(cutoff);
}

// ---------------------------------------------------------------- connections
export function upsertConnection({ provider, token, user }) {
  const ts = now();
  const existing = db.prepare(
    'SELECT * FROM connections WHERE provider = ? AND remote_user = ?',
  ).get(provider, user.remoteUser || '');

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
    INSERT INTO connections (id, provider, remote_user, display_name, avatar_url, access_token,
      refresh_token, token_type, scope, expires_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, provider, user.remoteUser, user.displayName, user.avatarUrl, encrypt(token.accessToken),
    encrypt(token.refreshToken), token.tokenType, token.scope, token.expiresAt, ts, ts,
  );
  return id;
}

export function linkSessionConnection(sessionId, provider, connectionId) {
  db.prepare(`
    INSERT INTO session_connections (session_id, provider, connection_id) VALUES (?, ?, ?)
    ON CONFLICT(session_id, provider) DO UPDATE SET connection_id = excluded.connection_id
  `).run(sessionId, provider, connectionId);
}

export function getSessionConnection(sessionId, provider) {
  if (!sessionId) return null;
  const row = db.prepare(`
    SELECT c.* FROM session_connections sc
    JOIN connections c ON c.id = sc.connection_id
    WHERE sc.session_id = ? AND sc.provider = ?
  `).get(sessionId, provider);
  if (!row) return null;
  return hydrate(row);
}

export function listSessionConnections(sessionId) {
  if (!sessionId) return [];
  const rows = db.prepare(`
    SELECT c.* FROM session_connections sc
    JOIN connections c ON c.id = sc.connection_id
    WHERE sc.session_id = ?
  `).all(sessionId);
  return rows.map(hydrate);
}

export function unlinkSessionConnection(sessionId, provider) {
  db.prepare('DELETE FROM session_connections WHERE session_id = ? AND provider = ?')
    .run(sessionId, provider);
}

export function unlinkAllForSession(sessionId) {
  db.prepare('DELETE FROM session_connections WHERE session_id = ?').run(sessionId);
}

/** Decrypt the stored token fields into a usable record. */
function hydrate(row) {
  return {
    id: row.id,
    provider: row.provider,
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

function isTokenExpired(expiresAt) {
  if (!expiresAt) return false;
  // Treat as expired slightly early so a scan never starts with a dead token.
  return Date.parse(expiresAt) - 60_000 < Date.now();
}

/**
 * Return a valid access token for a connection, refreshing it first when it
 * is close to expiry (GitLab tokens expire every two hours).
 */
export async function freshAccessToken(connection) {
  if (!connection || !connection.accessToken) return null;
  if (!isTokenExpired(connection.expiresAt)) return connection.accessToken;

  if (!connection.refreshToken) {
    return isTokenExpired(connection.expiresAt) ? null : connection.accessToken;
  }

  try {
    const token = await refreshAccessToken(connection.provider, connection.refreshToken);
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

export function touchSession(id) {
  if (id) db.prepare('UPDATE sessions SET last_seen = ? WHERE id = ?').run(now(), id);
}
