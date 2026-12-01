import 'server-only'
import { headers } from 'next/headers'
import { getAuth } from '@/lib/better-auth'
import { devBypassEnabled, devBypassSession } from '@/lib/dev-auth'

/** Server-side session lookup used by pages and server actions. */
export async function getSession() {
  if (devBypassEnabled) return devBypassSession() as any
  return getAuth().api.getSession({ headers: await headers() })
}

/**
 * The id of the visitor's scan session (separate from the Better Auth login
 * session). Used to bind a scan to an owner when it starts.
 */
export async function sessionId(): Promise<string | null> {
  const { cookies } = await import('next/headers');
  const { getSession: getScanSession } = await import('@/lib/connections');
  const { config } = await import('@/lib/config');

  const store = await cookies();
  const id = store.get(config.cookieName)?.value;
  if (!id) return null;
  const found = getScanSession(id);
  return found ? found.id : null;
}
