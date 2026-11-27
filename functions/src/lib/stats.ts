/** Pure helpers for the admin dashboard, kept separate so they can be unit tested. */
export type Sale = { createdAt: string; total: number; fee: number; refunded: boolean; eventId: string };

/** Last `days` calendar days (UTC), oldest first, with revenue, platform fees, orders and signups per day. */
export function dailySeries(sales: Sale[], signups: string[], days: number, now = new Date()) {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const out = Array.from({ length: days }, (_, i) => ({ day: new Date(end - (days - 1 - i) * 86400000).toISOString().slice(0, 10), revenueCents: 0, feeCents: 0, orders: 0, signups: 0 }));
  const idx = new Map(out.map((d, i) => [d.day, i]));
  for (const s of sales) {
    if (s.refunded) continue;
    const i = idx.get(s.createdAt.slice(0, 10));
    if (i === undefined) continue;
    out[i].revenueCents += Math.round(s.total * 100);
    out[i].feeCents += Math.round(s.fee * 100);
    out[i].orders += 1;
  }
  for (const at of signups) { const i = idx.get(at.slice(0, 10)); if (i !== undefined) out[i].signups += 1; }
  return out;
}

/** Best-selling events by revenue (refunds excluded). */
export function topEvents(sales: Sale[], limit = 5) {
  const m = new Map<string, { eventId: string; revenueCents: number; orders: number }>();
  for (const s of sales) {
    if (s.refunded) continue;
    const r = m.get(s.eventId) ?? { eventId: s.eventId, revenueCents: 0, orders: 0 };
    r.revenueCents += Math.round(s.total * 100); r.orders += 1;
    m.set(s.eventId, r);
  }
  return [...m.values()].sort((a, b) => b.revenueCents - a.revenueCents).slice(0, limit);
}

/** An order is "stuck" when money may have moved but no ticket exists: paid with no ticket, or pending past the grace period. */
export function isStuck(o: { status: string; createdAt: string }, graceMin = 20, now = Date.now()) {
  if (o.status === 'paid') return true;
  return o.status === 'pending' && now - new Date(o.createdAt).getTime() > graceMin * 60000;
}
