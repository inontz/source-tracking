import path from 'node:path';

/**
 * Next.js bundles each route separately, so this module is re-evaluated per
 * chunk. Everything here is derived from the environment or the process
 * working directory, which keeps every instance consistent.
 */
const ROOT = process.cwd();

function int(value: string | undefined, fallback: number): number {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? n : fallback;
}

export type OAuthClient = { clientId: string; clientSecret: string; baseUrl?: string };

/**
 * Parse the OAUTH_CLIENTS env var: a JSON object keyed by hostname. Invalid
 * entries are skipped so a typo can never take the whole server down.
 */
function parseClientMap(raw: string | undefined): Record<string, OAuthClient> {
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, OAuthClient> = {};
    for (const [host, value] of Object.entries(parsed as Record<string, any>)) {
      const id = String(value?.clientId ?? '').trim();
      const secret = String(value?.clientSecret ?? '').trim();
      const baseUrl = String(value?.baseUrl ?? '').trim().replace(/\/+$/, '');
      if (host && id && secret) {
        out[host.toLowerCase()] = { clientId: id, clientSecret: secret, ...(baseUrl ? { baseUrl } : {}) };
      }
    }
    return out;
  } catch {
    console.warn('OAUTH_CLIENTS is not valid JSON — ignoring extra OAuth apps');
    return {};
  }
}

const dataDir = process.env.SCAN_DATA_DIR || path.join(ROOT, 'data');

export const config = {
  root: ROOT,
  dataDir,
  workspaceDir: path.join(dataDir, 'workspaces'),
  port: int(process.env.PORT, 4173),
  host: process.env.HOST || '0.0.0.0',

  // Docker engine used for building and scanning images. Inside the container
  // this is the mounted socket; elsewhere it can be an ssh:// or tcp:// host.
  dockerHost: process.env.DOCKER_HOST || 'unix:///var/run/docker.sock',
  dockerBin: process.env.DOCKER_BIN || 'docker',

  trivyBin: process.env.TRIVY_BIN || 'trivy',
  semgrepBin: process.env.SEMGREP_BIN || 'semgrep',
  gitleaksBin: process.env.GITLEAKS_BIN || 'gitleaks',
  gitBin: process.env.GIT_BIN || 'git',

  maxConcurrentScans: int(process.env.MAX_CONCURRENT_SCANS, 2),
  cloneTimeoutMs: int(process.env.CLONE_TIMEOUT_MS, 10 * 60 * 1000),
  scanTimeoutMs: int(process.env.SCAN_TIMEOUT_MS, 30 * 60 * 1000),
  buildTimeoutMs: int(process.env.BUILD_TIMEOUT_MS, 45 * 60 * 1000),

  // Fallback credentials for private repositories.
  githubToken: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
  gitlabToken: process.env.GITLAB_TOKEN || process.env.GL_TOKEN || '',

  // OAuth apps. Callback URL: <PUBLIC_BASE_URL>/api/connect/<provider>/callback
  githubClientId: process.env.GITHUB_CLIENT_ID || '',
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
  gitlabClientId: process.env.GITLAB_CLIENT_ID || '',
  gitlabClientSecret: process.env.GITLAB_CLIENT_SECRET || '',

  githubBaseUrl: process.env.GITHUB_BASE_URL || 'https://github.com',
  // Resolved below: GITLAB_BASE_URL wins, otherwise the single self-hosted
  // entry in OAUTH_CLIENTS is used, otherwise gitlab.com.
  gitlabBaseUrl: '',

  // Extra OAuth apps for self-hosted instances, keyed by the host that appears
  // in repository URLs. Example:
  //   OAUTH_CLIENTS={"gitlab.acme.com":{"clientId":"...","clientSecret":"..."}}
  // github.com / gitlab.com keep using the GITHUB_* / GITLAB_* variables above.
  oauthClients: parseClientMap(process.env.OAUTH_CLIENTS),

  publicBaseUrl: process.env.PUBLIC_BASE_URL || '',

  // Better Auth: a >=32 char secret for signing sessions and encrypting
  // provider tokens. Falls back to TOKEN_SECRET so one value covers both.
  // Better Auth refuses to start with its built-in default secret, and the
  // build evaluates route modules — so this must never be empty. The fallback
  // is derived deterministically and only used when nothing is configured.
  betterAuthSecret:
    process.env.BETTER_AUTH_SECRET
    || process.env.TOKEN_SECRET
    || 'source-tracking-insecure-dev-secret-change-me',
  betterAuthUrl:
    process.env.BETTER_AUTH_URL
    || process.env.PUBLIC_BASE_URL
    || `http://localhost:${int(process.env.PORT, 4173)}`,

  tokenSecret: process.env.TOKEN_SECRET || '',
  sessionTtlMs: int(process.env.SESSION_TTL_MS, 30 * 24 * 60 * 60 * 1000),
  cookieName: 'st_session',
} as const;

export const STAGES = [
  'prepare',
  'secrets',
  'sast',
  'dependencies',
  'misconfig',
  'build',
  'image',
] as const;

export type StageKey = (typeof STAGES)[number];

export const STAGE_LABELS: Record<StageKey, string> = {
  prepare: 'Repository checkout',
  secrets: 'Secret detection',
  sast: 'Static analysis',
  dependencies: 'Dependency scan',
  misconfig: 'Misconfiguration scan',
  build: 'Container build',
  image: 'Container image scan',
};
/**
 * Resolve the GitLab instance host.
 *
 * `GITLAB_BASE_URL` is authoritative, but a single self-hosted entry in
 * `OAUTH_CLIENTS` is enough — otherwise people reasonably expect that setting
 * an OAUTH_CLIENTS key alone points login at their instance too.
 */
function resolveGitlabBaseUrl(): string {
  const explicit = (process.env.GITLAB_BASE_URL || '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  const hosts = Object.keys(config.oauthClients).filter(
    (h) => h !== 'gitlab.com' && !h.startsWith('github.'),
  );
  if (hosts.length === 1) {
    const only = config.oauthClients[hosts[0]];
    const base = only?.baseUrl || `https://${hosts[0]}`;
    return base.replace(/\/+$/, '');
  }

  return 'https://gitlab.com';
}

// Assigned after construction; `config` is referenced by the resolver above.
(config as { gitlabBaseUrl: string }).gitlabBaseUrl = resolveGitlabBaseUrl();

/**
 * If the resolved instance has an OAuth app in OAUTH_CLIENTS but the generic
 * GITLAB_CLIENT_* pair is empty, adopt it so login works with one setting.
 */
function adoptInstanceCredentials(): void {
  if (config.gitlabClientId && config.gitlabClientSecret) return;

  let host: string;
  try {
    host = new URL(config.gitlabBaseUrl).host.toLowerCase();
  } catch {
    return;
  }
  const entry = config.oauthClients[host];
  if (!entry) return;

  const mutable = config as { gitlabClientId: string; gitlabClientSecret: string };
  mutable.gitlabClientId = entry.clientId;
  mutable.gitlabClientSecret = entry.clientSecret;
}

adoptInstanceCredentials();
