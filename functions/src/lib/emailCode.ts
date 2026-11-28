/** Pure helpers for one-time email codes, kept separate so they can be unit tested. */
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export const CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_ATTEMPTS = 5;

/** A uniformly random 6-digit code (crypto RNG, leading zeros allowed). */
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

/** Codes are stored only as an HMAC bound to the account, so a database leak doesn't reveal them. */
export const hashCode = (uid: string, code: string, pepper: string) => createHmac('sha256', pepper).update(`${uid}:${code}`).digest('hex');

export type CodeDoc = { hash: string; expiresAt: number; attempts: number };
export type Check = 'ok' | 'expired' | 'locked' | 'wrong' | 'missing';

export function checkCode(doc: CodeDoc | undefined, uid: string, code: string, pepper: string, now = Date.now()): Check {
  if (!doc) return 'missing';
  if (doc.attempts >= MAX_ATTEMPTS) return 'locked';
  if (now > doc.expiresAt) return 'expired';
  if (!/^\d{6}$/.test(code)) return 'wrong';
  const a = Buffer.from(doc.hash, 'hex');
  const b = Buffer.from(hashCode(uid, code, pepper), 'hex');
  return a.length === b.length && timingSafeEqual(a, b) ? 'ok' : 'wrong';
}

export function emailHtml(name: string, code: string) {
  const safe = name.replace(/[<>&"']/g, '');
  return `<!doctype html><html><body style="margin:0;background:#FFF4EC;font-family:Helvetica,Arial,sans-serif;color:#1B1410">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:440px;background:#ffffff;border-radius:20px;padding:32px">
<tr><td style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#F5267F;font-weight:bold">The Cookout</td></tr>
<tr><td style="padding-top:12px;font-size:24px;font-weight:bold">Your code, ${safe || 'friend'}</td></tr>
<tr><td style="padding-top:8px;font-size:15px;color:#5A4B40">Enter this in the app to verify your email. It expires in 10 minutes.</td></tr>
<tr><td style="padding:24px 0;font-size:40px;letter-spacing:12px;font-weight:bold;text-align:center">${code}</td></tr>
<tr><td style="font-size:13px;color:#8A7B70">Didn’t sign up for The Cookout? Ignore this email — nothing happens without the code. We’ll never ask you for it.</td></tr>
</table></td></tr></table></body></html>`;
}
