import { EventEmitter } from 'node:events';

// In-process bus: scans emit progress/log events, SSE clients subscribe.
export const bus = new EventEmitter();
bus.setMaxListeners(0);

export function emit(scanId, type, payload = {}) {
  bus.emit(`scan:${scanId}`, { type, ...payload, ts: new Date().toISOString() });
}

export function subscribe(scanId, listener) {
  const channel = `scan:${scanId}`;
  bus.on(channel, listener);
  return () => bus.off(channel, listener);
}
