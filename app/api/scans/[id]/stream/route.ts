import { NextResponse } from 'next/server';
import { getScan } from '@/lib/store';
import { subscribe, type BusEvent } from '@/lib/bus';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Server-Sent Events stream of scan progress. Subscribes to the in-process bus
 * (a globalThis singleton, so it sees events emitted by the scan worker).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scan = getScan(id);
  if (!scan) return NextResponse.json({ error: 'Scan not found' }, { status: 404 });

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;

      const send = (event: BusEvent | Record<string, unknown>) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          closed = true;
        }
      };

      // Send a snapshot first so a late subscriber is never out of sync.
      send({ type: 'snapshot', scan });

      const unsubscribe = subscribe(id, (event) => send(event));

      const keepAlive = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          closed = true;
        }
      }, 15000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(keepAlive);
        unsubscribe();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };

      // Stop streaming once the scan reaches a terminal state.
      const watcher = setInterval(() => {
        const fresh = getScan(id);
        if (!fresh || !['running', 'queued'].includes(fresh.status)) {
          clearInterval(watcher);
          // Give in-flight events a beat to flush, then close.
          setTimeout(cleanup, 250);
        }
      }, 1500);

      // Abort when the client disconnects.
      if (_request.signal) {
        _request.signal.addEventListener('abort', () => {
          clearInterval(watcher);
          cleanup();
        });
      }
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  });
}
