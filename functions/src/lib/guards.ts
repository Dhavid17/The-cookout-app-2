import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { defineBoolean } from 'firebase-functions/params';
import { db } from './core';

/** Admins must sign in with a second factor. Turn off only for local emulator testing. */
export const ADMIN_REQUIRE_MFA = defineBoolean('ADMIN_REQUIRE_MFA', { default: true });

export type Caller = { uid: string; token: NonNullable<CallableRequest['auth']>['token']; role: string; plan: string };

/** Signed in, email verified, not suspended (checked against the database, not just the token). */
export async function requireUser(req: CallableRequest): Promise<Caller> {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Please sign in.');
  if (req.auth.token.email_verified !== true) throw new HttpsError('permission-denied', 'Verify your email address first.');
  const snap = await db.doc(`users/${req.auth.uid}`).get();
  const u = snap.data();
  if (!u) throw new HttpsError('permission-denied', 'Account not found.');
  if (u.suspended === true || req.auth.token.suspended === true) throw new HttpsError('permission-denied', 'This account is suspended.');
  return { uid: req.auth.uid, token: req.auth.token, role: u.role ?? 'guest', plan: u.plan ?? 'free' };
}

/** Admin claim AND admin role in the database AND (by default) a second sign-in factor. */
export async function requireAdmin(req: CallableRequest): Promise<Caller> {
  const c = await requireUser(req);
  if (c.token.admin !== true || c.role !== 'admin') throw new HttpsError('permission-denied', 'Admins only.');
  if (ADMIN_REQUIRE_MFA.value() && !c.token.firebase?.sign_in_second_factor) {
    throw new HttpsError('permission-denied', 'Admins must sign in with two-step verification.');
  }
  return c;
}

/** Sensitive actions (deleting an account) need a sign-in within the last few minutes. */
export function requireRecentLogin(c: Caller, minutes = 5) {
  const authTime = Number(c.token.auth_time ?? 0) * 1000;
  if (Date.now() - authTime > minutes * 60_000) throw new HttpsError('unauthenticated', 'Please sign in again to confirm it’s you.');
}
