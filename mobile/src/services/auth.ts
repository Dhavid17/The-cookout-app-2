/** Firebase Auth flows (live mode). Passwords are hashed by Firebase Auth (scrypt); the app never stores them. */
import {
  createUserWithEmailAndPassword, GoogleAuthProvider, reload, signInWithCredential, signInWithPopup, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword,
  signOut as fbSignOut, updateProfile,
} from 'firebase/auth';
import { Platform } from 'react-native';
import { fb } from './firebase';

const A = () => fb().auth;

const friendly = (code: string) => ({
  'auth/invalid-credential': 'That email and password don’t match an account.',
  'auth/user-disabled': 'This account is suspended. Contact programming@cookoutfamily.com.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes or reset your password.',
  'auth/email-already-in-use': 'An account with that email already exists. Try signing in.',
  'auth/weak-password': 'Use at least 8 characters with a mix of letters and numbers.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
}[code] ?? 'Something went wrong. Please try again.');

type R = { ok: true; verified: boolean } | { ok: false; error: string };
const fail = (e: unknown): R => ({ ok: false, error: friendly((e as { code?: string }).code ?? '') });

export async function signIn(email: string, password: string): Promise<R> {
  try { const c = await signInWithEmailAndPassword(A(), email.trim(), password); return { ok: true, verified: c.user.emailVerified }; } catch (e) { return fail(e); }
}

export async function signUp(name: string, email: string, password: string): Promise<R> {
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return { ok: false, error: 'Use at least 8 characters with letters and numbers.' };
  try {
    const c = await createUserWithEmailAndPassword(A(), email.trim(), password);
    await updateProfile(c.user, { displayName: name.trim().slice(0, 60) });
    await sendCode().catch(() => undefined); // the verify screen offers "send again" if this didn't go out
    return { ok: true, verified: false };
  } catch (e) { return fail(e); }
}

/** Web client ID from Firebase → Authentication → Google (the "Web SDK configuration" client). Public, not a secret. */
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';

type GoogleR = { ok: true } | { ok: false; error: string; cancelled?: boolean };

/**
 * Google sign-in with the phone's own Google account picker, then Firebase. Google has already checked the
 * address, so these accounts skip the email code. The native module is loaded only here, so a build without it
 * (or web) shows a message instead of crashing.
 */
export async function signInWithGoogle(): Promise<GoogleR> {
  if (Platform.OS === 'web') {
    try { await signInWithPopup(A(), new GoogleAuthProvider()); return { ok: true }; }
    catch (e) { const code = (e as { code?: string }).code ?? ''; return code.includes('popup-closed') || code.includes('cancelled') ? { ok: false, error: '', cancelled: true } : (fail(e) as GoogleR); }
  }
  if (!GOOGLE_WEB_CLIENT_ID) return { ok: false, error: 'Google sign-in isn’t set up for this build yet.' };
  let G: typeof import('@react-native-google-signin/google-signin');
  try { G = require('@react-native-google-signin/google-signin'); } catch { return { ok: false, error: 'Google sign-in isn’t available on this device.' }; }
  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = G;
  try {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, offlineAccess: false });
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Always show the account picker, so people can choose which Google account to use.
    await GoogleSignin.signOut().catch(() => undefined);
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return { ok: false, error: '', cancelled: true };
    const idToken = res.data.idToken;
    if (!idToken) return { ok: false, error: 'Google didn’t return a sign-in token. Please try again.' };
    await signInWithCredential(A(), GoogleAuthProvider.credential(idToken));
    return { ok: true };
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS) return { ok: false, error: '', cancelled: true };
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) return { ok: false, error: 'Google Play services is missing or out of date on this phone.' };
      if (e.code === 'auth/account-exists-with-different-credential') return { ok: false, error: 'That email already has a Cookout account. Sign in with your password.' };
      if (String(e.code).startsWith('auth/')) return fail(e) as GoogleR;
      if (String(e.code) === '10' || /DEVELOPER_ERROR/.test(String(e.message))) return { ok: false, error: 'Google sign-in isn’t set up for this version of the app yet.' };
    }
    return { ok: false, error: 'Google sign-in didn’t work. Please try again or use your email.' };
  }
}

/** Always reports success so the form can't be used to discover which emails have accounts. */
export async function resetPassword(email: string) {
  try { await sendPasswordResetEmail(A(), email.trim()); } catch { /* intentionally silent */ }
  return { ok: true as const };
}

/** Email a fresh 6-digit code (server: sendEmailCode). */
export async function sendCode() {
  const { api } = await import('./api');
  return api.sendEmailCode({});
}

/** Check a code with the server; on success refresh the session so the server sees email_verified = true. */
export async function confirmCode(code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { api } = await import('./api');
    await api.verifyEmailCode({ code });
    const u = A().currentUser;
    if (u) { await reload(u); await u.getIdToken(true); }
    return { ok: true };
  } catch (e) {
    const { friendlyError } = await import('./remote');
    return { ok: false, error: friendlyError(e) };
  }
}

/** Fallback: Firebase's own verification link, for when an email with a code doesn't arrive. */
export async function resendVerification() {
  const u = A().currentUser;
  if (u) await sendEmailVerification(u);
}

/** Re-checks verification and refreshes the ID token so the server sees email_verified = true. */
export async function checkVerified() {
  const u = A().currentUser;
  if (!u) return false;
  await reload(u);
  if (u.emailVerified) await u.getIdToken(true);
  return u.emailVerified;
}

export const signOut = async () => {
  try { const { GoogleSignin } = require('@react-native-google-signin/google-signin'); if (GOOGLE_WEB_CLIENT_ID) await GoogleSignin.signOut(); } catch { /* not signed in with Google */ }
  return fbSignOut(A());
};

/** Load the signed-in user's private profile (rules allow only their own document). */
export async function loadProfile() {
  const u = A().currentUser;
  if (!u) return null;
  const { doc, getDoc } = await import('firebase/firestore');
  const snap = await getDoc(doc(fb().db, 'users', u.uid));
  return snap.exists() ? { id: u.uid, ...(snap.data() as Record<string, unknown>) } : null;
}
