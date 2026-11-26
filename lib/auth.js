import { config } from './config.js';
import { getSessionConnection, freshAccessToken } from './connections.js';

// Per-scan tokens live in memory only. They are never written to the
// database, never placed on a command line, and are dropped right after the
// clone runs.
const scanTokens = new Map();

export function storeScanToken(scanId, token) {
  if (token) scanTokens.set(scanId, token);
}

export function takeScanToken(scanId) {
  const token = scanTokens.get(scanId) || null;
  scanTokens.delete(scanId);
  return token;
}

export function dropScanToken(scanId) {
  scanTokens.delete(scanId);
}

/**
 * Priority for a scan:
 *   1. a token pasted for this specific scan
 *   2. the visitor's OAuth connection for that provider
 *   3. a server-wide token from the environment
 */
export async function resolveToken(scanId, provider, sessionId) {
  const explicit = takeScanToken(scanId);
  if (explicit) return { token: explicit, source: 'manual' };

  if (sessionId) {
    const connection = getSessionConnection(sessionId, provider);
    if (connection) {
      const token = await freshAccessToken(connection);
      if (token) return { token, source: 'oauth', account: connection.displayName };
    }
  }

  const envToken = provider === 'gitlab' ? config.gitlabToken : config.githubToken;
  if (envToken) return { token: envToken, source: 'server' };

  return { token: null, source: 'none' };
}

export function validateToken(token) {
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
export function credentialArgs(provider, token) {
  if (!token) return { args: [], env: {} };
  const username = provider === 'gitlab' ? 'oauth2' : 'x-access-token';
  const helper = `!f() { echo username=${username}; echo password=$SCAN_GIT_TOKEN; }; f`;
  return {
    args: ['-c', 'credential.helper=', '-c', `credential.helper=${helper}`],
    env: { SCAN_GIT_TOKEN: token },
  };
}

/** Remove any occurrence of the token from text before logging or storing it. */
export function scrubSecrets(text, token) {
  if (text == null) return text;
  let out = String(text);
  if (token && token.length >= 6) out = out.split(token).join('***');
  // Also mask anything that looks like basic-auth credentials in a URL.
  out = out.replace(/(https?:\/\/)[^/@\s]+@/gi, '$1***@');
  return out;
}

export function looksLikeAuthError(message) {
  return /authentication failed|could not read username|could not read password|invalid username or password|terminal prompts disabled|403 forbidden|repository not found/i
    .test(String(message || ''));
}
