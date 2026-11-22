/** Firebase Auth flows (live mode). Passwords are hashed by Firebase Auth (scrypt); the app never stores them. */
import {
  createUserWithEmailAndPassword, reload, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword,
  signOut as fbSignOut, updateProfile,
} from 'firebase/auth';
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
    await sendEmailVerification(c.user);
    return { ok: true, verified: false };
  } catch (e) { return fail(e); }
}

/** Always reports success so the form can't be used to discover which emails have accounts. */
export async function resetPassword(email: string) {
  try { await sendPasswordResetEmail(A(), email.trim()); } catch { /* intentionally silent */ }
  return { ok: true as const };
}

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

export const signOut = () => fbSignOut(A());

/** Load the signed-in user's private profile (rules allow only their own document). */
export async function loadProfile() {
  const u = A().currentUser;
  if (!u) return null;
  const { doc, getDoc } = await import('firebase/firestore');
  const snap = await getDoc(doc(fb().db, 'users', u.uid));
  return snap.exists() ? { id: u.uid, ...(snap.data() as Record<string, unknown>) } : null;
}
