/**
 * Email verification with a 6-digit code.
 *
 * sendEmailCode   – signed-in but unverified user asks for a code. A fresh random code is emailed (Resend); only an
 *                   HMAC of it is stored, it expires in 10 minutes and allows 5 tries. 1 per minute, 6 per hour.
 * verifyEmailCode – checks the code in constant time; on success Firebase Auth marks the email verified, which the
 *                   database rules and every function require before anything else works.
 */
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { defineSecret, defineString } from 'firebase-functions/params';
import { getAuth } from 'firebase-admin/auth';
import { z } from 'zod';
import { db, FieldValue } from '../lib/core';
import { log } from '../lib/log';
import { rateLimit } from '../lib/rateLimit';
import { parse } from '../lib/validate';
import { CODE_TTL_MS, MAX_ATTEMPTS, checkCode, emailHtml, hashCode, newCode, type CodeDoc } from '../lib/emailCode';

export const RESEND_API_KEY = defineSecret('RESEND_API_KEY');
export const EMAIL_CODE_PEPPER = defineSecret('EMAIL_CODE_PEPPER');
const EMAIL_FROM = defineString('EMAIL_FROM', { default: 'The Cookout <verify@thecookout.app>' });

function signedIn(req: CallableRequest) {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Please sign in again.');
  return req.auth;
}

export const sendEmailCode = onCall({ cors: false, secrets: [RESEND_API_KEY, EMAIL_CODE_PEPPER] }, async (req) => {
  const a = signedIn(req);
  const user = await getAuth().getUser(a.uid);
  if (user.emailVerified) return { alreadyVerified: true };
  if (!user.email) throw new HttpsError('failed-precondition', 'This account has no email address.');
  await rateLimit(`emailCode:min:${a.uid}`, 1, 60);
  await rateLimit(`emailCode:hour:${a.uid}`, 6, 3600);
  const code = newCode();
  await db.doc(`emailCodes/${a.uid}`).set({ hash: hashCode(a.uid, code, EMAIL_CODE_PEPPER.value()), expiresAt: Date.now() + CODE_TTL_MS, attempts: 0, sentAt: FieldValue.serverTimestamp() });
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY.value()}`, 'Content-Type': 'application/json', 'Idempotency-Key': `code-${a.uid}-${Date.now()}` },
    body: JSON.stringify({
      from: EMAIL_FROM.value(), to: [user.email], subject: `${code} is your Cookout code`,
      html: emailHtml(user.displayName ?? '', code), text: `Your Cookout verification code is ${code}. It expires in 10 minutes. If you didn’t sign up, ignore this email.`,
    }),
  });
  if (!res.ok) {
    log.error('verification email failed', { status: res.status });
    throw new HttpsError('unavailable', 'We couldn’t send the email right now. Try again in a minute.');
  }
  return { sent: true, expiresInSec: CODE_TTL_MS / 1000 };
});

export const verifyEmailCode = onCall({ cors: false, secrets: [EMAIL_CODE_PEPPER] }, async (req) => {
  const a = signedIn(req);
  const { code } = parse(z.object({ code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.') }).strict(), req.data);
  await rateLimit(`emailVerify:${a.uid}`, 20, 3600);
  const ref = db.doc(`emailCodes/${a.uid}`);
  const result = await db.runTransaction(async (tx) => {
    const doc = (await tx.get(ref)).data() as CodeDoc | undefined;
    const r = checkCode(doc, a.uid, code, EMAIL_CODE_PEPPER.value());
    if (r === 'wrong') tx.update(ref, { attempts: FieldValue.increment(1) });
    if (r === 'ok' || r === 'expired') tx.delete(ref);
    return { r, left: doc ? MAX_ATTEMPTS - doc.attempts - 1 : 0 };
  });
  if (result.r === 'ok') {
    await getAuth().updateUser(a.uid, { emailVerified: true });
    return { verified: true };
  }
  const msg = {
    missing: 'Ask for a new code first.', expired: 'That code expired. We can send you a new one.',
    locked: 'Too many wrong tries. Ask for a new code.', wrong: result.left > 0 ? `That code isn’t right. ${result.left} ${result.left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong tries. Ask for a new code.',
  }[result.r];
  throw new HttpsError('invalid-argument', msg);
});
