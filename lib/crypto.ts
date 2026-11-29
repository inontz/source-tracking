import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config';

// Tokens are encrypted at rest with AES-256-GCM. The key is derived from a
// server secret; when no secret is configured we generate one once and store
// it next to the database with owner-only permissions.
let cachedKey: Buffer | null = null;

function loadKey(): Buffer {
  if (cachedKey) return cachedKey;

  let secret = config.tokenSecret;
  if (!secret) {
    const keyFile = path.join(config.dataDir, '.token-key');
    try {
      secret = fs.readFileSync(keyFile, 'utf8').trim();
    } catch {
      secret = crypto.randomBytes(32).toString('hex');
      fs.mkdirSync(config.dataDir, { recursive: true });
      fs.writeFileSync(keyFile, secret, { mode: 0o600 });
    }
  }
  cachedKey = crypto.scryptSync(secret, 'source-tracking-token-v1', 32);
  return cachedKey;
}

export function encrypt(plaintext: string | null | undefined): string | null {
  if (!plaintext) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', loadKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

export function decrypt(payload: string | null | undefined): string | null {
  if (!payload) return null;
  try {
    const buf = Buffer.from(payload, 'base64');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', loadKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function randomId(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/** Constant-time comparison for CSRF state values. */
export function safeEqual(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
