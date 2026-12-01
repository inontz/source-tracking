import { NextResponse } from 'next/server';
import { deleteCredential, updateCredential } from '@/lib/credentials';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  try {
    const credential = updateCredential(id, body);
    if (!credential) return NextResponse.json({ error: 'Credential not found' }, { status: 404 });
    return NextResponse.json({ credential });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update credential' }, { status: 400 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  deleteCredential(id);
  return NextResponse.json({ ok: true });
}
