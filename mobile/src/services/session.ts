import { router } from 'expo-router';
import { useApp } from '@/store/app';

/** After Firebase sign-in: unverified emails go to the verify screen; verified users load their profile. */
export async function finishLiveSignIn(verified: boolean) {
  if (!verified) { router.replace('/verify-email'); return; }
  const { loadProfile } = await import('./auth');
  // A brand-new account's profile is written by a server trigger; give it a moment.
  type Profile = Record<string, unknown> & { id: string };
  let p = null as Profile | null;
  for (let i = 0; i < 6 && !p; i++) {
    p = (await loadProfile()) as Profile | null;
    if (!p) await new Promise((r) => setTimeout(r, 800));
  }
  if (!p) { useApp.getState().showToast('We couldn’t load your account. Try signing in again.', 'error'); router.replace('/sign-in'); return; }
  const { toMe, startLiveSync } = await import('./live');
  useApp.getState().adoptLiveUser(toMe(p.id, p));
  startLiveSync(p.id);
  router.replace('/');
}
