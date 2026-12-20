import { templateListing } from './listing';
import { roleOf, canDoor, canManage } from './team';
import { allInFrom, lastCallPct, loyaltyReady, weeklyCopies } from './plans';
import { zip } from './zip';
import { inflateRawSync } from 'node:zlib';
import { boostWasted, boostWindow } from './plans';
import { describe, expect, it } from 'vitest';
import { priceOrder, planAllows } from './plans';
import { clean } from './validate';
import { redact } from './log';
import { ticketCode } from './codes';

describe('priceOrder (server-side pricing)', () => {
  const items = [{ id: 'a', price: 15, qty: 10, sold: 8 }, { id: 'b', price: 4.5, qty: 5, sold: 0 }];
  it('uses database prices and adds $2.50 per plate', () => {
    const r = priceOrder(items, [{ itemId: 'a', qty: 2 }, { itemId: 'b', qty: 1 }], 0, 250);
    expect(r.subtotalCents).toBe(3450);
    expect(r.feeCents).toBe(750);
    expect(r.totalCents).toBe(4200);
  });
  it('merges duplicate lines so stock checks cannot be bypassed', () => {
    expect(() => priceOrder(items, [{ itemId: 'a', qty: 2 }, { itemId: 'a', qty: 1 }], 0, 250)).toThrow(/sold-out/);
  });
  it('rejects unknown items and empty orders', () => {
    expect(() => priceOrder(items, [{ itemId: 'zzz', qty: 1 }], 0, 250)).toThrow(/unknown-item/);
    expect(() => priceOrder(items, [{ itemId: 'a', qty: 0 }], 0, 250)).toThrow(/empty-order/);
  });
  it('donation-only orders carry no service fee', () => {
    const r = priceOrder(items, [], 1000, 250);
    expect(r.totalCents).toBe(1000);
  });
});

describe('plans', () => {
  it('gates features by plan', () => {
    expect(planAllows('free', 'sales')).toBe(false);
    expect(planAllows('gold', 'sales')).toBe(true);
    expect(planAllows('gold', 'guestList')).toBe(false);
    expect(planAllows('platinum', 'volunteers')).toBe(true);
    expect(planAllows(undefined, 'liveRsvp')).toBe(false);
  });
});

describe('clean (input sanitising)', () => {
  it('strips HTML and script tags', () => {
    expect(clean('<script>alert(1)</script>Hi <b>there</b>', 100)).toBe('alert(1)Hi there');
    expect(clean('<img src=x onerror=alert(1)>ok', 100)).toBe('ok');
  });
  it('removes control and zero-width characters and enforces length', () => {
    expect(clean('a\u0000b​c d', 100)).toBe('abcd');
    expect(clean('x'.repeat(50), 10)).toHaveLength(10);
  });
});

describe('redact (log hygiene)', () => {
  it('masks sensitive keys and values', () => {
    const r = redact({ email: 'a@b.com', password: 'x', nested: { stripeSecret: 'sk_live_123' }, note: 'contact me at a@b.com, key sk_live_abc' }) as Record<string, unknown>;
    expect(r.email).toBe('[redacted]');
    expect(r.password).toBe('[redacted]');
    expect((r.nested as Record<string, unknown>).stripeSecret).toBe('[redacted]');
    expect(r.note).toBe('contact me at [email], key [stripe-key]');
  });
});

