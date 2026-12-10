import { hostScore, hostStats, rankEvents } from '@/lib/ranking';
import { FREE_EVENT_LIMIT, freeEventsUsed, needsUpgradeForNewEvent } from '@/lib/limits';
import type { CookoutEvent, Review, User } from '@/data/types';

const NOW = new Date('2026-12-10T12:00:00Z').getTime();
const ev = (id: string, hostId: string, inDays: number, extra: Partial<CookoutEvent> = {}) => ({
  id, hostId, start: new Date(NOW + inDays * 86400000).toISOString(), status: 'approved', ...extra,
}) as CookoutEvent;
const rv = (hostId: string, rating: number, i: number): Review => ({ id: `${hostId}${i}`, eventId: 'x', hostId, userId: `g${i}`, rating, text: 'ok', status: 'approved', createdAt: '' });

describe('event ranking', () => {
  it('a well-reviewed host shows before a badly reviewed one on the same day', () => {
    const reviews = [...[5, 5, 5, 5, 5, 5].map((r, i) => rv('good', r, i)), ...[1, 2, 1, 2, 1, 2].map((r, i) => rv('bad', r, i))];
    const stats = hostStats([], reviews);
    const out = rankEvents([ev('b', 'bad', 1), ev('g', 'good', 1)], stats, NOW);
    expect(out.map((e) => e.id)).toEqual(['g', 'b']);
  });

  it('a new host sits between good and bad hosts, and one 5-star review is not enough to beat a proven host', () => {
    expect(hostScore(5, 1)).toBeLessThan(hostScore(4.8, 50));
    const stats = hostStats([], [...Array.from({ length: 8 }, (_, i) => rv('bad', 1, i)), ...Array.from({ length: 8 }, (_, i) => rv('good', 5, i))]);
    const out = rankEvents([ev('b', 'bad', 1), ev('n', 'new', 1), ev('g', 'good', 1)], stats, NOW);
    expect(out.map((e) => e.id)).toEqual(['g', 'n', 'b']);
  });

  it('advertised events come first, even from an average host', () => {
    const stats = hostStats([], Array.from({ length: 10 }, (_, i) => rv('good', 5, i)));
    const ad = ev('ad', 'new', 3, { featuredFrom: new Date(NOW - 3600000).toISOString(), featuredUntil: new Date(NOW + 86400000).toISOString() });
    expect(rankEvents([ev('g', 'good', 1), ad], stats, NOW)[0].id).toBe('ad');
  });

  it('uses the server numbers in live builds', () => {
    const stats = hostStats([{ id: 'h', hostRating: 4.9, hostReviewCount: 40 } as User], []);
    expect(stats.get('h')?.count).toBe(40);
  });

  it('sooner beats much later for equal hosts', () => {
    expect(rankEvents([ev('late', 'a', 20), ev('soon', 'b', 1)], new Map(), NOW)[0].id).toBe('soon');
  });
});

describe('free plan limit', () => {
  const mine = (n: number, status: CookoutEvent['status'] = 'approved') => Array.from({ length: n }, (_, i) => ({ id: `e${status}${i}`, hostId: 'h', status }));
  it('allows 3 events, the 4th needs an upgrade', () => {
    expect(FREE_EVENT_LIMIT).toBe(3);
    expect(needsUpgradeForNewEvent('free', freeEventsUsed(mine(2), 'h'))).toBe(false);
    expect(needsUpgradeForNewEvent('free', freeEventsUsed(mine(3), 'h'))).toBe(true);
    expect(needsUpgradeForNewEvent('silver', freeEventsUsed(mine(3), 'h'))).toBe(false);
  });
  it('past and cancelled events count, rejected ones and the setup draft do not', () => {
    const list = [...mine(1, 'cancelled'), ...mine(1, 'draft'), ...mine(2, 'rejected'), { id: 'local_1', hostId: 'h', status: 'draft' as const }, { id: 'x', hostId: 'other', status: 'approved' as const }];
    expect(freeEventsUsed(list, 'h')).toBe(2);
  });
});
