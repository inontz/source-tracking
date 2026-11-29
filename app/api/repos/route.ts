import { NextResponse, type NextRequest } from 'next/server';
import { getAuth, getAccountToken, listAccounts } from '@/lib/better-auth';
import { providerDef } from '@/lib/oauth';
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

/**
 * List repositories the signed-in user can reach, using the token captured at
 * login. Nothing is cached; the token never leaves the server.
 */
export async function GET(request: NextRequest) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: 'ต้องเข้าสู่ระบบก่อน' }, { status: 401 });
  }

  const accounts = await listAccounts(session.user.id);
  if (accounts.length === 0) {
    return NextResponse.json({ repos: [], accounts: [], reason: 'no_account' });
  }

  const search = (request.nextUrl.searchParams.get('q') || '').toLowerCase();
  const limit = Math.min(100, Number(request.nextUrl.searchParams.get('limit')) || 60);

  const results: RepoItem[] = [];

  for (const account of accounts) {
    const token = await getAccountToken(session.user.id, account.provider);
    if (!token) continue;

    try {
      const items = account.provider === 'github'
        ? await fetchGithubRepos(token, limit)
        : await fetchGitlabRepos(token, limit);
      results.push(...items);
    } catch {
      // A single provider failing must not break the whole list.
    }
  }

  const filtered = search
    ? results.filter((r) => r.fullName.toLowerCase().includes(search))
    : results;

  return NextResponse.json({
    repos: filtered
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, limit),
    accounts: accounts.map((a) => ({ provider: a.provider })),
  });
}

async function fetchGithubRepos(token: string, perPage: number): Promise<RepoItem[]> {
  const def = providerDef('github');
  const res = await fetch(
    `${def.baseUrl}/user/repos?per_page=${perPage}&sort=updated&affiliation=owner,collaborator,organization_member`,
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

async function fetchGitlabRepos(token: string, perPage: number): Promise<RepoItem[]> {
  const def = providerDef('gitlab');
  const res = await fetch(
    `${def.baseUrl}/api/v4/projects?membership=true&per_page=${perPage}&order_by=last_activity_at&simple=true`,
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
