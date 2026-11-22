/** Native Firebase setup: auth session kept in the encrypted Keychain/Keystore, never in plain AsyncStorage. */
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { secureStorage } from './secureStorage';
import * as fbAuth from 'firebase/auth';
import { initializeAuth, getAuth, type Auth, type Persistence } from 'firebase/auth';

// Exported only by Firebase's React Native build, which Metro selects on iOS/Android.
const { getReactNativePersistence } = fbAuth as unknown as { getReactNativePersistence: (s: typeof secureStorage) => Persistence };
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
    auth = initializeAuth(app, { persistence: getReactNativePersistence(secureStorage) });
  } catch {
    auth = getAuth(app); // already initialised (fast refresh)
  }
  cached = { app, auth, db: getFirestore(app), functions: getFunctions(app, 'us-central1'), storage: getStorage(app) };
  return cached;
}
