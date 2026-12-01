import { NextResponse, type NextRequest } from 'next/server';
import { parseRepoUrl, isValidRef, InvalidRepoError, type Provider } from '@/lib/repo';
import { createScan, getScan, listScans, countScans } from '@/lib/store';
import { enqueue } from '@/lib/pipeline';
import { validateToken, storeScanToken } from '@/lib/auth';
import { getSessionConnection } from '@/lib/connections';
import { findCredentialForUrl, credentialToken } from '@/lib/credentials';
import { sessionId } from '@/lib/session';
import { config } from '@/lib/config';
import { getAuth } from '@/lib/better-auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const limit = Math.min(100, Number(params.get('limit')) || 50);
  const offset = Number(params.get('offset')) || 0;
  return NextResponse.json({ scans: listScans({ limit, offset }), total: countScans() });
}

export async function POST(request: NextRequest) {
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

  if (body.ref && !isValidRef(body.ref)) {
    return NextResponse.json({ error: 'Invalid branch or ref name.' }, { status: 400 });
  }

  const tokenError = body.token !== undefined ? validateToken(body.token) : null;
  if (tokenError) return NextResponse.json({ error: tokenError }, { status: 400 });

  const token = typeof body.token === 'string' && body.token.trim() ? body.token.trim() : null;
  // No pasted token: reuse the credential whose base URL matches this repo.
  const matchedCredential = token ? null : findCredentialForUrl(repo.webUrl);
  const credentialTokenValue = matchedCredential ? credentialToken(matchedCredential) : null;
  const effectiveToken = token || credentialTokenValue;
  const mode = ['quick', 'standard', 'full'].includes(body.mode) ? body.mode : 'standard';

  const options = {
    mode,
    dockerfile: typeof body.dockerfile === 'string' ? body.dockerfile.slice(0, 300) : null,
    buildContext: typeof body.buildContext === 'string' ? body.buildContext.slice(0, 300) : null,
  };

  const sid = await sessionId();

  // A Better Auth sign-in carries the provider token, which is what lets a
  // private repo scan without a pasted PAT.
  const authSession = await getAuth().api.getSession({ headers: request.headers }).catch(() => null);
  const userId = authSession?.user?.id ?? null;

  const hasOAuth = userId
    ? Boolean(await getAccountTokenSafe(userId, repo.provider as Provider))
    : sid
      ? Boolean(getSessionConnection(sid, repo.provider as Provider, repo.host))
      : false;
  const envToken = repo.provider === 'gitlab' ? config.gitlabToken : config.githubToken;

  const scan = createScan({
    repo,
    ref: body.ref ?? null,
    options: options as any,
    needsToken: Boolean(effectiveToken) || hasOAuth || Boolean(envToken) || body.private === true,
    sessionId: sid,
    userId,
  });

  // The token is held in memory until the clone finishes; it is never persisted.
  storeScanToken(scan.id, effectiveToken);
  enqueue(scan.id);

  return NextResponse.json({ scan: getScan(scan.id) }, { status: 201 });
}

/** getAccountToken can throw on a malformed row; treat that as "no token". */
async function getAccountTokenSafe(userId: string, provider: Provider): Promise<string | null> {
  try {
    const { getAccountToken } = await import('@/lib/better-auth');
    return await getAccountToken(userId, provider);
  } catch {
    return null;
  }
}
