import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { deleteSession } from '@/lib/connections';
import { unlinkAllForSession } from '@/lib/connections';
import { config } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST() {
  const store = await cookies();
  const sid = store.get(config.cookieName)?.value;
  if (sid) {
    unlinkAllForSession(sid);
    deleteSession(sid);
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(config.cookieName, '', { path: '/', maxAge: 0 });
  return res;
}
