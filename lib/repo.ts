export class InvalidRepoError extends Error {}

const SAFE_OWNER = /^[A-Za-z0-9._-]+$/;
const SAFE_REF = /^[A-Za-z0-9._/-]+$/;

export type Provider = 'github' | 'gitlab';

export type ParsedRepo = {
  provider: Provider;
  host: string;
  owner: string;
  name: string;
  fullName: string;
  cloneUrl: string;
  webUrl: string;
  scheme: string;
};

function assertSafe(value: string, label: string): void {
  if (!SAFE_OWNER.test(value)) {
    throw new InvalidRepoError(
      `Invalid ${label}: "${value}". Only letters, digits, dot, dash and underscore are allowed.`,
    );
  }
}

/**
 * Accepts many repo URL shapes and returns a normalized descriptor:
 *   https://github.com/owner/repo(.git), git@github.com:owner/repo.git,
 *   github.com/owner/repo, GitLab subgroups (owner/sub/repo).
 */
export function parseRepoUrl(input: unknown): ParsedRepo {
  if (!input || typeof input !== 'string') {
    throw new InvalidRepoError('Repository URL is required.');
  }
  let raw = input.trim();

  if (raw.includes('\n') || raw.includes('\0') || raw.length > 500) {
    throw new InvalidRepoError('Repository URL looks invalid.');
  }

  raw = raw.replace(/\.git$/, '').replace(/\/+$/, '');

  let provider: Provider | null = null;
  let host: string;
  let repoPath: string;
  // Internal instances are often plain HTTP, so the scheme is preserved.
  let scheme = 'https';

  const sshMatch = raw.match(/^git@([^:]+):(.+)$/);
  const httpMatch = raw.match(/^(https?):\/\/([^/]+)\/(.+)$/);
  const bareMatch = raw.match(/^(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})\/(.+)$/i);

  if (sshMatch) {
    host = sshMatch[1];
    repoPath = sshMatch[2];
  } else if (httpMatch) {
    scheme = httpMatch[1];
    host = httpMatch[2].replace(/^www\./, '');
    repoPath = httpMatch[3];
  } else if (bareMatch) {
    host = bareMatch[1];
    repoPath = bareMatch[2];
  } else {
    throw new InvalidRepoError(
      'Use a full URL like https://github.com/owner/repo or git@gitlab.com:group/repo.git',
    );
  }

  repoPath = repoPath.replace(/[?#].*$/, '').replace(/\/+$/, '');
  host = host.toLowerCase();

  // Host decides the provider. Self-hosted GitLab / GitHub Enterprise keep the
  // same provider kind so OAuth endpoints can be derived from this host.
  provider = detectProvider(host);

  const segments = repoPath.split('/').filter(Boolean);
  if (segments.length < 2) {
    throw new InvalidRepoError('URL must include an owner and a repository name.');
  }
  for (const seg of segments) assertSafe(seg, 'repository path');

  const name = segments[segments.length - 1];
  const owner = segments.slice(0, -1).join('/');

  // Clone from the same host and scheme the user gave us.
  const cloneUrl = `${scheme}://${host}/${owner}/${name}.git`;
  const webUrl = `${scheme}://${host}/${owner}/${name}`;

  return { provider, host, scheme, owner, name, fullName: `${owner}/${name}`, cloneUrl, webUrl };
}

/**
 * Best-effort provider detection for a host. Self-hosted instances rarely carry
 * a predictable name, so we look for hints in the hostname and otherwise assume
 * GitLab, the most common self-hosted option. A per-host OAuth app registered
 * via OAUTH_CLIENTS makes the choice authoritative at login time.
 */
function detectProvider(host: string): Provider {
  if (host === 'gitlab.com' || host.startsWith('gitlab.')) return 'gitlab';
  if (host === 'github.com') return 'github';

  const labels = host.split('.');
  if (labels.includes('github')) return 'github';
  if (labels.includes('gitlab')) return 'gitlab';

  return 'gitlab';
}

/**
 * Allow callers that know the instance type (e.g. from stored config) to
 * reclassify a parsed repository without re-parsing.
 */
export function withProvider(repo: ParsedRepo, provider: Provider): ParsedRepo {
  return { ...repo, provider };
}

export function isValidRef(ref: unknown): boolean {
  return !ref || (typeof ref === 'string' && SAFE_REF.test(ref));
}
