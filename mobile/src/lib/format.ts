import { addDays, differenceInCalendarDays, format, isSameDay, isThisWeek, isWeekend, nextSaturday, startOfDay } from 'date-fns';
import type { CookoutEvent } from '@/data/types';

export const money = (n: number) => (n === 0 ? 'Free' : `$${n.toFixed(2).replace(/\.00$/, '')}`);
export const money2 = (n: number) => `$${n.toFixed(2)}`;

export const SERVICE_FEE = 2.5;

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const diff = differenceInCalendarDays(d, new Date());
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff > 1 && diff < 7) return format(d, 'EEEE');
  return format(d, 'EEE, MMM d');
}

export const timeRange = (s: string, e: string) => `${format(new Date(s), 'h:mm a')} – ${format(new Date(e), 'h:mm a')}`;
export const shortDate = (iso: string) => format(new Date(iso), 'MMM d');
export const fullDate = (iso: string) => format(new Date(iso), 'EEEE, MMMM d');
export const clock = (iso: string) => format(new Date(iso), 'h:mm a');

export function relTime(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  return format(new Date(iso), 'MMM d');
}

/** "just now" / "5m ago" */
export const ago = (iso: string) => { const r = relTime(iso); return r === 'now' ? 'just now' : /^\d/.test(r) ? `${r} ago` : r; };

export function isThisWeekend(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sat = isWeekend(now) ? startOfDay(now) : nextSaturday(now);
  const mon = addDays(startOfDay(sat), sat.getDay() === 6 ? 2 : 1);
  return (isWeekend(d) || d.getDay() === 5 && d.getHours() >= 17) && d >= startOfDay(now) && d < mon;
}

export const lowestPrice = (e: CookoutEvent) => (e.isFree || e.items.length === 0 ? 0 : Math.min(...e.items.map((i) => i.price)));
export const platesLeft = (e: CookoutEvent) => e.items.reduce((a, i) => a + Math.max(0, i.qty - i.sold), 0);
export const sold = (e: CookoutEvent) => e.items.reduce((a, i) => a + i.sold, 0);
export const revenue = (e: CookoutEvent) => e.items.reduce((a, i) => a + i.sold * i.price, 0);

/** Haversine distance in miles. */
export function miles(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 3958.8;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const uid = (p = '') => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export const ticketCode = () => 'CK-' + Math.random().toString(36).slice(2, 6).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();

export { isSameDay, isThisWeek };

/** "just now", "6 min ago", "2 hr ago", "3 days ago" (the wording on truck cards). */
export function sinceWords(iso: string, now = Date.now()) {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

/** "11 AM", "NOON", "6:30 PM" */
export function shortClock(iso: string) {
  const d = new Date(iso);
  if (d.getHours() === 12 && d.getMinutes() === 0) return 'noon';
  return format(d, d.getMinutes() ? 'h:mm a' : 'h a');
}

/** "0.6 mi", "12 mi" */
export const mi = (n: number) => `${n < 10 ? n.toFixed(1) : Math.round(n)} mi`;

/** What a guest really pays for one item: the price plus the service fee. Shown everywhere so there's no surprise at checkout. */
export const allIn = (price: number) => (price === 0 ? 0 : Math.round((price + SERVICE_FEE) * 100) / 100);
/** "$14.50" for a plate, "Free" for free. */
export const moneyAllIn = (price: number) => money(allIn(price));

/** Last-call discount that applies right now (same rule as the server). */
export function lastCallPct(e: { lastCall?: { pct: number; from: string } | null; end: string }, now = Date.now()) {
  const lc = e.lastCall;
  if (!lc || !(lc.pct > 0)) return 0;
  return now >= new Date(lc.from).getTime() && now < new Date(e.end).getTime() ? Math.min(50, lc.pct) : 0;
}
/** Price of one plate after any last-call discount. */
export const salePrice = (price: number, e: Parameters<typeof lastCallPct>[0]) => Math.round(price * (1 - lastCallPct(e) / 100) * 100) / 100;
