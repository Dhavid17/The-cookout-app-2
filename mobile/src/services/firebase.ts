/**
 * Web Firebase setup. The session lives in IndexedDB (not localStorage) and the site ships a strict
 * Content-Security-Policy (firebase.json) so injected scripts can't run to read it.
 */
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { browserPopupRedirectResolver, indexedDBLocalPersistence, initializeAuth, getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getFunctions, type Functions } from 'firebase/functions';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { firebaseConfig } from './config';

type FB = { app: FirebaseApp; auth: Auth; db: Firestore; functions: Functions; storage: FirebaseStorage };
let cached: FB | null = null;

/** Lazily initialised so demo builds (no Firebase keys) never touch Firebase. */
export function fb(): FB {
  if (cached) return cached;
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  let auth: Auth;
  try {
    auth = initializeAuth(app, { persistence: indexedDBLocalPersistence, popupRedirectResolver: browserPopupRedirectResolver });
  } catch {
    auth = getAuth(app); // already initialised (fast refresh)
  }
  cached = { app, auth, db: getFirestore(app), functions: getFunctions(app, 'us-central1'), storage: getStorage(app) };
  return cached;
}
