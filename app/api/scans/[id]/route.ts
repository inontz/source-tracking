import { NextResponse } from 'next/server';
import { getScan, deleteScan } from '@/lib/store';
import { cancel } from '@/lib/pipeline';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scan = getScan(id);
  if (!scan) return NextResponse.json({ error: 'Scan not found' }, { status: 404 });
  return NextResponse.json({ scan });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scan = getScan(id);
  if (!scan) return NextResponse.json({ error: 'Scan not found' }, { status: 404 });
  cancel(id);
  deleteScan(id);
  return NextResponse.json({ ok: true });
}
