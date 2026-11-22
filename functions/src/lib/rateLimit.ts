import { HttpsError } from 'firebase-functions/v2/https';
import { db, Timestamp } from './core';

/**
 * Fixed-window limiter stored in Firestore (`rateLimits/{key}`), atomic via a transaction.
 * Configure a Firestore TTL policy on `rateLimits.expiresAt` so old windows are cleaned up.
 */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const ref = db.doc(`rateLimits/${key.replace(/[^A-Za-z0-9_:-]/g, '_').slice(0, 200)}`);
  const now = Date.now();
  const allowed = await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const d = s.data();
    if (!d || d.windowStart + windowSec * 1000 <= now) {
      tx.set(ref, { windowStart: now, count: 1, expiresAt: Timestamp.fromMillis(now + windowSec * 2000) });
      return true;
    }
    if (d.count >= limit) return false;
    tx.update(ref, { count: d.count + 1 });
    return true;
  });
  if (!allowed) throw new HttpsError('resource-exhausted', 'Too many requests. Please wait a moment and try again.');
}
