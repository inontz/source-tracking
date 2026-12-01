import { NextResponse } from 'next/server';
import { getRunnerSettings, saveRunnerSettings, DEFAULT_RUNNER_SETTINGS } from '@/lib/runner-settings';
import { dockerHealth } from '@/lib/docker';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const settings = getRunnerSettings();
  const docker = await dockerHealth().catch((err) => ({
    ok: false,
    host: settings.dockerHost,
    version: null,
    error: String(err?.message || err),
  }));
  return NextResponse.json({ settings, defaults: DEFAULT_RUNNER_SETTINGS, docker });
}

export async function PUT(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const settings = saveRunnerSettings(body);
  const docker = await dockerHealth().catch((err) => ({
    ok: false,
    host: settings.dockerHost,
    version: null,
    error: String(err?.message || err),
  }));
  return NextResponse.json({ settings, docker });
}
