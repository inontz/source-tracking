import { NextResponse, type NextRequest } from 'next/server';
import { getScan, getFindings } from '@/lib/store';
import { renderReportHtml, renderMarkdown } from '@/lib/report';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scan = getScan(id);
  if (!scan) return NextResponse.json({ error: 'Scan not found' }, { status: 404 });

  const findings = getFindings(id, { limit: 100000 });
  const format = request.nextUrl.searchParams.get('format') || 'html';

  if (format === 'json') {
    return new NextResponse(JSON.stringify({ scan, findings }, null, 2), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="scan-${id.slice(0, 8)}.json"`,
      },
    });
  }

  if (format === 'markdown' || format === 'md') {
    return new NextResponse(renderMarkdown(scan, findings), {
      headers: {
        'content-type': 'text/markdown; charset=utf-8',
        'content-disposition': `attachment; filename="scan-${id.slice(0, 8)}.md"`,
      },
    });
  }

  return new NextResponse(renderReportHtml(scan, findings), {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}
