/** Every change the console can make. Live: a Cloud Function that re-checks admin rights. Demo: applied locally. */
import { LIVE } from '@/config';
import { getData, refreshStats, setData, toast } from './store';
import type { AuditEntry, EventStatus, Role } from '@/lib/types';

async function run<I, O>(fn: string, input: I, demo: () => O, ok?: string | ((o: O) => string)): Promise<O | null> {
  try {
    let out: O;
    if (LIVE) {
      const { call } = await import('@/lib/firebase');
      out = await call<I, O>(fn, input);
    } else {
      await new Promise((r) => setTimeout(r, 450));
      out = demo();
    }
    if (ok) toast(typeof ok === 'function' ? ok(out) : ok);
    void refreshStats();
    return out;
  } catch (e) {
    const { friendly } = await import('@/lib/firebase');
    toast(friendly(e), 'error');
    return null;
  }
}

const now = () => new Date().toISOString();
const log = (action: string, target: string, extra: Record<string, unknown> = {}) =>
  setData((s) => ({ audit: [{ id: `a${Date.now()}`, at: now(), by: s.me ?? 'u_admin', action, target, ...extra } as AuditEntry, ...s.audit] }));

export const actions = {
  reviewEvent: (eventId: string, decision: 'approve' | 'changes' | 'reject', note?: string) =>
    run('adminReviewEvent', { eventId, decision, ...(note ? { note } : {}) }, () => {
      const status: EventStatus = decision === 'approve' ? 'approved' : decision === 'changes' ? 'changes' : 'rejected';
      setData((s) => ({ events: s.events.map((e) => (e.id === eventId ? { ...e, status, adminNote: note, reviewedAt: now(), updatedAt: now() } : e)) }));
      log(`event.${decision === 'approve' ? 'approve' : decision}`, eventId, note ? { note } : {});
      return { ok: true };
    }, decision === 'approve' ? 'Approved. It’s live now.' : decision === 'changes' ? 'Sent back to the host for changes.' : 'Rejected. The host has been told why.'),

  takeDown: (eventId: string, reason: string, refund: boolean) =>
    run('adminTakeDownEvent', { eventId, reason, refund }, () => {
      let refunded = 0;
      setData((s) => ({
        events: s.events.map((e) => (e.id === eventId ? { ...e, status: 'cancelled', adminNote: reason, updatedAt: now() } : e)),
        tickets: s.tickets.map((t) => (t.eventId === eventId && t.kind === 'paid' && !t.refundedAt && refund ? (refunded++, { ...t, refundedAt: now() }) : t)),
      }));
      log('event.takedown', eventId, { reason, refunded });
      return { refunded };
    }, (o) => `Event taken down.${o.refunded ? ` ${o.refunded} orders refunded.` : ''}`),

  syncOrder: (orderId: string) =>
    run<{ orderId: string }, { result: string }>('adminSyncOrder', { orderId }, () => {
      const o = getData().orders.find((x) => x.id === orderId);
      const charged = o?.status === 'paid';
      setData((s) => ({ orders: s.orders.map((x) => (x.id === orderId ? { ...x, status: charged ? 'fulfilled' : 'abandoned', ticketId: charged ? `pi_${orderId}` : undefined, note: charged ? undefined : 'Stripe status: requires_payment_method', updatedAt: now() } : x)) }));
      log('order.sync', orderId, { result: charged ? 'ok' : 'never-charged' });
      return { result: charged ? 'ok' : 'never-charged' };
    }, (o) => ({ ok: 'Tickets issued. The buyer can see them now.', duplicate: 'Tickets were already issued — nothing changed.', 'never-charged': 'The buyer was never charged. The order is closed.', oversold: 'Sold out before it could be filled, so it was refunded.', unavailable: 'The event closed, so the order was refunded.' } as Record<string, string>)[o.result] ?? 'Done.'),

  refundOrder: (orderId: string, reason: string) =>
    run<{ orderId: string; reason: string }, { result: string }>('adminRefundOrder', { orderId, reason }, () => {
      setData((s) => ({
        orders: s.orders.map((x) => (x.id === orderId ? { ...x, status: 'refunded', refundReason: reason, updatedAt: now() } : x)),
        tickets: s.tickets.map((t) => (t.id === `pi_${orderId}` ? { ...t, refundedAt: now() } : t)),
      }));
      log('order.refund', orderId, { reason });
      return { result: 'refunded' };
    }, (o) => (o.result === 'refunded' ? 'Refunded in full. The buyer usually sees it in 5–10 days.' : 'The buyer was never charged, so there was nothing to refund.')),

  moderateReview: (reviewId: string, approve: boolean) =>
    run('moderateReview', { reviewId, approve }, () => {
      setData((s) => ({ reviews: s.reviews.map((r) => (r.id === reviewId ? { ...r, status: approve ? 'approved' : 'rejected' } : r)) }));
      log(approve ? 'review.approve' : 'review.reject', reviewId);
      return { ok: true };
    }, approve ? 'Review published.' : 'Review hidden.'),

  resolveReport: (reportId: string, status: 'resolved' | 'dismissed') =>
    run('resolveReport', { reportId, status }, () => {
      setData((s) => ({ reports: s.reports.map((r) => (r.id === reportId ? { ...r, status } : r)) }));
      log(`report.${status}`, reportId);
      return { ok: true };
    }, status === 'resolved' ? 'Marked resolved.' : 'Dismissed.'),

  setRole: (userId: string, role: Role) =>
    run('setUserRole', { userId, role }, () => {
      setData((s) => ({ members: s.members.map((m) => (m.id === userId ? { ...m, role } : m)) }));
      log('user.role', userId, { role });
      return { ok: true };
    }, `Role changed to ${role}.`),

  setSuspended: (userId: string, suspended: boolean) =>
    run('setSuspended', { userId, suspended }, () => {
      setData((s) => ({ members: s.members.map((m) => (m.id === userId ? { ...m, suspended } : m)) }));
      log(suspended ? 'user.suspend' : 'user.restore', userId);
      return { ok: true };
    }, suspended ? 'Account suspended and signed out everywhere.' : 'Account restored.'),

  replySupport: (ticketId: string, reply: string, close: boolean) =>
    run('adminReplySupport', { ticketId, reply, close }, () => {
      setData((s) => ({ support: s.support.map((t) => (t.id === ticketId ? { ...t, status: close ? 'done' : 'open', replies: reply ? [...(t.replies ?? []), { by: s.me ?? 'u_admin', text: reply, at: now() }] : t.replies } : t)) }));
      log(close ? 'support.close' : 'support.reply', ticketId);
      return { ok: true };
    }, reply ? 'Reply sent. They’ll get a notification.' : 'Marked done.'),

  broadcast: (title: string, body: string, audience: 'all' | 'hosts' | 'guests', href?: string) =>
    run<object, { sent: number }>('adminBroadcast', { title, body, audience, ...(href ? { href } : {}) }, () => {
      const s = getData();
      const sent = s.members.filter((m) => !m.suspended && (audience === 'all' || (audience === 'hosts' ? m.role === 'host' : m.role === 'guest'))).length;
      setData((x) => ({ broadcasts: [{ id: `b${Date.now()}`, title, body, audience, by: x.me ?? 'u_admin', at: now(), sent }, ...x.broadcasts] }));
      log('broadcast.send', 'broadcast', { sent });
      return { sent };
    }, (o) => `Sent to ${o.sent.toLocaleString()} people.`),

  backfillProfiles: () =>
    run<object, { made: number }>('adminBackfillProfiles', {}, () => { log('profiles.backfill', 'profiles', { made: 0 }); return { made: 0 }; },
      (o) => (o.made ? `Done. New profiles made: ${o.made}.` : 'Every account already has a profile.')),
};
