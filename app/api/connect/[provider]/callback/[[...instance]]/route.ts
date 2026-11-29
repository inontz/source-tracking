import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { exchangeCode, fetchRemoteUser, defaultHost, instanceFromPath } from '@/lib/oauth';
import {
  getSession, clearSessionOAuth, upsertConnection, linkSessionConnection,
} from '@/lib/connections';
import { safeEqual } from '@/lib/crypto';
import { config } from '@/lib/config';
import { htmlError } from '@/lib/oauth-html';
import type { Provider } from '@/lib/repo';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * OAuth callback. Self-hosted flows carry the instance host as a trailing path
 * segment: /api/connect/gitlab/callback/gitlab.acme.com
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ provider: string; instance?: string[] }> },
) {
  const { provider: raw, instance } = await params;
  const provider = raw as Provider;

  if (provider !== 'github' && provider !== 'gitlab') {
    return htmlError('ไม่รู้จัก provider นี้', 'รองรับเฉพาะ GitHub และ GitLab', '/new');
  }

  const store = await cookies();
  const sid = store.get(config.cookieName)?.value;
  const session = getSession(sid);
  const sp = request.nextUrl.searchParams;

  if (sp.get('error')) {
    return htmlError(
      'การเชื่อมต่อถูกยกเลิก',
      sp.get('error_description') || sp.get('error') || 'Provider returned an error',
      '/new',
    );
  }

  if (!session || !session.oauth_state) {
    return htmlError(
      'เซสชันหมดอายุ',
      'ลิงก์ยืนยันใช้ได้ครั้งเดียวและมีอายุจำกัด กรุณากลับไปกดเชื่อมต่อใหม่',
      '/new',
    );
  }

  // CSRF: the state in the URL must match the one we stored for this session.
  if (!safeEqual(sp.get('state') || '', session.oauth_state) || session.oauth_provider !== provider) {
    clearSessionOAuth(session.id);
    return htmlError(
      'คำขอไม่ถูกต้อง (state mismatch)',
      'ค่า state ไม่ตรงกับที่บันทึกไว้ อาจเป็นลิงก์เก่าหรือถูกปลอมแปลง กรุณาเริ่มเชื่อมต่อใหม่',
      '/new',
    );
  }

  const code = sp.get('code');
  const verifier = session.oauth_verifier;
  // Prefer the host stored at flow start; fall back to the path segment.
  const host = session.oauth_host || instanceFromPath(instance) || defaultHost(provider);
  clearSessionOAuth(session.id);

  if (!code) {
    return htmlError('ไม่ได้รับ authorization code', 'กรุณาลองเชื่อมต่อใหม่', '/new');
  }

  try {
    const token = await exchangeCode(request, provider, code, verifier, host);
    const user = await fetchRemoteUser(provider, token.accessToken, host);
    const connectionId = upsertConnection({ provider, host, token, user });
    linkSessionConnection(session.id, provider, connectionId);

    const suffix = host !== defaultHost(provider) ? `&instance=${encodeURIComponent(host)}` : '';
    return NextResponse.redirect(new URL(`/new?connected=${provider}${suffix}`, request.url), 302);
  } catch (err: any) {
    return htmlError('เชื่อมต่อไม่สำเร็จ', err?.message || 'ไม่สามารถแลก token ได้', '/new');
  }
}
