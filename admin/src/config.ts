export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: 'the-cookout-92ffe.firebaseapp.com',
  projectId: 'the-cookout-92ffe',
  storageBucket: 'the-cookout-92ffe.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

/** Live = real Firebase project. Without keys the console runs on sample data so it can be reviewed safely. */
export const LIVE = !!firebaseConfig.apiKey && !!firebaseConfig.appId;

/** Signed-in staff are locked out after this long without touching the console. */
export const IDLE_LOCK_MIN = 30;
