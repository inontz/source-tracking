import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth } from '@/lib/better-auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// The handler needs the real instance: passing a Proxy breaks its internal
// function checks once the route is bundled.
export const { GET, POST } = toNextJsHandler(getAuth());
