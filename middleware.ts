import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';

const PROTECTED = ['/dashboard', '/new', '/scans', '/scan', '/credentials', '/settings'];

/**
 * Route gating. `getSessionCookie` only checks for the cookie's presence — it
 * does not validate the session, which is fine as a first gate because every
 * page and API re-checks with `auth.api.getSession` on the server.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Dev-only UI review bypass (AUTH_BYPASS=1). Never active in production.
  const bypass = process.env.NODE_ENV !== 'production' && process.env.AUTH_BYPASS === '1';
  const signedIn = bypass || Boolean(getSessionCookie(request));

  if (!signedIn && PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Everything except API routes, Next internals and static assets.
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|icon.svg).*)'],
};
