import crypto from 'node:crypto';
import { config } from './config';
import { findOAuthCredential } from './credentials';
import { decrypt } from './crypto';
import type { Provider } from './repo';

/**
 * GitHub and GitLab both use the authorization-code flow. GitLab additionally
 * needs PKCE and issues tokens that expire after two hours, so refresh is
 * mandatory there.
 *
 * Endpoints are derived from the host of the repository being scanned, which
 * is what makes self-hosted GitLab / GitHub Enterprise work: a repo at
 * https://gitlab.acme.com/group/proj talks to gitlab.acme.com, not gitlab.com.
 */
export type ProviderDef = {
  id: Provider;
  label: string;
  host: string;
  baseUrl: string;
  authorizeUrl: string;
  tokenUrl: string;
  apiUserUrl: string;
  scope: string;
  usePkce: boolean;
  clientId: string;
  clientSecret: string;
  configured: boolean;
};

function trimSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

/**
 * Credentials for one provider instance.
 *
 * The global GITHUB_ and GITLAB_ environment variables belong to the default
 * host only — using gitlab.com's client id against gitlab.acme.com would be
 * rejected, so a self-hosted instance must be registered explicitly through
 * OAUTH_CLIENTS.
 */
function credentialsFor(
  provider: Provider,
  host: string,
): { clientId: string; clientSecret: string; baseUrl?: string; source: 'env' | 'map' | 'none' } {
  const extra = config.oauthClients[host.toLowerCase()];
  if (extra) return { ...extra, source: 'map' };

  // OAuth apps added from the Credentials page take priority for their host.
  try {
    const stored = findOAuthCredential(provider, host);
    if (stored?.client_id && stored.client_secret) {
      const secret = decrypt(stored.client_secret);
      if (secret) {
        return { clientId: stored.client_id, clientSecret: secret, baseUrl: stored.base_url, source: 'map' };
      }
    }
  } catch {
    // Credentials table may not exist yet during early boot.
  }

  // When the visitor did not sign in with OAuth, the app can still offer a
  // "connect this instance" flow using the repo URL's host as the OAuth base
  // URL. In that case the global GITLAB_*/GITHUB_* app is reused for the host
  // the user typed (there is no per-instance entry to read credentials from).
  const clientId = provider === 'gitlab' ? config.gitlabClientId : config.githubClientId;
  const clientSecret = provider === 'gitlab' ? config.gitlabClientSecret : config.githubClientSecret;
  return {
    clientId,
    clientSecret,
    source: clientId && clientSecret ? 'env' : 'none',
  };
}

/** Default host for a provider, used when no repository host is supplied. */
export function defaultHost(provider: Provider): string {
  try {
    const configured = provider === 'gitlab' ? config.gitlabBaseUrl : config.githubBaseUrl;
    return new URL(configured).host.toLowerCase();
  } catch {
    return provider === 'gitlab' ? 'gitlab.com' : 'github.com';
  }
}

/** Resolve provider endpoints and credentials for one instance host. */
export function providerDef(
  provider: Provider,
  host?: string | null,
  scheme: 'http' | 'https' = 'https',
): ProviderDef {
  if (provider !== 'github' && provider !== 'gitlab') {
    throw new Error(`Unknown provider: ${provider}`);
  }

  const resolvedHost = (host || defaultHost(provider)).toLowerCase();
  const creds = credentialsFor(provider, resolvedHost);
  // Self-hosted instances may be plain HTTP on an internal network; an explicit
  // baseUrl in OAUTH_CLIENTS decides the scheme, otherwise assume HTTPS.
  const baseUrl = creds.baseUrl || `${scheme}://${resolvedHost}`;
  const isDefault = resolvedHost === defaultHost(provider);
  const configured = Boolean(creds.clientId && creds.clientSecret);

  if (provider === 'gitlab') {
    return {
      id: 'gitlab',
      label: isDefault ? 'GitLab' : `GitLab (${resolvedHost})`,
      host: resolvedHost,
      baseUrl,
      authorizeUrl: `${baseUrl}/oauth/authorize`,
      tokenUrl: `${baseUrl}/oauth/token`,
      apiUserUrl: `${baseUrl}/api/v4/user`,
      scope: 'read_api read_repository',
      usePkce: true,
      clientId: creds.clientId,
      clientSecret: creds.clientSecret,
      configured,
    };
  }

  return {
    id: 'github',
    label: isDefault ? 'GitHub' : `GitHub (${resolvedHost})`,
    host: resolvedHost,
    baseUrl,
    authorizeUrl: `${baseUrl}/login/oauth/authorize`,
    tokenUrl: `${baseUrl}/login/oauth/access_token`,
    apiUserUrl: `${baseUrl}/api/user`,
    scope: 'repo read:user',
    usePkce: false,
    clientId: creds.clientId,
    clientSecret: creds.clientSecret,
    configured,
  };
}

