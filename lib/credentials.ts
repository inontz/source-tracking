import { db, now } from './db';
import { encrypt, decrypt, randomId } from './crypto';

export type CredentialKind = 'oauth' | 'token' | 'password' | 'custom';
export type CredentialProvider = 'gitlab' | 'github' | 'custom';

export type CredentialInput = {
  name: string;
  kind?: CredentialKind;
  provider?: CredentialProvider;
  baseUrl: string;
  username?: string | null;
  token?: string | null;
  clientId?: string | null;
  clientSecret?: string | null;
  headers?: Record<string, string> | string | null;
};

export type CredentialRow = {
  id: string;
  name: string;
  kind: CredentialKind;
  provider: CredentialProvider;
  base_url: string;
  username: string | null;
  token: string | null;
  client_id: string | null;
  client_secret: string | null;
  headers: string | null;
  created_at: string;
  updated_at: string;
};

/** Safe shape for the UI: secrets are reduced to booleans. */
export type PublicCredential = Omit<CredentialRow, 'token' | 'client_secret'> & {
  hasToken: boolean;
  hasClientSecret: boolean;
  headerKeys: string[];
};

function normalizeBaseUrl(value: string): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw.includes('://') ? raw : `https://${raw}`);
    return `${url.protocol}//${url.host.toLowerCase()}`.replace(/\/+$/, '');
  } catch {
    return raw.replace(/\/+$/, '');
  }
}

function parseHeaders(value: Record<string, string> | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    JSON.parse(trimmed); // validate; throws on malformed input
    return encrypt(trimmed);
  }
  return encrypt(JSON.stringify(value));
}

export function listCredentials(): PublicCredential[] {
  const rows = db.prepare('SELECT * FROM credentials ORDER BY lower(name)').all() as CredentialRow[];
  return rows.map(toPublic);
}

export function getCredential(id: string): CredentialRow | null {
  return (db.prepare('SELECT * FROM credentials WHERE id = ?').get(id) as CredentialRow) ?? null;
}

export function createCredential(input: CredentialInput): PublicCredential {
  const baseUrl = normalizeBaseUrl(input.baseUrl);
  if (!input.name?.trim()) throw new Error('Name is required');
  if (!baseUrl) throw new Error('Base URL is required');
  const ts = now();
  const id = randomId(16);
  db.prepare(`
    INSERT INTO credentials (id, name, kind, provider, base_url, username, token, client_id,
      client_secret, headers, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, input.name.trim(), input.kind || 'token', input.provider || 'custom', baseUrl,
    input.username?.trim() || null, encrypt(input.token), input.clientId?.trim() || null,
    encrypt(input.clientSecret), parseHeaders(input.headers), ts, ts,
  );
  return toPublic(getCredential(id) as CredentialRow);
}

export function updateCredential(id: string, input: CredentialInput): PublicCredential | null {
  const existing = getCredential(id);
  if (!existing) return null;
  const baseUrl = normalizeBaseUrl(input.baseUrl);
  if (!input.name?.trim()) throw new Error('Name is required');
  if (!baseUrl) throw new Error('Base URL is required');
  // An empty token/secret in the form means "keep the stored value".
  const token = input.token ? encrypt(input.token) : existing.token;
  const secret = input.clientSecret ? encrypt(input.clientSecret) : existing.client_secret;
  const headers = input.headers === undefined ? existing.headers : parseHeaders(input.headers);
  db.prepare(`
    UPDATE credentials SET name = ?, kind = ?, provider = ?, base_url = ?, username = ?,
      token = ?, client_id = ?, client_secret = ?, headers = ?, updated_at = ?
    WHERE id = ?
  `).run(
    input.name.trim(), input.kind || existing.kind, input.provider || existing.provider, baseUrl,
    input.username?.trim() || null, token, input.clientId?.trim() || null, secret, headers, now(), id,
  );
  return toPublic(getCredential(id) as CredentialRow);
}

export function deleteCredential(id: string): void {
  db.prepare('DELETE FROM credentials WHERE id = ?').run(id);
}

/** Decrypted token, or null when the credential has none. */
export function credentialToken(cred: CredentialRow | null): string | null {
  return cred ? decrypt(cred.token) : null;
}

export function credentialHeaders(cred: CredentialRow | null): Record<string, string> {
  if (!cred?.headers) return {};
  try {
    const parsed = JSON.parse(decrypt(cred.headers) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Credentials are matched by the repository host. The most specific (longest)
 * base URL wins, so `https://gitlab.acme.com/team` can override the instance.
 */
export function findCredentialForUrl(repoUrl: string): CredentialRow | null {
  let host = '';
  let full = String(repoUrl || '').toLowerCase();
  try {
    const url = new URL(full.includes('://') ? full : `https://${full}`);
    host = url.host.toLowerCase();
    full = `${url.protocol}//${host}${url.pathname}`.replace(/\/+$/, '');
  } catch {
    return null;
  }
  const rows = db.prepare('SELECT * FROM credentials').all() as CredentialRow[];
  const matches = rows.filter((c) => {
    try {
      const base = new URL(c.base_url);
      return base.host.toLowerCase() === host;
    } catch {
      return false;
    }
  });
  if (matches.length === 0) return null;
  return matches.sort((a, b) => b.base_url.length - a.base_url.length)[0];
}

/** OAuth app stored for a provider host (used by providerDef). */
export function findOAuthCredential(provider: string, host: string): CredentialRow | null {
  const rows = db.prepare(
    "SELECT * FROM credentials WHERE kind = 'oauth'",
  ).all() as CredentialRow[];
  return rows.find((c) => {
    if (c.provider !== 'custom' && c.provider !== provider) return false;
    try {
      return new URL(c.base_url).host.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }) ?? null;
}

function toPublic(row: CredentialRow): PublicCredential {
  let headerKeys: string[] = [];
  try {
    const parsed = JSON.parse(decrypt(row.headers) || '{}');
    headerKeys = Object.keys(parsed || {});
  } catch {
    /* ignore malformed headers */
  }
  const { token, client_secret, ...rest } = row;
  return {
    ...rest,
    hasToken: Boolean(token),
    hasClientSecret: Boolean(client_secret),
    headerKeys,
  };
}
