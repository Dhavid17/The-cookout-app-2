import { router } from 'expo-router';
import { useApp } from '@/store/app';
import type { User } from '@/data/types';

/** After Firebase sign-in: unverified emails go to the verify screen; verified users load their profile. */
export async function finishLiveSignIn(verified: boolean) {
  if (!verified) { router.replace('/verify-email'); return; }
  const { loadProfile } = await import('./auth');
  const p = (await loadProfile()) as (Partial<User> & { id: string }) | null;
  if (!p) { router.replace('/sign-in'); return; }
  useApp.getState().adoptLiveUser({
    id: p.id, name: p.name ?? '', email: p.email ?? '', role: p.role ?? 'guest', interests: p.interests ?? [], area: p.area ?? '',
    notif: p.notif ?? { messages: true, eventChanges: true, nearby: true, requests: true }, plan: p.plan ?? 'free', hostType: p.hostType ?? 'individual',
    stripeConnected: !!p.stripeConnected, blocked: p.blocked ?? [], joinedAt: p.joinedAt ?? new Date().toISOString(),
    avatarUri: p.avatarUri, bio: p.bio, groupName: p.groupName, trialEndsAt: p.trialEndsAt, usedTrial: p.usedTrial, suspended: p.suspended,
  });
  router.replace('/');
}
