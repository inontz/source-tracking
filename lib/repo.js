export class InvalidRepoError extends Error {}

const SAFE_OWNER = /^[A-Za-z0-9._-]+$/;
const SAFE_REF = /^[A-Za-z0-9._\/-]+$/;

function assertSafe(value, label) {
  if (!SAFE_OWNER.test(value)) {
    throw new InvalidRepoError(`Invalid ${label}: "${value}". Only letters, digits, dot, dash and underscore are allowed.`);
  }
}

/**
 * Accepts many repo URL shapes and returns a normalized descriptor:
 *   https://github.com/owner/repo(.git), git@github.com:owner/repo.git,
 *   github.com/owner/repo, GitLab subgroups (owner/sub/repo).
 */
export function parseRepoUrl(input) {
  if (!input || typeof input !== 'string') {
    throw new InvalidRepoError('Repository URL is required.');
  }
  let raw = input.trim();

  if (raw.includes('\n') || raw.includes('\0') || raw.length > 500) {
    throw new InvalidRepoError('Repository URL looks invalid.');
  }

  raw = raw.replace(/\.git$/, '').replace(/\/+$/, '');

  let provider = null;
  let host = null;
  let repoPath = null;

  const sshMatch = raw.match(/^git@([^:]+):(.+)$/);
  const httpsMatch = raw.match(/^https?:\/\/([^/]+)\/(.+)$/);
  const bareMatch = raw.match(/^(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})\/(.+)$/i);

  if (sshMatch) {
    host = sshMatch[1];
    repoPath = sshMatch[2];
  } else if (httpsMatch) {
    host = httpsMatch[1].replace(/^www\./, '');
    repoPath = httpsMatch[2];
  } else if (bareMatch) {
    host = bareMatch[1];
    repoPath = bareMatch[2];
  } else {
    throw new InvalidRepoError('Use a full URL like https://github.com/owner/repo or git@gitlab.com:group/repo.git');
  }

  repoPath = repoPath.replace(/[?#].*$/, '').replace(/\/+$/, '');

  if (host === 'github.com') provider = 'github';
  else if (host === 'gitlab.com' || host.startsWith('gitlab.')) provider = 'gitlab';
  else throw new InvalidRepoError('Only GitHub and GitLab repositories are supported.');

  const segments = repoPath.split('/').filter(Boolean);
  if (segments.length < 2) {
    throw new InvalidRepoError('URL must include an owner and a repository name.');
  }
  for (const seg of segments) assertSafe(seg, 'repository path');

  const name = segments[segments.length - 1];
  const owner = segments.slice(0, -1).join('/');

  let cloneUrl;
  let webUrl;
  if (provider === 'github') {
    cloneUrl = `https://github.com/${owner}/${name}.git`;
    webUrl = `https://github.com/${owner}/${name}`;
  } else {
    cloneUrl = `https://${host}/${owner}/${name}.git`;
    webUrl = `https://${host}/${owner}/${name}`;
  }

  return { provider, host, owner, name, fullName: `${owner}/${name}`, cloneUrl, webUrl };
}

export function isValidRef(ref) {
  return !ref || SAFE_REF.test(ref);
}
