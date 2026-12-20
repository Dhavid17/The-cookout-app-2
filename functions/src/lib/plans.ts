export type Plan = 'free' | 'silver' | 'gold' | 'platinum';
export type Feature = 'unlimited' | 'liveRsvp' | 'sales' | 'donations' | 'volunteers' | 'guestList';
const RANK: Record<Plan, number> = { free: 0, silver: 1, gold: 2, platinum: 3 };
const NEED: Record<Feature, number> = { unlimited: 1, liveRsvp: 1, sales: 2, donations: 2, volunteers: 3, guestList: 3 };
export const planAllows = (plan: Plan | undefined, f: Feature) => RANK[plan ?? 'free'] >= NEED[f];
/** Events a Free host can create in total; the next one needs Silver or higher. Matches mobile/src/lib/limits.ts. */
export const FREE_EVENT_LIMIT = 3;
/** Statuses that count toward the Free limit: every event the host made except ones the team rejected. */
export const LIMIT_STATUSES = ['draft', 'pending', 'changes', 'approved', 'cancelled'] as const;
export const BOOSTS: Record<number, number> = { 3: 999, 7: 1999, 14: 3499 }; // days -> cents

/** Server-side price calculation. Never trust amounts from the client. */
export function priceOrder(
  items: { id: string; price: number; qty: number; sold: number }[],
  lines: { itemId: string; qty: number }[],
  donationCents: number,
  feeCents: number,
  opts: { lastCallPct?: number; reward?: boolean } = {},
) {
  const merged = new Map<string, number>();
  for (const l of lines) merged.set(l.itemId, (merged.get(l.itemId) ?? 0) + l.qty);
  let subtotal = 0;
  let count = 0;
  const priced: { itemId: string; name?: string; qty: number; unitCents: number }[] = [];
  for (const [itemId, qty] of merged) {
    if (qty <= 0) continue;
    const it = items.find((i) => i.id === itemId);
    if (!it) throw new Error(`unknown-item:${itemId}`);
    if (it.qty - it.sold < qty) throw new Error(`sold-out:${itemId}`);
    // Last call: the host's discount for the final stretch of the event.
    const unitCents = Math.round(it.price * 100 * (1 - (opts.lastCallPct ?? 0) / 100));
    subtotal += unitCents * qty;
    count += qty;
    priced.push({ itemId, qty, unitCents });
  }
  if (count === 0 && donationCents <= 0) throw new Error('empty-order');
  // Loyalty reward: the cheapest plate in the order is on the house (the service fee still applies).
  const rewardCents = opts.reward && priced.length ? Math.min(...priced.map((l) => l.unitCents)) : 0;
  subtotal -= rewardCents;
  const fee = count * feeCents;
  return { lines: priced, count, subtotalCents: subtotal + donationCents, feeCents: fee, totalCents: subtotal + donationCents + fee, donationCents, rewardCents };
}

const DAY_MS = 86_400_000;
/**
 * Same rules as the app (mobile/src/lib/boost.ts). A pin that lasts until the event starts keeps the event on top
 * through its end ("on top through your event"); it never runs past the end. Buying again extends an active pin.
 */
export function boostWindow(o: { now: number; eventStart?: number; eventEnd: number; featuredFrom?: number | null; featuredUntil?: number | null; days: number }) {
  const active = !!o.featuredUntil && o.featuredUntil > o.now;
  const start = active ? o.featuredUntil! : o.now;
  const raw = start + o.days * DAY_MS;
  const until = raw >= (o.eventStart ?? o.eventEnd) ? o.eventEnd : Math.min(raw, o.eventEnd);
  return { from: active && o.featuredFrom ? o.featuredFrom : o.now, until };
}
/** True when this option buys nothing a shorter one doesn't (a shorter one already lasts until the event starts). */
export function boostWasted(o: { now: number; eventStart?: number; eventEnd: number; featuredUntil?: number | null; days: number }) {
  const start = o.featuredUntil && o.featuredUntil > o.now ? o.featuredUntil : o.now;
  if (start >= o.eventEnd || o.now >= o.eventEnd) return true;
  const reach = o.eventStart ?? o.eventEnd;
  return Object.keys(BOOSTS).map(Number).filter((d) => d < o.days).some((d) => start + d * DAY_MS >= reach);
}

/** The price guests actually pay per item, service fee included ("all-in"), for share pages and previews. */
const SERVICE_FEE_CENTS = 250;
const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
export function allInFrom(items: { price: number; qty: number; sold: number }[], isFree: boolean) {
  const open = items.filter((i) => i.qty - i.sold > 0);
  if (isFree || !items.length) return 'Free';
  if (!open.length) return 'Sold out';
  const lo = Math.min(...open.map((i) => Math.round(i.price * 100)));
  return `From ${money(lo + SERVICE_FEE_CENTS)} incl. fees`;
}

/** A last-call discount counts only while it is switched on and the event hasn't ended. */
export function lastCallPct(e: { lastCall?: { pct: number; from: string } | null; end: string }, now = Date.now()) {
  const lc = e.lastCall;
  if (!lc || !(lc.pct > 0)) return 0;
  return now >= new Date(lc.from).getTime() && now < new Date(e.end).getTime() ? Math.min(50, lc.pct) : 0;
}

/** Truck/host loyalty card: every `every` paid plates earns one free plate. */
export const loyaltyReady = (stamps: number, every?: number) => !!every && every >= 2 && stamps >= every;

/** The next `weeks` weekly dates after an event, keeping its length. */
export function weeklyCopies(start: string, end: string, weeks: number) {
  const s = new Date(start).getTime(); const len = new Date(end).getTime() - s;
  return Array.from({ length: weeks }, (_, i) => { const st = s + (i + 1) * 7 * DAY_MS; return { start: new Date(st).toISOString(), end: new Date(st + len).toISOString() }; });
}
