import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

export const config = {
  root: ROOT,
  publicDir: path.join(ROOT, 'public'),
  dataDir: process.env.SCAN_DATA_DIR || path.join(ROOT, 'data'),
  workspaceDir: path.join(process.env.SCAN_DATA_DIR || path.join(ROOT, 'data'), 'workspaces'),
  port: int(process.env.PORT, 4173),
  host: process.env.HOST || '0.0.0.0',

  // Remote docker engine used for building and scanning images.
  dockerHost: process.env.DOCKER_HOST || 'ssh://root@192.168.1.14',
  dockerBin: process.env.DOCKER_BIN || 'docker',

  trivyBin: process.env.TRIVY_BIN || 'trivy',
  semgrepBin: process.env.SEMGREP_BIN || 'semgrep',
  gitleaksBin: process.env.GITLEAKS_BIN || 'gitleaks',
  gitBin: process.env.GIT_BIN || 'git',

  maxConcurrentScans: int(process.env.MAX_CONCURRENT_SCANS, 2),
  cloneTimeoutMs: int(process.env.CLONE_TIMEOUT_MS, 10 * 60 * 1000),
  scanTimeoutMs: int(process.env.SCAN_TIMEOUT_MS, 30 * 60 * 1000),
  buildTimeoutMs: int(process.env.BUILD_TIMEOUT_MS, 45 * 60 * 1000),
  maxRepoMb: int(process.env.MAX_REPO_MB, 2048),

  // Fallback credentials for private repositories. A token supplied with an
  // individual scan request takes precedence over these.
  githubToken: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
  gitlabToken: process.env.GITLAB_TOKEN || process.env.GL_TOKEN || '',

  // OAuth apps. Each must be registered once with the provider; after that
  // users simply click "connect" instead of creating tokens by hand.
  // Callback URL: <PUBLIC_BASE_URL or this server>/auth/<provider>/callback
  githubClientId: process.env.GITHUB_CLIENT_ID || '',
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
  gitlabClientId: process.env.GITLAB_CLIENT_ID || '',
  gitlabClientSecret: process.env.GITLAB_CLIENT_SECRET || '',

  // Base hosts — override for self-hosted GitLab or a private GitHub Enterprise
  // install. The API base is derived from these.
  githubBaseUrl: process.env.GITHUB_BASE_URL || 'https://github.com',
  gitlabBaseUrl: process.env.GITLAB_BASE_URL || 'https://gitlab.com',

  // Set when the app runs behind a proxy or on a non-default host so the
  // OAuth redirect URI exactly matches what was registered.
  publicBaseUrl: process.env.PUBLIC_BASE_URL || '',

  // Secret used to encrypt stored OAuth tokens. Generated once if unset.
  tokenSecret: process.env.TOKEN_SECRET || '',

  // Connections are reusable login sessions; this is how long a browser
  // session stays alive before the user must connect again.
  sessionTtlMs: int(process.env.SESSION_TTL_MS, 30 * 24 * 60 * 60 * 1000),

  // Name of the browser session cookie that binds OAuth connections to a visitor.
  cookieName: 'st_session',
};

export const STAGES = [
  'prepare',
  'secrets',
  'sast',
  'dependencies',
  'misconfig',
  'build',
  'image',
];

export const STAGE_LABELS = {
  prepare: 'Repository checkout',
  secrets: 'Secret detection',
  sast: 'Static analysis (SAST)',
  dependencies: 'Dependency & package scan',
  misconfig: 'Infrastructure misconfiguration',
  build: 'Container build (remote)',
  image: 'Container image scan',
};
