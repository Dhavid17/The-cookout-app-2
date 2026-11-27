/**
 * Staff sign-in. A console session needs: a verified email, the `admin` claim (set only by setUserRole or the
 * bootstrap script) and two-step sign-in with an authenticator app. Anyone else stops at "No access".
 * Sessions live only in this browser tab and lock after IDLE_LOCK_MIN minutes without activity.
 */
import { useSyncExternalStore } from 'react';
import type { MultiFactorResolver, TotpSecret } from 'firebase/auth';
import { IDLE_LOCK_MIN, LIVE } from '@/config';
import { startData, stopData } from '@/data/store';

export type Session =
  | { state: 'loading' }
  | { state: 'signedOut'; note?: string }
  | { state: 'mfa'; resolver: MultiFactorResolver }
  | { state: 'enroll'; email: string }
  | { state: 'denied'; email: string; reason: string }
  | { state: 'ready'; uid: string; email: string; name: string };

let session: Session = { state: 'loading' };
const subs = new Set<() => void>();
const set = (s: Session) => { session = s; subs.forEach((f) => f()); };
export const useSession = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => session);

const authErr = (e: unknown) => {
  const code = (e as { code?: string }).code ?? '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) return 'That email and password don’t match a team account.';
  if (/too-many-requests/.test(code)) return 'Too many tries. Wait a few minutes, or reset your password.';
  if (/invalid-verification-code|invalid-totp/.test(code)) return 'That code didn’t work. Use the newest 6-digit code from your app.';
  if (/network/.test(code)) return 'No connection. Check your internet and try again.';
  return 'Couldn’t sign you in. Please try again.';
};

export async function initSession() {
  if (!LIVE) { set({ state: 'signedOut' }); return; }
  const { fb } = await import('@/lib/firebase');
  const { onAuthStateChanged, multiFactor } = await import('firebase/auth');
  const { auth } = fb();
  onAuthStateChanged(auth, async (user) => {
    if (!user) { stopData(); if (session.state !== 'mfa') set({ state: 'signedOut', note: session.state === 'ready' ? (session as { note?: string }).note : undefined }); return; }
    const token = await user.getIdTokenResult(true);
    const email = user.email ?? '';
    if (!user.emailVerified) { set({ state: 'denied', email, reason: 'Verify your email address first, then sign in again.' }); return; }
    if (token.claims.admin !== true) { set({ state: 'denied', email, reason: 'This account isn’t on The Cookout team.' }); return; }
    if (!multiFactor(user).enrolledFactors.length) { set({ state: 'enroll', email }); return; }
    if (!token.signInSecondFactor) { await auth.signOut(); set({ state: 'signedOut', note: 'Sign in again with your authenticator code.' }); return; }
    set({ state: 'ready', uid: user.uid, email, name: user.displayName ?? email.split('@')[0] });
    void startData(user.uid);
    startIdleLock();
  });
}

export async function signIn(email: string, password: string): Promise<string | null> {
  if (!LIVE) {
    set({ state: 'ready', uid: 'u_admin', email: email || 'desmond@thecookout.app', name: 'Desmond' });
    void startData('u_admin');
    startIdleLock();
    return null;
  }
  const { fb } = await import('@/lib/firebase');
  const { signInWithEmailAndPassword, getMultiFactorResolver } = await import('firebase/auth');
  try {
    await signInWithEmailAndPassword(fb().auth, email.trim(), password);
    return null;
  } catch (e) {
    if ((e as { code?: string }).code === 'auth/multi-factor-auth-required') {
      set({ state: 'mfa', resolver: getMultiFactorResolver(fb().auth, e as Parameters<typeof getMultiFactorResolver>[1]) });
      return null;
    }
    return authErr(e);
  }
}

export async function verifyCode(resolver: MultiFactorResolver, code: string): Promise<string | null> {
  const { TotpMultiFactorGenerator } = await import('firebase/auth');
  const hint = resolver.hints.find((h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID) ?? resolver.hints[0];
  try {
    await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code.trim()));
    return null;
  } catch (e) { return authErr(e); }
}

export async function startEnroll(): Promise<{ secret: TotpSecret; uri: string; key: string } | string> {
  const { fb } = await import('@/lib/firebase');
  const { multiFactor, TotpMultiFactorGenerator } = await import('firebase/auth');
  const user = fb().auth.currentUser;
  if (!user) return 'Please sign in again.';
  try {
    const secret = await TotpMultiFactorGenerator.generateSecret(await multiFactor(user).getSession());
    return { secret, uri: secret.generateQrCodeUrl(user.email ?? 'admin', 'The Cookout Admin'), key: secret.secretKey };
  } catch (e) {
    if (/requires-recent-login/.test((e as { code?: string }).code ?? '')) { await fb().auth.signOut(); return 'For safety, sign in again and then set up your app.'; }
    return 'Two-step sign-in isn’t switched on for this project yet. Ask the owner to enable it in Firebase Authentication.';
  }
}

export async function finishEnroll(secret: TotpSecret, code: string): Promise<string | null> {
  const { fb } = await import('@/lib/firebase');
  const { multiFactor, TotpMultiFactorGenerator } = await import('firebase/auth');
  const user = fb().auth.currentUser;
  if (!user) return 'Please sign in again.';
  try {
    await multiFactor(user).enroll(TotpMultiFactorGenerator.assertionForEnrollment(secret, code.trim()), 'Authenticator app');
    await fb().auth.signOut();
    set({ state: 'signedOut', note: 'Two-step sign-in is on. Sign in once more with your new code.' });
    return null;
  } catch (e) { return authErr(e); }
}

export async function resetPassword(email: string): Promise<string | null> {
  if (!LIVE) return null;
  const { fb } = await import('@/lib/firebase');
  const { sendPasswordResetEmail } = await import('firebase/auth');
  try { await sendPasswordResetEmail(fb().auth, email.trim()); } catch { /* same answer either way: don't reveal which emails exist */ }
  return null;
}

export async function signOut(note?: string) {
  stopIdleLock();
  if (!LIVE) { stopData(); set({ state: 'signedOut', note }); return; }
  const { fb } = await import('@/lib/firebase');
  await fb().auth.signOut();
  set({ state: 'signedOut', note });
}

export const backToSignIn = () => set({ state: 'signedOut' });

// ---- idle lock ----
let idleTimer: ReturnType<typeof setTimeout> | null = null;
const bump = () => {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => void signOut(`Signed out after ${IDLE_LOCK_MIN} minutes without activity.`), IDLE_LOCK_MIN * 60000);
};
const EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
function startIdleLock() { stopIdleLock(); EVENTS.forEach((e) => window.addEventListener(e, bump, { passive: true })); bump(); }
function stopIdleLock() { EVENTS.forEach((e) => window.removeEventListener(e, bump)); if (idleTimer) clearTimeout(idleTimer); idleTimer = null; }
