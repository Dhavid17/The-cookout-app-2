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

/**
 * Demo shortcuts (one-tap demo accounts, reset button) appear only in demo builds: development, or a test
 * build made with EXPO_PUBLIC_DEMO_TOOLS=1 (the GitHub "Android APK" workflow does this when no Firebase keys
 * are set). Never in a build connected to the real backend.
 */
export const SHOW_DEMO_TOOLS = !LIVE && (__DEV__ || process.env.EXPO_PUBLIC_DEMO_TOOLS === '1');
