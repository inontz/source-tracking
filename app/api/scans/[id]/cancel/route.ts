import { NextResponse } from 'next/server';
import { cancel } from '@/lib/pipeline';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  cancel(id);
  return NextResponse.json({ ok: true });
}
