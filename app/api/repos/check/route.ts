import { NextResponse } from 'next/server';
import { parseRepoUrl, InvalidRepoError } from '@/lib/repo';
import { validateToken } from '@/lib/auth';
import { getAuth, getAccountToken, listAccounts } from '@/lib/better-auth';
import { getSessionConnection, freshAccessToken } from '@/lib/connections';
import { findCredentialForUrl, credentialToken } from '@/lib/credentials';
import { sessionId } from '@/lib/session';
import { config } from '@/lib/config';
import { providerDef } from '@/lib/oauth';
import type { RepoCheck, RepoCheckStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Pre-flight check for the scan dialog. Uses the same credential priority as
 * the scan itself (manual token > Better Auth login > session OAuth > env),
 * asks the provider API about the repo, and returns only booleans/messages —
 * the token is never echoed back to the browser.
 */
export async function POST(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  let repo;
  try {
    repo = parseRepoUrl(body.repoUrl);
  } catch (err) {
    if (err instanceof InvalidRepoError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  const manual = typeof body.token === 'string' ? body.token.trim() : '';
  if (manual) {
    const tokenError = validateToken(manual);
    if (tokenError) return NextResponse.json({ error: tokenError }, { status: 400 });
  }

  let token = manual;
  let source = manual ? 'token' : 'none';
  const matchedCredential = manual ? null : findCredentialForUrl(repo.webUrl);
  const credentialName = matchedCredential?.name || '';

  if (!token && matchedCredential) {
    const stored = credentialToken(matchedCredential);
    if (stored) {
      token = stored;
      source = 'credential';
    }
  }

  if (!token) {
    const authSession = await getAuth().api.getSession({ headers: request.headers }).catch(() => null);
    if (authSession?.user?.id) {
      const t = await getAccountTokenSafe(authSession.user.id, repo.provider);
      if (t) { token = t; source = 'login'; }
    }
  }
  if (!token) {
    const sid = await sessionId();
    const t = await freshAccessToken(getSessionConnection(sid, repo.provider, repo.host));
    if (t) { token = t; source = 'oauth'; }
  }
  if (!token) {
    const envToken = repo.provider === 'gitlab' ? config.gitlabToken : config.githubToken;
    if (envToken) { token = envToken; source = 'server'; }
  }

  const def = providerDef(repo.provider, repo.host, repo.scheme === 'http' ? 'http' : 'https');

  // If OAuth login was not used, derive the OAuth base URL from the repository
  // host the visitor typed instead of the provider's global default instance.
  const authSession = await getAuth().api.getSession({ headers: request.headers }).catch(() => null);
  const linked = authSession?.user?.id
    ? (await listAccounts(authSession.user.id)).find((a) => a.provider === repo.provider)
    : null;
  const oauth = {
    provider: repo.provider,
    host: def.host,
    baseUrl: def.baseUrl,
    configured: def.configured,
    url: `/api/connect/${repo.provider}/start?instance=${encodeURIComponent(def.host)}`,
    viaLogin: Boolean(linked),
  };
  const apiBase = repo.provider === 'github'
    ? (repo.host === 'github.com' ? 'https://api.github.com' : `${def.baseUrl}/api/v3`)
    : `${def.baseUrl}/api/v4`;
  const endpoint = repo.provider === 'github'
    ? `${apiBase}/repos/${repo.owner}/${repo.name}`
    : `${apiBase}/projects/${encodeURIComponent(repo.fullName)}`;

  const headers: Record<string, string> = {
    accept: repo.provider === 'github' ? 'application/vnd.github+json' : 'application/json',
    'user-agent': 'source-tracking',
  };
  if (token) headers.authorization = `Bearer ${token}`;

  let status = 0;
  let visibility: 'public' | 'private' | 'unknown' = 'unknown';
  let canRead = false;
  let detail = '';

  try {
    const res = await fetch(endpoint, { headers, signal: AbortSignal.timeout(12000), cache: 'no-store' });
    status = res.status;
    if (res.ok) {
      const data: any = await res.json();
      canRead = true;
      visibility = repo.provider === 'github'
        ? (data.private ? 'private' : 'public')
        : (data.visibility === 'public' ? 'public' : 'private');
    } else if (status === 401) detail = 'token ไม่ถูกต้องหรือหมดอายุ';
    else if (status === 403) detail = 'token ไม่มีสิทธิ์อ่าน repository นี้';
    else if (status === 404) detail = token ? 'ไม่พบ repository หรือ token ไม่มีสิทธิ์' : 'ไม่พบ repository (อาจเป็น private)';
    else detail = `provider ตอบกลับ HTTP ${status}`;
  } catch {
    detail = 'ไม่สามารถติดต่อ provider ได้ (ตรวจสอบ network หรือ self-hosted instance)';
  }

  const statusOf = (ok: boolean): RepoCheckStatus => (ok ? 'pass' : 'fail');
  const reachable: RepoCheck['checks']['reachable'] = {
    status: statusOf(status > 0),
    message: status > 0 ? `ติดต่อ ${def.label} สำเร็จ (HTTP ${status})` : detail,
  };
  const authLabel: Record<string, string> = {
    none: 'ไม่มีการยืนยันตัวตน', token: 'Personal Access Token', login: 'บัญชีที่เข้าสู่ระบบ',
    oauth: 'OAuth ที่เชื่อมไว้', server: 'token ของเซิร์ฟเวอร์',
    credential: credentialName ? `credential "${credentialName}"` : 'credential ที่บันทึกไว้',
  };
  const authentication: RepoCheck['checks']['authentication'] = {
    status: canRead && token ? 'pass' : canRead ? 'pass' : status === 404 && !token ? 'warn' : 'fail',
    source,
    message: canRead
      ? (token ? `ใช้ ${authLabel[source] || source} สำเร็จ` : 'เข้าถึงได้โดยไม่ต้องยืนยันตัวตน (public)')
      : (status === 404 && !token ? 'อาจเป็น repository ส่วนตัว — ต้องยืนยันตัวตน' : detail),
  };
  const permission: RepoCheck['checks']['permission'] = {
    status: statusOf(canRead),
    message: canRead ? 'สามารถอ่านและ clone repository นี้ได้' : detail || 'ไม่มีสิทธิ์อ่าน repository นี้',
  };
  const visibilityCheck: RepoCheck['checks']['visibility'] = {
    status: visibility === 'public' || canRead ? 'pass' : 'warn',
    message: visibility === 'public'
      ? 'Public repository'
      : visibility === 'private'
        ? (canRead ? 'Private repository — เข้าถึงด้วย token ได้' : 'Private repository — ต้องมี token')
        : 'ไม่ทราบ visibility',
  };

  return NextResponse.json({
    repo: { fullName: repo.fullName, provider: repo.provider, host: repo.host, url: repo.webUrl },
    checks: { reachable, authentication, permission, visibility: visibilityCheck },
    ready: canRead,
    needsAuth: !canRead && (source === 'none' || status === 401),
    credential: matchedCredential
      ? { id: matchedCredential.id, name: matchedCredential.name, baseUrl: matchedCredential.base_url }
      : null,
    oauth: oauth.configured ? oauth : null,
  } satisfies RepoCheck);
}

async function getAccountTokenSafe(userId: string, provider: 'github' | 'gitlab'): Promise<string | null> {
  try {
    return await getAccountToken(userId, provider);
  } catch {
    return null;
  }
}
