/**
 * Who shows first on Discover and in search.
 *
 * 1. Advertised events ("Pin it on top", paid) always come first while their pin runs.
 * 2. Then hosts with better guest reviews. A host's score is a weighted average that starts every host at
 *    PRIOR stars as if they had PRIOR_WEIGHT reviews, so one 5-star review doesn't beat a host with fifty
 *    4.8-star reviews, and new hosts aren't buried. Hosts whose guests rate them badly sink.
 * 3. Then sooner events first.
 */
import type { CookoutEvent, Review, User } from '@/data/types';

export const PRIOR = 4;
export const PRIOR_WEIGHT = 5;

export type HostStats = { avg: number; count: number; score: number };

export function hostScore(avg: number, count: number) {
  return (PRIOR * PRIOR_WEIGHT + avg * count) / (PRIOR_WEIGHT + count);
}

/** Host stats from the server (live) or worked out from approved reviews (demo). */
export function hostStats(users: User[], reviews: Review[]): Map<string, HostStats> {
  const sums = new Map<string, { sum: number; n: number }>();
  for (const r of reviews) {
    if (r.status !== 'approved') continue;
    const s = sums.get(r.hostId) ?? { sum: 0, n: 0 };
    s.sum += r.rating; s.n += 1;
    sums.set(r.hostId, s);
  }
  const out = new Map<string, HostStats>();
  for (const [id, s] of sums) out.set(id, { avg: s.sum / s.n, count: s.n, score: hostScore(s.sum / s.n, s.n) });
  for (const u of users) {
    if (u.hostReviewCount == null || u.hostRating == null) continue;
    // Server numbers win when present: they count every review, not just the ones this phone loaded.
    if (u.hostReviewCount >= (out.get(u.id)?.count ?? 0)) out.set(u.id, { avg: u.hostRating, count: u.hostReviewCount, score: hostScore(u.hostRating, u.hostReviewCount) });
  }
  return out;
}

export const isAdvertised = (e: CookoutEvent, now = Date.now()) => !!e.featuredUntil && new Date(e.featuredUntil).getTime() > now
  && (!e.featuredFrom || new Date(e.featuredFrom).getTime() <= now);

/** Sort key: higher first. */
export function rankScore(e: CookoutEvent, stats: Map<string, HostStats>, now = Date.now()) {
  const host = stats.get(e.hostId)?.score ?? PRIOR;
  const ad = isAdvertised(e, now) ? 1000 : 0;
  // Each star of host score is worth about two days of "sooner". Past the next week, date matters less.
  const days = Math.max(0, (new Date(e.start).getTime() - now) / 86400000);
  const soon = -Math.min(days, 7) - Math.max(0, days - 7) * 0.25;
  return ad + host * 2 + soon;
}

export function rankEvents<T extends CookoutEvent>(events: T[], stats: Map<string, HostStats>, now = Date.now()): T[] {
  return [...events].map((e) => ({ e, k: rankScore(e, stats, now) })).sort((a, b) => b.k - a.k || +new Date(a.e.start) - +new Date(b.e.start)).map((x) => x.e);
}
