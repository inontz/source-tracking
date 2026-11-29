import { NextResponse, type NextRequest } from 'next/server';
import { getEvents } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const after = Number(request.nextUrl.searchParams.get('after')) || 0;
  return NextResponse.json({ events: getEvents(id, after) });
}
