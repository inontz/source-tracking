import { NextResponse } from 'next/server';
import { listSessionConnections, unlinkSessionConnection } from '@/lib/connections';
import { configuredProviders } from '@/lib/oauth';
import { sessionId } from '@/lib/session';
import { config } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const sid = await sessionId();
  const connections = listSessionConnections(sid).map((c) => ({
    provider: c.provider,
    host: c.host,
    remoteUser: c.remoteUser,
    displayName: c.displayName,
    avatarUrl: c.avatarUrl,
    scope: c.scope,
    expiresAt: c.expiresAt,
  }));

  return NextResponse.json({
    connections,
    available: configuredProviders(),
    serverTokens: {
      github: Boolean(config.githubToken),
      gitlab: Boolean(config.gitlabToken),
    },
  });
}

export async function DELETE(request: Request) {
  const provider = new URL(request.url).searchParams.get('provider');
  const sid = await sessionId();
  if (sid && (provider === 'github' || provider === 'gitlab')) {
    unlinkSessionConnection(sid, provider);
  }
  return NextResponse.json({ ok: true });
}
