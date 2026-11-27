/**
 * The console's data. Live: real-time Firestore listeners (staff accounts can read these collections; the
 * rules refuse everyone else) and Cloud Functions for every change. Demo: the same shapes from sample data,
 * with changes applied locally so every screen can be tried.
 */
import { useRef, useSyncExternalStore } from 'react';
import { LIVE } from '@/config';
import { makeDemo } from './demo';
import type { AdminEvent, AuditEntry, Broadcast, Member, Order, Report, Review, Stats, SupportMsg, Ticket } from '@/lib/types';

export type Data = {
  ready: boolean;
  me: string | null;
  members: Member[]; events: AdminEvent[]; tickets: Ticket[]; orders: Order[]; reviews: Review[];
  reports: Report[]; support: SupportMsg[]; audit: AuditEntry[]; broadcasts: Broadcast[];
  stats: Stats | null;
  toast: { text: string; kind: 'ok' | 'error'; at: number } | null;
};

let state: Data = { ready: false, me: null, members: [], events: [], tickets: [], orders: [], reviews: [], reports: [], support: [], audit: [], broadcasts: [], stats: null, toast: null };
const subs = new Set<() => void>();
export const getData = () => state;
export function setData(patch: Partial<Data> | ((s: Data) => Partial<Data>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** Select from the store. The result is recomputed only when the store changes, so selectors may build new objects. */
export function useData<T>(sel: (s: Data) => T): T {
  const memo = useRef<{ s: Data; v: T } | null>(null);
  return useSyncExternalStore(subscribe, () => {
    if (!memo.current || memo.current.s !== state) memo.current = { s: state, v: sel(state) };
    return memo.current.v;
  });
}
export const toast = (text: string, kind: 'ok' | 'error' = 'ok') => setData({ toast: { text, kind, at: Date.now() } });

// ---------- lookups ----------
export const memberName = (id: string) => state.members.find((m) => m.id === id)?.name ?? 'Unknown member';
export const hostLabel = (id: string) => { const m = state.members.find((x) => x.id === id); return m?.groupName ?? m?.name ?? 'Unknown host'; };

// ---------- loading ----------
let stop: (() => void) | null = null;

export async function startData(uid: string) {
  stop?.();
  if (!LIVE) {
    setData({ ...makeDemo(), me: uid, ready: true });
    setData({ stats: computeStats() });
    return;
  }
  const { fb } = await import('@/lib/firebase');
  const { collection, limit, onSnapshot, orderBy, query } = await import('firebase/firestore');
  const { db } = fb();
  const pending = new Set(['members', 'events', 'tickets', 'orders']);
  const watch = <K extends keyof Data>(key: K, coll: string, field: string, n: number, map: (id: string, d: Record<string, unknown>) => unknown) =>
    onSnapshot(query(collection(db, coll), orderBy(field, 'desc'), limit(n)), (snap) => {
      pending.delete(key as string);
      setData({ [key]: snap.docs.map((d) => map(d.id, d.data())), ready: pending.size === 0 } as Partial<Data>);
    }, (err) => toast(err.code === 'permission-denied' ? 'Your session lost admin access. Sign in again.' : 'Lost connection to the database.', 'error'));
  const plain = (id: string, d: Record<string, unknown>) => {
    const o: Record<string, unknown> = { id };
    for (const [k, v] of Object.entries(d)) o[k] = v === null ? undefined : v;
    return o;
  };
  const offs = [
    watch('members', 'users', 'joinedAt', 3000, plain),
    watch('events', 'events', 'updatedAt', 1500, (id, d) => ({ rsvps: [], items: [], ...plain(id, d) })),
    watch('tickets', 'tickets', 'createdAt', 4000, (id, d) => ({ lines: [], ...plain(id, d) })),
    watch('orders', 'orders', 'createdAt', 2000, plain),
    watch('reviews', 'reviews', 'createdAt', 500, plain),
    watch('reports', 'reports', 'createdAt', 500, plain),
    watch('support', 'support', 'createdAt', 500, plain),
    watch('audit', 'auditLog', 'at', 400, plain),
    watch('broadcasts', 'broadcasts', 'at', 50, plain),
  ];
  setData({ me: uid });
  stop = () => offs.forEach((f) => f());
  void refreshStats();
}

export function stopData() {
  stop?.(); stop = null;
  setData({ ready: false, me: null, members: [], events: [], tickets: [], orders: [], reviews: [], reports: [], support: [], audit: [], broadcasts: [], stats: null });
}

export async function refreshStats() {
  if (!LIVE) { setData({ stats: computeStats() }); return; }
  try {
    const { call } = await import('@/lib/firebase');
    setData({ stats: await call<object, Stats>('adminStats', {}) });
  } catch { toast('Couldn’t load the dashboard numbers.', 'error'); }
}

/** Demo-mode version of the adminStats function (same rules: refunds excluded, last 30 UTC days). */
function computeStats(): Stats {
  const s = state; const since = Date.now() - 30 * 86400000;
  const end = new Date(); const base = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  const series = Array.from({ length: 30 }, (_, i) => ({ day: new Date(base - (29 - i) * 86400000).toISOString().slice(0, 10), revenueCents: 0, feeCents: 0, orders: 0, signups: 0 }));
  const idx = new Map(series.map((d, i) => [d.day, i]));
  const recent = s.tickets.filter((t) => t.kind === 'paid' && +new Date(t.createdAt) >= since);
  for (const t of recent) { if (t.refundedAt) continue; const i = idx.get(t.createdAt.slice(0, 10)); if (i === undefined) continue; series[i].revenueCents += Math.round(t.total * 100); series[i].feeCents += Math.round(t.fee * 100); series[i].orders++; }
  for (const m of s.members) { const i = idx.get(m.joinedAt.slice(0, 10)); if (i !== undefined) series[i].signups++; }
  const top = new Map<string, { eventId: string; title: string; revenueCents: number; orders: number }>();
  for (const t of recent) { if (t.refundedAt) continue; const r = top.get(t.eventId) ?? { eventId: t.eventId, title: s.events.find((e) => e.id === t.eventId)?.title ?? 'Event', revenueCents: 0, orders: 0 }; r.revenueCents += Math.round(t.total * 100); r.orders++; top.set(t.eventId, r); }
  const pending = s.events.filter((e) => e.status === 'pending').sort((a, b) => +new Date(a.updatedAt) - +new Date(b.updatedAt));
  return {
    queue: {
      eventsPending: pending.length, oldestPendingAt: pending[0]?.updatedAt ?? null, reviewsPending: s.reviews.filter((r) => r.status === 'pending').length,
      reportsOpen: s.reports.filter((r) => r.status === 'open').length, supportOpen: s.support.filter((x) => x.status === 'open').length, stuckOrders: s.orders.filter(isStuckOrder).length,
    },
    totals: {
      users: s.members.length, hosts: s.members.filter((m) => m.role === 'host').length, liveEvents: s.events.filter((e) => e.status === 'approved' && +new Date(e.end) > Date.now()).length,
      revenue30Cents: series.reduce((a, d) => a + d.revenueCents, 0), fees30Cents: series.reduce((a, d) => a + d.feeCents, 0), orders30: series.reduce((a, d) => a + d.orders, 0),
      refunds30: recent.filter((t) => t.refundedAt).length, signups30: series.reduce((a, d) => a + d.signups, 0),
    },
    series, topEvents: [...top.values()].sort((a, b) => b.revenueCents - a.revenueCents).slice(0, 5),
  };
}

export const isStuckOrder = (o: Order) => o.status === 'paid' || (o.status === 'pending' && Date.now() - +new Date(o.createdAt) > 20 * 60000);
