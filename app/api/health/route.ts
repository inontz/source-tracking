import { NextResponse } from 'next/server';
import pkg from '@/package.json';
import { config, STAGES, STAGE_LABELS } from '@/lib/config';
import { dockerHealth } from '@/lib/docker';
import { queueDepth } from '@/lib/pipeline';
import { configuredProviders } from '@/lib/oauth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const docker = await dockerHealth();
  return NextResponse.json({
    ok: true,
    docker,
    queue: queueDepth(),
    stages: STAGES.map((key) => ({ key, label: STAGE_LABELS[key] })),
    oauth: { enabled: configuredProviders() },
    serverTokens: {
      github: Boolean(config.githubToken),
      gitlab: Boolean(config.gitlabToken),
    },
    version: pkg.version,
  });
}
