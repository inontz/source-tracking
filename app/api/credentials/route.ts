import { NextResponse } from 'next/server';
import { createCredential, listCredentials } from '@/lib/credentials';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  try {
    return NextResponse.json({ credentials: listCredentials() });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to list credentials' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  try {
    const credential = createCredential(body);
    return NextResponse.json({ credential }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to create credential' }, { status: 400 });
  }
}
