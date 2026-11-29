import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import {
  buildAuthorizeUrl, pkceVerifier, providerDef, defaultHost,
} from '@/lib/oauth';
import { createSession, getSession, setSessionOAuth } from '@/lib/connections';
import { config } from '@/lib/config';
import { htmlError } from '@/lib/oauth-html';
import type { Provider } from '@/lib/repo';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Start the OAuth flow. `?instance=gitlab.acme.com` targets a self-hosted
 * instance; without it the provider's default host is used.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider: raw } = await params;
  const provider = raw as Provider;

  if (provider !== 'github' && provider !== 'gitlab') {
    return htmlError('ไม่รู้จัก provider นี้', 'รองรับเฉพาะ GitHub และ GitLab', '/new');
  }

  const requestedInstance = request.nextUrl.searchParams.get('instance');
  const host = requestedInstance ? requestedInstance.toLowerCase() : undefined;
  const def = providerDef(provider, host);

  if (!def.configured) {
    const where = host && host !== defaultHost(provider) ? ` สำหรับ ${host}` : '';
    return htmlError(
      'ยังไม่ได้ตั้งค่า OAuth App',
      `ต้องลงทะเบียน OAuth App${where} ก่อน แล้วตั้ง ${provider.toUpperCase()}_CLIENT_ID/SECRET ` +
      `หรือเพิ่มรายการใน OAUTH_CLIENTS`,
      '/new',
    );
  }

  // A session is required so the CSRF state survives the redirect round-trip.
  const store = await cookies();
  const existingId = store.get(config.cookieName)?.value;
  const existing = getSession(existingId);
  const sessionId = existing ? existing.id : createSession();

  const state = pkceVerifier();
  const verifier = def.usePkce ? pkceVerifier() : null;
  setSessionOAuth(sessionId, { state, provider, host: def.host, verifier });

  const url = buildAuthorizeUrl(request, provider, state, verifier, def.host);
  const res = NextResponse.redirect(url, 302);

  if (!existing) {
    res.cookies.set(config.cookieName, sessionId, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: Math.floor(config.sessionTtlMs / 1000),
      secure: process.env.NODE_ENV === 'production',
    });
  }
  return res;
}
