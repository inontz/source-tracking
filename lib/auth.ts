import { config } from './config';
import { getSessionConnection, freshAccessToken } from './connections';
import { getAccountToken } from './better-auth';
import type { Provider } from './repo';

/**
 * Per-scan tokens live in memory only. They are never written to the database,
 * never placed on a command line, and are dropped right after the clone runs.
 * Pinned to globalThis because Next.js re-evaluates modules per route.
 */
const globalRef = globalThis as typeof globalThis & { __stScanTokens?: Map<string, string> };
const scanTokens: Map<string, string> = globalRef.__stScanTokens ?? (globalRef.__stScanTokens = new Map());

export function storeScanToken(scanId: string, token: string | null | undefined): void {
  if (token) scanTokens.set(scanId, token);
}

export function takeScanToken(scanId: string): string | null {
  const token = scanTokens.get(scanId) || null;
  scanTokens.delete(scanId);
  return token;
}

export function dropScanToken(scanId: string): void {
  scanTokens.delete(scanId);
}

export type ResolvedToken = {
  token: string | null;
  source: 'manual' | 'login' | 'oauth' | 'server' | 'none';
  account?: string;
};

/**
 * Priority for a scan:
 *   1. a token pasted for this specific scan
 *   2. the visitor's OAuth connection for that provider and instance host
 *   3. a server-wide token from the environment
 */
export async function resolveToken(
  scanId: string,
  provider: Provider,
  sessionId: string | null | undefined,
  host?: string | null,
  userId?: string | null,
): Promise<ResolvedToken> {
  const explicit = takeScanToken(scanId);
  if (explicit) return { token: explicit, source: 'manual' };

  // A Better Auth sign-in already granted the provider scopes, so reuse that
  // token first — this is what removes the need to paste a PAT.
  if (userId) {
    const accountToken = await getAccountToken(userId, provider);
    if (accountToken) return { token: accountToken, source: 'login', account: provider };
  }

  if (sessionId) {
    const connection = getSessionConnection(sessionId, provider, host);
    if (connection) {
      const token = await freshAccessToken(connection);
      if (token) return { token, source: 'oauth', account: connection.displayName };
    }
  }

  const envToken = provider === 'gitlab' ? config.gitlabToken : config.githubToken;
  if (envToken) return { token: envToken, source: 'server' };

  return { token: null, source: 'none' };
}

export function validateToken(token: unknown): string | null {
  if (typeof token !== 'string') return 'Token must be text.';
  const value = token.trim();
  if (!value) return null;
  if (value.length < 8 || value.length > 300) return 'Token length looks wrong.';
  if (/\s/.test(value)) return 'Token must not contain spaces or newlines.';
  return null;
}

/**
 * Build `git -c` arguments that feed the token through a credential helper
 * reading from an environment variable. This keeps the secret out of argv,
 * out of the repo URL, and out of `.git/config`.
 */
export function credentialArgs(
  provider: Provider,
  token: string | null | undefined,
): { args: string[]; env: Record<string, string> } {
  if (!token) return { args: [], env: {} };
  const username = provider === 'gitlab' ? 'oauth2' : 'x-access-token';
  const helper = `!f() { echo username=${username}; echo password=$SCAN_GIT_TOKEN; }; f`;
  return {
    args: ['-c', 'credential.helper=', '-c', `credential.helper=${helper}`],
    env: { SCAN_GIT_TOKEN: token },
  };
}

/** Remove any occurrence of the token from text before logging or storing it. */
export function scrubSecrets(text: string | null | undefined, token?: string | null): string {
  if (text == null) return '';
  let out = String(text);
  if (token && token.length >= 6) out = out.split(token).join('***');
  // Also mask anything that looks like basic-auth credentials in a URL.
  out = out.replace(/(https?:\/\/)[^/@\s]+@/gi, '$1***@');
  return out;
}

export function looksLikeAuthError(message: string | null | undefined): boolean {
  return /authentication failed|could not read username|could not read password|invalid username or password|terminal prompts disabled|403 forbidden|repository not found/i
    .test(String(message || ''));
}
