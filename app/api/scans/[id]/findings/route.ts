import { NextResponse, type NextRequest } from 'next/server';
import { getScan, getFindings, countFindings, getAllFindings } from '@/lib/store';
import { summarize } from '@/lib/severity';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scan = getScan(id);
  if (!scan) return NextResponse.json({ error: 'Scan not found' }, { status: 404 });

  const params2 = request.nextUrl.searchParams;
  const severity = params2.get('severity') || undefined;
  const category = params2.get('category') || undefined;

  const findings = getFindings(id, {
    severity,
    category,
    limit: Math.min(500, Number(params2.get('limit')) || 100),
    offset: Number(params2.get('offset')) || 0,
  });
  const total = countFindings(id, { severity, category });

  // While a scan is still running the stored stats lag behind; compute live
  // numbers so the UI never shows zero counts next to real findings.
  const liveStats = scan.status === 'running' || scan.status === 'queued'
    ? summarize(getAllFindings(id))
    : scan.stats;

  return NextResponse.json({ findings, total, stats: liveStats });
}