describe('ticketCode', () => {
  it('is long, unambiguous and unique', () => {
    const codes = new Set(Array.from({ length: 2000 }, ticketCode));
    expect(codes.size).toBe(2000);
    for (const c of [...codes].slice(0, 50)) expect(c).toMatch(/^CK-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  });
});

describe('pickup slots', () => {
  const S = Date.parse('2026-12-05T17:00:00Z');
  const E = S + 4 * 3600000;
  const at = (h: number) => new Date(S + h * 3600000).toISOString();
  it('keeps booked counts from the server copy, never the client', async () => {
    const { mergeSlots } = await import('./slots');
    const out = mergeSlots([{ id: 'a', start: at(0), capacity: 10 }, { id: 'b', start: at(1), capacity: 10 }], [{ id: 'a', start: at(0), capacity: 10, taken: 7 }], S, E);
    expect(out.map((s) => s.taken)).toEqual([7, 0]);
  });
  it('rejects windows outside the event, duplicates, shrinking below booked and removing booked windows', async () => {
    const { mergeSlots } = await import('./slots');
    expect(() => mergeSlots([{ id: 'a', start: at(5), capacity: 5 }], [], S, E)).toThrow('slot-outside-event');
    expect(() => mergeSlots([{ id: 'a', start: at(0), capacity: 5 }, { id: 'b', start: at(0), capacity: 5 }], [], S, E)).toThrow('slot-duplicate');
    expect(() => mergeSlots([{ id: 'a', start: at(0), capacity: 2 }], [{ id: 'a', start: at(0), capacity: 5, taken: 3 }], S, E)).toThrow('slot-below-booked');
    expect(() => mergeSlots([], [{ id: 'a', start: at(0), capacity: 5, taken: 1 }], S, E)).toThrow('slot-booked-removed');
  });
  it('requires an open slot when the event has any, and refuses full ones', async () => {
    const { slotOpen } = await import('./slots');
    const slots = [{ id: 'a', start: at(0), capacity: 2, taken: 2 }, { id: 'b', start: at(1), capacity: 2, taken: 0 }];
    expect(slotOpen(slots, 'b')).toBe(true);
    expect(slotOpen(slots, 'a')).toBe(false);
    expect(slotOpen(slots, undefined)).toBe(false);
    expect(slotOpen([], undefined)).toBe(true);
    expect(slotOpen(undefined, 'x')).toBe(false);
  });
});

describe('diet labels', () => {
  it('only known labels are accepted on menu items', async () => {
    const { saleItem } = await import('./validate');
    const base = { id: 'i1', name: 'Plate', kind: 'plate', price: 10, qty: 5 };
    expect(saleItem.safeParse({ ...base, tags: ['vegan', 'halal'], allergens: 'Peanuts <b>x</b>' }).success).toBe(true);
    expect(saleItem.safeParse({ ...base, tags: ['keto-ish'] }).success).toBe(false);
    const r = saleItem.parse({ ...base, allergens: 'Peanuts <script>x</script>' });
    expect(r.allergens).toBe('Peanuts x');
  });
});

describe('admin dashboard numbers', () => {
  const now = new Date('2026-11-24T15:00:00Z');
  it('buckets revenue, fees, orders and signups by day and skips refunds', async () => {
    const { dailySeries } = await import('./stats');
    const s = dailySeries([
      { createdAt: '2026-11-24T10:00:00Z', total: 24.5, fee: 2.5, refunded: false, eventId: 'a' },
      { createdAt: '2026-11-24T11:00:00Z', total: 10, fee: 2.5, refunded: true, eventId: 'a' },
      { createdAt: '2026-11-23T11:00:00Z', total: 5, fee: 2.5, refunded: false, eventId: 'b' },
      { createdAt: '2026-10-01T11:00:00Z', total: 99, fee: 2.5, refunded: false, eventId: 'b' },
    ], ['2026-11-24T01:00:00Z', '2026-11-24T02:00:00Z'], 7, now);
    expect(s).toHaveLength(7);
    expect(s[6]).toEqual({ day: '2026-11-24', revenueCents: 2450, feeCents: 250, orders: 1, signups: 2 });
    expect(s[5].revenueCents).toBe(500);
    expect(s.reduce((a, d) => a + d.revenueCents, 0)).toBe(2950);
  });
  it('ranks top events and flags stuck orders', async () => {
    const { topEvents, isStuck } = await import('./stats');
    const top = topEvents([{ createdAt: '', total: 5, fee: 0, refunded: false, eventId: 'a' }, { createdAt: '', total: 20, fee: 0, refunded: false, eventId: 'b' }]);
    expect(top[0].eventId).toBe('b');
    const t = now.getTime();
    expect(isStuck({ status: 'paid', createdAt: now.toISOString() }, 20, t)).toBe(true);
    expect(isStuck({ status: 'pending', createdAt: new Date(t - 5 * 60000).toISOString() }, 20, t)).toBe(false);
    expect(isStuck({ status: 'pending', createdAt: new Date(t - 60 * 60000).toISOString() }, 20, t)).toBe(true);
    expect(isStuck({ status: 'fulfilled', createdAt: '2020-01-01T00:00:00Z' }, 20, t)).toBe(false);
  });
});

describe('email verification codes', () => {
  it('makes 6-digit codes and only accepts the right one, in time, within 5 tries', async () => {
    const { newCode, hashCode, checkCode } = await import('./emailCode');
    for (let i = 0; i < 50; i++) expect(newCode()).toMatch(/^\d{6}$/);
    const doc = { hash: hashCode('u1', '042917', 'pep'), expiresAt: 2000, attempts: 0 };
    expect(checkCode(doc, 'u1', '042917', 'pep', 1000)).toBe('ok');
    expect(checkCode(doc, 'u1', '042918', 'pep', 1000)).toBe('wrong');
    expect(checkCode(doc, 'u2', '042917', 'pep', 1000)).toBe('wrong');
    expect(checkCode(doc, 'u1', '042917', 'pep', 3000)).toBe('expired');
    expect(checkCode({ ...doc, attempts: 5 }, 'u1', '042917', 'pep', 1000)).toBe('locked');
    expect(checkCode(undefined, 'u1', '042917', 'pep', 1000)).toBe('missing');
    expect(checkCode(doc, 'u1', 'abc', 'pep', 1000)).toBe('wrong');
  });
  it('escapes the name in the email', async () => {
    const { emailHtml } = await import('./emailCode');
    expect(emailHtml('<script>x</script>', '123456')).not.toContain('<script>');
  });
});

describe('pin it on top', () => {
  const D = 86_400_000;
  const now = Date.UTC(2026, 11, 5, 12);
  const eventStart = Date.UTC(2026, 11, 12, 12);
  const eventEnd = Date.UTC(2026, 11, 12, 16);
  it('never runs past the event, and a pin reaching the event covers all of it', () => {
    expect(boostWindow({ now, eventStart, eventEnd, days: 14 }).until).toBe(eventEnd);
    expect(boostWindow({ now, eventStart, eventEnd, days: 7 }).until).toBe(eventEnd);
    expect(boostWindow({ now, eventStart, eventEnd, days: 3 }).until).toBe(now + 3 * D);
  });
  it('extends an active pin and keeps its start', () => {
    const w = boostWindow({ now, eventStart, eventEnd, days: 3, featuredFrom: now - D, featuredUntil: now + D });
    expect(w.from).toBe(now - D);
    expect(w.until).toBe(now + 4 * D);
  });
  it('refuses days that only land after the event', () => {
    expect(boostWasted({ now, eventStart, eventEnd, days: 3 })).toBe(false);
    expect(boostWasted({ now, eventStart, eventEnd, days: 7 })).toBe(false); // 7 days reaches the event, 3 doesn't
    expect(boostWasted({ now, eventStart, eventEnd, days: 14 })).toBe(true); // 7 already covers it
    expect(boostWasted({ now: eventEnd + 1, eventStart, eventEnd, days: 3 })).toBe(true);
  });
});

describe('co-host roles', () => {
  const e = { hostId: 'h', cohosts: [{ uid: 'm', role: 'manager' as const }, { uid: 'd', role: 'door' as const }] };
  it('host, manager and door can scan; only host and manager can edit', () => {
    expect(roleOf(e, 'h')).toBe('host');
    expect([canDoor(e, 'h'), canDoor(e, 'm'), canDoor(e, 'd'), canDoor(e, 'x')]).toEqual([true, true, true, false]);
    expect([canManage(e, 'h'), canManage(e, 'm'), canManage(e, 'd'), canManage(e, 'x')]).toEqual([true, true, false, false]);
    expect(canDoor(undefined, 'h')).toBe(false);
  });
});

describe('all-in price on share pages', () => {
  it('adds the service fee and ignores sold-out items', () => {
    expect(allInFrom([{ price: 12, qty: 10, sold: 0 }, { price: 8, qty: 5, sold: 5 }], false)).toBe('From $14.50 incl. fees');
    expect(allInFrom([{ price: 10, qty: 1, sold: 1 }], false)).toBe('Sold out');
    expect(allInFrom([], true)).toBe('Free');
  });
});

describe('wallet pass zip', () => {
  it('writes a readable zip', () => {
    const body = Buffer.from('{"formatVersion":1}');
    const z = zip({ 'pass.json': body });
    expect(z.readUInt32LE(0)).toBe(0x04034b50);
    const nameLen = z.readUInt16LE(26); const size = z.readUInt32LE(18);
    expect(inflateRawSync(z.subarray(30 + nameLen, 30 + nameLen + size)).toString()).toBe(body.toString());
    expect(z.readUInt32LE(z.length - 22)).toBe(0x06054b50);
  });
});

describe('phase 2 pricing', () => {
  const items = [{ id: 'a', price: 20, qty: 10, sold: 0 }, { id: 'b', price: 8, qty: 10, sold: 0 }];
  it('last call takes the percentage off each plate, not the fee', () => {
    const r = priceOrder(items, [{ itemId: 'a', qty: 1 }], 0, 250, { lastCallPct: 25 });
    expect(r.subtotalCents).toBe(1500);
    expect(r.totalCents).toBe(1750);
  });
  it('a loyalty reward makes the cheapest plate free', () => {
    const r = priceOrder(items, [{ itemId: 'a', qty: 1 }, { itemId: 'b', qty: 1 }], 0, 250, { reward: true });
    expect(r.rewardCents).toBe(800);
    expect(r.subtotalCents).toBe(2000);
    expect(r.feeCents).toBe(500);
  });
  it('last call only counts while on and before the end', () => {
    const now = Date.parse('2026-12-20T18:00:00Z');
    expect(lastCallPct({ lastCall: { pct: 30, from: '2026-12-20T17:00:00Z' }, end: '2026-12-20T20:00:00Z' }, now)).toBe(30);
    expect(lastCallPct({ lastCall: { pct: 30, from: '2026-12-20T17:00:00Z' }, end: '2026-12-20T17:30:00Z' }, now)).toBe(0);
    expect(lastCallPct({ lastCall: { pct: 90, from: '2026-12-20T17:00:00Z' }, end: '2026-12-20T20:00:00Z' }, now)).toBe(50);
    expect(lastCallPct({ lastCall: null, end: '2026-12-20T20:00:00Z' }, now)).toBe(0);
  });
  it('loyalty card and weekly copies', () => {
    expect([loyaltyReady(4, 5), loyaltyReady(5, 5), loyaltyReady(9, undefined)]).toEqual([false, true, false]);
    const w = weeklyCopies('2026-12-20T18:00:00.000Z', '2026-12-20T21:00:00.000Z', 2);
    expect(w).toEqual([{ start: '2026-12-27T18:00:00.000Z', end: '2026-12-27T21:00:00.000Z' }, { start: '2027-01-03T18:00:00.000Z', end: '2027-01-03T21:00:00.000Z' }]);
  });
});

describe('listing writer fallback', () => {
  it('writes a usable listing with no AI and no dashes', () => {
    const r = templateListing({ category: 'Food', items: [{ name: 'Oxtail plate', price: 22 }, { name: 'Peach cobbler', price: 6 }], venue: 'West End Park', notes: 'Sunday after church', tone: 'hype' });
    expect(r.title).toBe('Oxtail plate day');
    expect(r.title.length).toBeLessThanOrEqual(40);
    expect(r.tagline.length).toBeLessThanOrEqual(50);
    expect(r.description).toContain('West End Park');
    expect(r.description).toContain('oxtail plate, peach cobbler');
    expect(r.description).not.toMatch(/[\u2013\u2014]/);
  });
});
