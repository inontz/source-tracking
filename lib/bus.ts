import { EventEmitter } from 'node:events';

/**
 * In-process bus: scans emit progress/log events, SSE routes subscribe.
 *
 * Next.js evaluates each route in its own module instance, so the emitter must
 * be pinned to globalThis — otherwise a scan started by one route would never
 * reach the SSE route handling that scan's stream.
 */
type Bus = EventEmitter & { __stBus?: true };

const globalRef = globalThis as typeof globalThis & { __stScannerBus?: Bus };

if (!globalRef.__stScannerBus) {
  const emitter = new EventEmitter() as Bus;
  emitter.setMaxListeners(0);
  emitter.__stBus = true;
  globalRef.__stScannerBus = emitter;
}

export const bus = globalRef.__stScannerBus;

export type BusEvent = {
  type: string;
  ts: string;
  [key: string]: unknown;
};

export function emit(scanId: string, type: string, payload: Record<string, unknown> = {}): void {
  bus.emit(`scan:${scanId}`, { type, ...payload, ts: new Date().toISOString() });
}

export function subscribe(scanId: string, listener: (event: BusEvent) => void): () => void {
  const channel = `scan:${scanId}`;
  bus.on(channel, listener);
  return () => bus.off(channel, listener);
}
