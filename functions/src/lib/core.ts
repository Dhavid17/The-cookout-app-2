import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { setGlobalOptions } from 'firebase-functions/v2';

if (!getApps().length) initializeApp();
setGlobalOptions({ region: 'us-central1', maxInstances: 20 });

export const db = getFirestore();
export const auth = getAuth();
export const storage = () => getStorage();
export { FieldValue, Timestamp };

export const SERVICE_FEE_CENTS = 250;
export const nowIso = () => new Date().toISOString();
