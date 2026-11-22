export type Plan = 'free' | 'silver' | 'gold' | 'platinum';
export type Feature = 'unlimited' | 'liveRsvp' | 'sales' | 'donations' | 'volunteers' | 'guestList';
const RANK: Record<Plan, number> = { free: 0, silver: 1, gold: 2, platinum: 3 };
const NEED: Record<Feature, number> = { unlimited: 1, liveRsvp: 1, sales: 2, donations: 2, volunteers: 3, guestList: 3 };
export const planAllows = (plan: Plan | undefined, f: Feature) => RANK[plan ?? 'free'] >= NEED[f];
export const FREE_EVENT_LIMIT = 5;
export const BOOSTS: Record<number, number> = { 3: 999, 7: 1999, 14: 3499 }; // days -> cents

/** Server-side price calculation. Never trust amounts from the client. */
export function priceOrder(
  items: { id: string; price: number; qty: number; sold: number }[],
  lines: { itemId: string; qty: number }[],
  donationCents: number,
  feeCents: number,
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
    const unitCents = Math.round(it.price * 100);
    subtotal += unitCents * qty;
    count += qty;
    priced.push({ itemId, qty, unitCents });
  }
  if (count === 0 && donationCents <= 0) throw new Error('empty-order');
  const fee = count * feeCents;
  return { lines: priced, count, subtotalCents: subtotal + donationCents, feeCents: fee, totalCents: subtotal + donationCents + fee, donationCents };
}