export function providerConfig(provider: Provider, host?: string | null): ProviderDef {
  return providerDef(provider, host);
}

export function isProviderConfigured(provider: Provider, host?: string | null): boolean {
  return providerDef(provider, host).configured;
}

/**
 * Providers with an app registered, using the default instance. The UI uses
 * this to decide which "connect" buttons to show.
 */
export function configuredProviders(): { id: Provider; label: string; host: string }[] {
  return (['github', 'gitlab'] as Provider[])
    .map((p) => providerDef(p))
    .filter((p) => p.configured)
    .map((p) => ({ id: p.id, label: p.label, host: p.host }));
}

/**
 * Public URL the app is reachable at. `PUBLIC_BASE_URL` takes priority because
 * the redirect URI must match exactly what was registered with the provider.
 */
export function baseUrl(req: Request): string {
  if (config.publicBaseUrl) return trimSlash(config.publicBaseUrl);

  const headers = req.headers;
  const proto = headers.get('x-forwarded-proto')
    || new URL(req.url).protocol.replace(':', '')
    || 'http';
  const host = headers.get('x-forwarded-host') || headers.get('host') || `localhost:${config.port}`;
  return `${proto}://${host}`;
}

/**
 * The redirect URI encodes a non-default instance host *in the path* so that
 * providers which blindly append `?code=...` cannot produce a second `?`:
 *   /api/connect/gitlab/callback/gitlab.acme.com
 * Percent-encoding keeps the host a single safe path segment.
 */
export function redirectUri(req: Request, provider: Provider, host?: string | null): string {
  const base = `${baseUrl(req)}/api/connect/${provider}/callback`;
  const resolved = (host || defaultHost(provider)).toLowerCase();
  return resolved === defaultHost(provider)
    ? base
    : `${base}/${encodeURIComponent(resolved)}`;
}

/** Read the instance host back out of the callback path. */
export function instanceFromPath(segments: string[] | undefined): string | null {
  if (!segments || segments.length === 0) return null;
  try {
    const host = decodeURIComponent(segments[0]).toLowerCase();
    // Basic sanity check so a crafted path cannot become an arbitrary URL.
    return /^[a-z0-9.-]+(:\d+)?$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

export function buildAuthorizeUrl(
  req: Request,
  provider: Provider,
  state: string,
  codeVerifier?: string | null,
  host?: string | null,
): string {
  const p = providerDef(provider, host);
  const params = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: redirectUri(req, provider, host),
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

export function pkceVerifier(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function pkceChallenge(verifier: string): string {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

export type TokenSet = {
  accessToken: string;
  refreshToken: string | null;
  tokenType: string;
  scope: string | null;
  expiresAt: string | null;
};

async function requestToken(
  provider: Provider,
  host: string | null | undefined,
  body: Record<string, string>,
): Promise<any> {
  const p = providerDef(provider, host);
  const res = await fetch(p.tokenUrl, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: p.clientId, client_secret: p.clientSecret, ...body }),
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();

  let data: any;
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
export async function exchangeCode(
  req: Request,
  provider: Provider,
  code: string,
  codeVerifier?: string | null,
  host?: string | null,
): Promise<TokenSet> {
  const p = providerDef(provider, host);
  const body: Record<string, string> = {
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(req, provider, host),
  };
  if (p.usePkce && codeVerifier) body.code_verifier = codeVerifier;

  return normalizeToken(await requestToken(provider, host, body));
}

/** Refresh an expired token (GitLab expires them after 2 hours). */
export async function refreshAccessToken(
  provider: Provider,
  refreshToken: string,
  host?: string | null,
): Promise<TokenSet> {
  if (!refreshToken) throw new Error('No refresh token available');
  const data = await requestToken(provider, host, {
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  return normalizeToken(data, refreshToken);
}

function normalizeToken(data: any, fallbackRefresh?: string): TokenSet {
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

export type RemoteUser = {
  remoteUser: string;
  displayName: string;
  avatarUrl: string | null;
};

/** Fetch the authenticated user so the UI can show who is connected. */
export async function fetchRemoteUser(
  provider: Provider,
  accessToken: string,
  host?: string | null,
): Promise<RemoteUser> {
  const p = providerDef(provider, host);
  const res = await fetch(p.apiUserUrl, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      accept: 'application/json',
      'user-agent': 'source-tracking',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Could not load account info (HTTP ${res.status})`);
  const user: any = await res.json();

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
