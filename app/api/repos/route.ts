import { NextResponse, type NextRequest } from 'next/server';
import { getAuth, getAccountToken, listAccounts } from '@/lib/better-auth';
import { providerDef } from '@/lib/oauth';
import { sessionId } from '@/lib/session';
import { listSessionConnections, freshAccessToken } from '@/lib/connections';
import { listCredentials, credentialToken, getCredential } from '@/lib/credentials';
import type { Provider } from '@/lib/repo';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export type RepoItem = {
  fullName: string;
  owner: string;
  name: string;
  private: boolean;
  url: string;
  provider: Provider;
  defaultBranch: string | null;
  updatedAt: string | null;
};

type Source = { provider: Provider; host: string; token: string; label: string };

/**
 * List repositories the visitor can reach. Sources, in order: Better Auth
 * OAuth accounts, OAuth connections attached to the scan session, and Git
 * credentials saved on the Credentials page. Nothing is cached and no token
 * leaves the server.
 */
export async function GET(request: NextRequest) {
  const search = (request.nextUrl.searchParams.get('q') || '').toLowerCase();
  const limit = Math.min(100, Number(request.nextUrl.searchParams.get('limit')) || 60);

  const sources = new Map<string, Source>();
  const add = (source: Source) => {
    if (!source.token) return;
    const key = `${source.provider}:${source.host.toLowerCase()}`;
    if (!sources.has(key)) sources.set(key, source);
  };

  const session = await getAuth().api.getSession({ headers: request.headers }).catch(() => null);
  if (session?.user) {
    for (const account of await listAccounts(session.user.id)) {
      const token = await getAccountToken(session.user.id, account.provider);
      const host = providerDef(account.provider).host;
      if (token) add({ provider: account.provider, host, token, label: 'login' });
    }
  }

  const sid = await sessionId();
  for (const connection of listSessionConnections(sid)) {
    const token = await freshAccessToken(connection);
    if (token) add({ provider: connection.provider, host: connection.host, token, label: 'oauth' });
  }

  for (const credential of listCredentials()) {
    const token = credentialToken(getCredential(credential.id));
    if (!token) continue;
    const provider = providerFromUrl(credential.base_url, credential.provider);
    const host = hostOf(credential.base_url);
    add({ provider, host, token, label: credential.name });
  }

  const results: RepoItem[] = [];
  for (const source of sources.values()) {
    try {
      const items = source.provider === 'github'
        ? await fetchGithubRepos(source.token, source.host, limit)
        : await fetchGitlabRepos(source.token, source.host, limit);
      results.push(...items);
    } catch {
      // One failing provider must not break the whole list.
    }
  }

  const deduped = new Map(results.map((r) => [`${r.provider}:${r.url}`, r]));
  const filtered = search
    ? [...deduped.values()].filter((r) => r.fullName.toLowerCase().includes(search))
    : [...deduped.values()];

  return NextResponse.json({
    repos: filtered
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, limit),
    accounts: [...new Set([...sources.values()].map((s) => s.provider))].map((provider) => ({ provider })),
  });
}

function hostOf(url: string): string {
  try {
    return new URL(url.includes('://') ? url : `https://${url}`).host.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

function providerFromUrl(url: string, fallback: string): Provider {
  const host = hostOf(url);
  if (fallback === 'github' || fallback === 'gitlab') return fallback;
  if (host.includes('github')) return 'github';
  return 'gitlab';
}

async function fetchGithubRepos(token: string, host: string, perPage: number): Promise<RepoItem[]> {
  const apiBase = host === 'github.com' ? 'https://api.github.com' : `https://${host}/api/v3`;
  const res = await fetch(
    `${apiBase}/user/repos?per_page=${perPage}&sort=updated&affiliation=owner,collaborator,organization_member`,
    {
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'user-agent': 'source-tracking',
      },
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!res.ok) return [];
  const data: any[] = await res.json();
  return data.map((r) => ({
    fullName: r.full_name,
    owner: r.owner?.login ?? r.full_name.split('/')[0],
    name: r.name,
    private: Boolean(r.private),
    url: r.html_url,
    provider: 'github' as const,
    defaultBranch: r.default_branch ?? null,
    updatedAt: r.updated_at ?? null,
  }));
}

async function fetchGitlabRepos(token: string, host: string, perPage: number): Promise<RepoItem[]> {
  const res = await fetch(
    `https://${host}/api/v4/projects?membership=true&per_page=${perPage}&order_by=last_activity_at&simple=true`,
    {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!res.ok) return [];
  const data: any[] = await res.json();
  return data.map((p) => ({
    fullName: p.path_with_namespace,
    owner: String(p.path_with_namespace || '').split('/').slice(0, -1).join('/'),
    name: p.path ?? p.name,
    private: p.visibility !== 'public',
    url: p.web_url,
    provider: 'gitlab' as const,
    defaultBranch: p.default_branch ?? null,
    updatedAt: p.last_activity_at ?? null,
  }));
}
