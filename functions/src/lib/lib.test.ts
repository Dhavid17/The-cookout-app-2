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
