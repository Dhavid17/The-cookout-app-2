/**
 * Public Firebase identifiers. These are not secrets (they ship in every Firebase app); access is enforced
 * by firestore.rules / storage.rules, Cloud Functions checks, and API-key restrictions in Google Cloud.
 * Real secrets (Stripe secret key, webhook secret, Expo access token) live only in Cloud Secret Manager.
 */
export const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? 'the-cookout-92ffe.firebaseapp.com',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? 'the-cookout-92ffe',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? 'the-cookout-92ffe.firebasestorage.app',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_SENDER_ID ?? '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
};

/** True when the app is built against the real backend. Demo mode (on-device data) otherwise. */
export const LIVE = !!firebaseConfig.apiKey && !!firebaseConfig.appId;

/** Demo shortcuts (demo accounts, reset button) only ever appear in development demo builds. */
export const SHOW_DEMO_TOOLS = __DEV__ && !LIVE;
