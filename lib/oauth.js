import crypto from 'node:crypto';
import { config } from './config.js';

function ghBase() {
  return config.githubBaseUrl.replace(/\/+$/, '');
}

function glBase() {
  return config.gitlabBaseUrl.replace(/\/+$/, '');
}

/**
 * Provider definitions. GitHub and GitLab both support the standard
 * authorization-code flow; GitLab additionally needs PKCE and issues tokens
 * that expire after two hours, so refresh is mandatory there.
 */
export const PROVIDERS = {
  github: {
    id: 'github',
    label: 'GitHub',
    get authorizeUrl() { return `${ghBase()}/login/oauth/authorize`; },
    get tokenUrl() { return `${ghBase()}/login/oauth/access_token`; },
    get apiUserUrl() { return `${ghBase()}/api/user`; },
    scope: 'repo read:user',
    usePkce: false,
    clientId: config.githubClientId,
    clientSecret: config.githubClientSecret,
  },
  gitlab: {
    id: 'gitlab',
    label: 'GitLab',
    get authorizeUrl() { return `${glBase()}/oauth/authorize`; },
    get tokenUrl() { return `${glBase()}/oauth/token`; },
    get apiUserUrl() { return `${glBase()}/api/v4/user`; },
    scope: 'read_api read_repository',
    usePkce: true,
    clientId: config.gitlabClientId,
    clientSecret: config.gitlabClientSecret,
  },
};

export function providerConfig(provider) {
  const p = PROVIDERS[provider];
  if (!p) throw new Error(`Unknown provider: ${provider}`);
  return p;
}

export function isProviderConfigured(provider) {
  const p = PROVIDERS[provider];
  return Boolean(p && p.clientId && p.clientSecret);
}

export function configuredProviders() {
  return Object.values(PROVIDERS)
    .filter((p) => p.clientId && p.clientSecret)
    .map((p) => ({ id: p.id, label: p.label }));
}

/** Public URL the app is reachable at, used to build the OAuth redirect URI. */
export function baseUrl(req) {
  if (config.publicBaseUrl) return config.publicBaseUrl.replace(/\/+$/, '');
  const proto = req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${config.port}`;
  return `${proto}://${host}`;
}

export function redirectUri(req, provider) {
  return `${baseUrl(req)}/auth/${provider}/callback`;
}

export function buildAuthorizeUrl(req, provider, state, codeVerifier) {
  const p = providerConfig(provider);
  const params = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: redirectUri(req, provider),
    scope: p.scope,
    state,
    response_type: 'code',
  });
  if (p.usePkce && codeVerifier) {
    params.set('code_challenge', pkceChallenge(codeVerifier));
    params.set('code_challenge_method', 'S256');
  }
  return `${p.authorizeUrl}?${params.toString()}`;
}

export function pkceVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

export function pkceChallenge(verifier) {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

async function requestToken(provider, body) {
  const p = providerConfig(provider);
  const res = await fetch(p.tokenUrl, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({
      client_id: p.clientId,
      client_secret: p.clientSecret,
      ...body,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    // GitHub returns form-encoded data unless an Accept header says JSON.
    data = Object.fromEntries(new URLSearchParams(text));
  }
  if (!res.ok || data.error) {
    const reason = data.error_description || data.error || `HTTP ${res.status}`;
    throw new Error(`Token request failed: ${reason}`);
  }
  return data;
}

/** Exchange an authorization code for an access token. */
export async function exchangeCode(req, provider, code, codeVerifier) {
  const p = providerConfig(provider);
  const body = {
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(req, provider),
  };
  if (p.usePkce && codeVerifier) body.code_verifier = codeVerifier;
  const data = await requestToken(provider, body);
  return normalizeToken(data);
}

/** Refresh an expired token (GitLab expires them after 2 hours). */
export async function refreshAccessToken(provider, refreshToken) {
  if (!refreshToken) throw new Error('No refresh token available');
  const data = await requestToken(provider, {
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  return normalizeToken(data, refreshToken);
}

function normalizeToken(data, fallbackRefresh) {
  const expiresIn = Number(data.expires_in);
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || fallbackRefresh || null,
    tokenType: data.token_type || 'bearer',
    scope: data.scope || null,
    expiresAt: Number.isFinite(expiresIn) && expiresIn > 0
      ? new Date(Date.now() + expiresIn * 1000).toISOString()
      : null,
  };
}

/** Fetch the authenticated user so the UI can show who is connected. */
export async function fetchRemoteUser(provider, accessToken) {
  const p = providerConfig(provider);
  const headers = {
    authorization: `Bearer ${accessToken}`,
    accept: 'application/json',
    'user-agent': 'source-tracking',
  };
  const res = await fetch(p.apiUserUrl, { headers, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Could not load account info (HTTP ${res.status})`);
  const user = await res.json();

  if (provider === 'github') {
    return {
      remoteUser: user.login,
      displayName: user.name || user.login,
      avatarUrl: user.avatar_url || null,
    };
  }
  return {
    remoteUser: user.username,
    displayName: user.name || user.username,
    avatarUrl: user.avatar_url || null,
  };
}
