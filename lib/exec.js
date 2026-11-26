import { spawn } from 'node:child_process';

const MAX_STDOUT = 24 * 1024 * 1024;
const MAX_STDERR = 4 * 1024 * 1024;

function trim(buf, max) {
  return buf.length > max ? buf.slice(-max) : buf;
}

/**
 * Run a command without a shell so user input can never be injected.
 * Resolves (never rejects) with { code, stdout, stderr, timedOut }.
 */
export function run(cmd, args, opts = {}) {
  const { cwd, timeoutMs = 0, env = {}, onLine, signal } = opts;
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(cmd, args, {
        cwd,
        env: { ...process.env, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({ code: -1, stdout: '', stderr: String(err?.message || err), timedOut: false });
      return;
    }

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const timer = timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          child.kill('SIGKILL');
        }, timeoutMs)
      : null;

    const onAbort = () => child.kill('SIGKILL');
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }

    const attach = (stream, isErr) => {
      let lineBuf = '';
      stream.on('data', (chunk) => {
        const text = chunk.toString('utf8');
        if (isErr) stderr = trim(stderr + text, MAX_STDERR);
        else stdout = trim(stdout + text, MAX_STDOUT);
        if (onLine) {
          lineBuf += text;
          const parts = lineBuf.split('\n');
          lineBuf = parts.pop();
          for (const line of parts) {
            if (line.trim()) {
              try {
                onLine(isErr ? 'stderr' : 'stdout', line);
              } catch {
                /* listener errors must never break the child */
              }
            }
          }
        }
      });
    };

    attach(child.stdout, false);
    attach(child.stderr, true);

    const finish = (code) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve({ code: timedOut ? 124 : code, stdout, stderr, timedOut });
    };

    child.on('error', (err) => {
      stderr = trim(stderr + String(err?.message || err), MAX_STDERR);
      finish(-1);
    });
    child.on('close', (code) => finish(code ?? -1));
  });
}

export function firstLine(text, fallback = '') {
  if (!text) return fallback;
  const line = String(text).trim().split('\n').find((l) => l.trim());
  return (line || fallback).slice(0, 300);
}
