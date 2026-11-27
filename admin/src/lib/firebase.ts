import { initializeApp, type FirebaseApp } from 'firebase/app';
import { browserSessionPersistence, getAuth, setPersistence, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getFunctions, httpsCallable, type Functions } from 'firebase/functions';
import { firebaseConfig } from '@/config';

let inst: { app: FirebaseApp; auth: Auth; db: Firestore; fns: Functions } | null = null;

export function fb() {
  if (inst) return inst;
  const app = initializeApp(firebaseConfig as Record<string, string>);
  const auth = getAuth(app);
  // Staff sessions end when the tab closes (no long-lived token left on a shared computer).
  void setPersistence(auth, browserSessionPersistence);
  inst = { app, auth, db: getFirestore(app), fns: getFunctions(app, 'us-central1') };
  return inst;
}

export async function call<I, O = { ok: true }>(name: string, data: I): Promise<O> {
  const r = await httpsCallable<I, O>(fb().fns, name)(data);
  return r.data;
}

/** One plain sentence for a failed call. Our functions send readable messages for expected problems. */
export function friendly(e: unknown) {
  const err = e as { code?: string; message?: string };
  const code = (err.code ?? '').replace(/^(functions|auth)\//, '');
  if (code === 'unavailable' || code === 'network-request-failed') return 'No connection. Check your internet and try again.';
  if (code === 'unauthenticated') return 'Please sign in again to confirm it’s you.';
  if (['invalid-argument', 'failed-precondition', 'permission-denied', 'not-found', 'resource-exhausted'].includes(code) && err.message) return err.message;
  return 'Something went wrong. Please try again.';
}
