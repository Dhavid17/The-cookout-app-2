/**
 * Live mode session: follows Firebase Auth and starts/stops the Firestore listeners.
 * Runs once from the root layout, so a returning user is back in sync as soon as the app opens.
 */
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { fb } from './firebase';
import { startLiveSync, stopLiveSync, toMe } from './live';
import { useApp } from '@/store/app';

let started = false;

export function watchLiveSession() {
  if (started) return () => {};
  started = true;
  const { auth, db } = fb();
  const off = onAuthStateChanged(auth, async (user) => {
    if (!user || !user.emailVerified) {
      stopLiveSync();
      if (useApp.getState().meId) useApp.getState().signOut();
      return;
    }
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (!snap.exists()) return; // the account trigger is still creating the profile; sign-in will retry
      const me = toMe(user.uid, snap.data());
      if (me.suspended) { await auth.signOut(); return; }
      useApp.getState().adoptLiveUser(me);
      startLiveSync(user.uid);
    } catch {
      // offline: listeners attach on the next auth refresh
    }
  });
  return () => { off(); stopLiveSync(); started = false; };
}
