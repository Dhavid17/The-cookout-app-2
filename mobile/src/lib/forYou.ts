/**
 * "Tonight for you": puts tonight's events in the order this person is most likely to want them.
 * Plain rules anyone can check: friends going, hosts you follow, things you said you like, close by, and not sold out.
 */
import type { CookoutEvent, User } from '@/data/types';

const CATEGORY_INTEREST: Record<string, string[]> = {
  Food: ['Food'], 'Food Truck': ['Food trucks', 'Food'], Fundraiser: ['Fundraisers'], Music: ['Music', 'Dancing'], Sports: ['Sports', 'Games', 'Outdoors'], Community: ['Family', 'Outdoors'], Church: ['Church'],
};

export type ForYouInput = { me: Pick<User, 'id' | 'interests' | 'following'>; friendsGoing: (eventId: string) => number; saved: string[]; milesAway?: (e: CookoutEvent) => number | undefined };

export function forYouScore(e: CookoutEvent, i: ForYouInput) {
  let s = 0;
  const why: string[] = [];
  const f = i.friendsGoing(e.id);
  if (f) { s += 30 + Math.min(f, 5) * 5; why.push(f === 1 ? 'A friend is going' : `${f} friends going`); }
  if (i.me.following?.includes(e.hostId)) { s += 25; why.push('You follow the host'); }
  if (i.saved.includes(e.id)) { s += 20; why.push('You saved it'); }
  if ((CATEGORY_INTEREST[e.category] ?? [e.category]).some((x) => i.me.interests.includes(x))) { s += 15; why.push(`You like ${e.category.toLowerCase()}`); }
  const d = i.milesAway?.(e);
  if (d !== undefined) { s += Math.max(0, 15 - d * 3); if (d < 1.5) why.push('Close by'); }
  const left = e.items.reduce((a, it) => a + Math.max(0, it.qty - it.sold), 0);
  if (e.items.length && !e.isFree && left === 0) s -= 40;
  if (e.lastCall) { s += 5; why.push('Last call deal'); }
  return { score: s, why: why[0] };
}

export function rankForYou(list: CookoutEvent[], i: ForYouInput) {
  return list
    .map((e) => ({ e, ...forYouScore(e, i) }))
    .sort((a, b) => b.score - a.score || +new Date(a.e.start) - +new Date(b.e.start));
}
