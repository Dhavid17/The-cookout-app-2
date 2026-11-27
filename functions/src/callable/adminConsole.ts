/**
 * Functions behind the admin console (admin/ web app). Every one requires the admin claim, the admin role in
 * the database and two-step sign-in (requireAdmin), is rate limited, and writes to the audit log.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { db, FieldValue, nowIso } from '../lib/core';
import { requireAdmin, requireRecentLogin } from '../lib/guards';
import { log } from '../lib/log';
import { notify, notifyMany } from '../lib/notify';
import { rateLimit } from '../lib/rateLimit';
import { dailySeries, isStuck, topEvents, type Sale } from '../lib/stats';
import { STRIPE_SECRET_KEY, stripe } from '../lib/stripe';
import { id, parse, text } from '../lib/validate';
import { fulfilOrder, refundEventTickets } from './orders';

const opts = { cors: false } as const;
const piId = z.string().regex(/^pi_[A-Za-z0-9]{6,64}$/, 'Invalid order id');
const audit = (by: string, action: string, target: string, extra: object = {}) => db.collection('auditLog').add({ at: nowIso(), by, action, target, ...extra });
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();

/** Dashboard numbers: queues that need a person, totals and a 30-day series. */
export const adminStats = onCall({ ...opts, timeoutSeconds: 120, memory: '512MiB' }, async (req) => {
  const a = await requireAdmin(req);
  await rateLimit(`adminStats:${a.uid}`, 120, 3600);
  const since = daysAgo(30);
  const count = (q: FirebaseFirestore.Query) => q.count().get().then((s) => s.data().count);
  const [pending, oldest, reviews, reports, support, users, hosts, live, salesSnap, signupSnap, openOrders] = await Promise.all([
    count(db.collection('events').where('status', '==', 'pending')),
    db.collection('events').where('status', '==', 'pending').orderBy('updatedAt', 'asc').limit(1).get(),
    count(db.collection('reviews').where('status', '==', 'pending')),
    count(db.collection('reports').where('status', '==', 'open')),
    count(db.collection('support').where('status', '==', 'open')),
    count(db.collection('users')),
    count(db.collection('users').where('role', '==', 'host')),
    count(db.collection('events').where('status', '==', 'approved').where('end', '>=', nowIso())),
    db.collection('tickets').where('kind', '==', 'paid').where('createdAt', '>=', since).select('createdAt', 'total', 'fee', 'refundedAt', 'eventId').limit(20000).get(),
    db.collection('users').where('joinedAt', '>=', since).select('joinedAt').limit(20000).get(),
    db.collection('orders').where('status', 'in', ['pending', 'paid']).select('status', 'createdAt').limit(2000).get(),
  ]);
  const sales: Sale[] = salesSnap.docs.map((d) => ({ createdAt: d.get('createdAt'), total: d.get('total') ?? 0, fee: d.get('fee') ?? 0, refunded: !!d.get('refundedAt'), eventId: d.get('eventId') }));
  const series = dailySeries(sales, signupSnap.docs.map((d) => d.get('joinedAt') as string), 30);
  const top = topEvents(sales, 5);
  const titles = await Promise.all(top.map((t) => db.doc(`events/${t.eventId}`).get().then((s) => (s.get('title') as string) ?? 'Event')));
  return {
    queue: {
      eventsPending: pending, oldestPendingAt: oldest.docs[0]?.get('updatedAt') ?? null, reviewsPending: reviews, reportsOpen: reports, supportOpen: support,
      stuckOrders: openOrders.docs.filter((d) => isStuck({ status: d.get('status'), createdAt: d.get('createdAt') })).length,
    },
    totals: {
      users, hosts, liveEvents: live,
      revenue30Cents: series.reduce((x, d) => x + d.revenueCents, 0), fees30Cents: series.reduce((x, d) => x + d.feeCents, 0),
      orders30: series.reduce((x, d) => x + d.orders, 0), refunds30: sales.filter((s) => s.refunded).length, signups30: signupSnap.size,
    },
    series,
    topEvents: top.map((t, i) => ({ ...t, title: titles[i] })),
  };
});

/**
 * "Issue tickets" for a stuck order: asks Stripe whether the payment really went through, then runs the
 * same idempotent fulfilment the webhook uses (a second press can't make a second ticket).
 */
export const adminSyncOrder = onCall({ ...opts, secrets: [STRIPE_SECRET_KEY] }, async (req) => {
  const a = await requireAdmin(req);
  await rateLimit(`adminOrder:${a.uid}`, 60, 3600);
  const { orderId } = parse(z.object({ orderId: piId }).strict(), req.data);
  const pi = await stripe().paymentIntents.retrieve(orderId);
  const ref = db.doc(`orders/${orderId}`);
  let result: string;
  if (pi.status === 'succeeded') {
    if (pi.metadata?.kind !== 'order') throw new HttpsError('failed-precondition', 'This payment isn’t a plate or ticket order.');
    result = await fulfilOrder({ id: pi.id, amount: pi.amount, metadata: pi.metadata });
  } else if (pi.status === 'processing') {
    throw new HttpsError('failed-precondition', 'Stripe is still processing this payment. Try again in a few minutes.');
  } else {
    // Never charged: close it so it leaves the stuck list.
    await ref.set({ status: 'abandoned', note: `Stripe status: ${pi.status}`, updatedAt: nowIso() }, { merge: true });
    result = 'never-charged';
  }
  await audit(a.uid, 'order.sync', orderId, { result });
  return { result };
});

/** Refund an order in full. Asks Stripe first; refunds once (idempotency key) and marks the ticket refunded. */
export const adminRefundOrder = onCall({ ...opts, secrets: [STRIPE_SECRET_KEY] }, async (req) => {
  const a = await requireAdmin(req);
  requireRecentLogin(a, 60);
  await rateLimit(`adminRefund:${a.uid}`, 30, 3600);
  const { orderId, reason } = parse(z.object({ orderId: piId, reason: text(3, 200) }).strict(), req.data);
  const pi = await stripe().paymentIntents.retrieve(orderId);
  const ref = db.doc(`orders/${orderId}`);
  if (pi.status !== 'succeeded') {
    await ref.set({ status: 'abandoned', note: `Never charged (${pi.status})`, updatedAt: nowIso() }, { merge: true });
    return { result: 'never-charged' };
  }
  try {
    await stripe().refunds.create({ payment_intent: orderId, reason: 'requested_by_customer', metadata: { by: a.uid, reason } }, { idempotencyKey: `refund_${orderId}` });
  } catch (err) {
    const msg = String((err as Error).message ?? err);
    if (!/already been refunded/i.test(msg)) { log.error('admin refund failed', { orderId, err: msg }); throw new HttpsError('failed-precondition', 'Stripe couldn’t refund it. Check the payment in Stripe.'); }
  }
  const ticket = db.doc(`tickets/pi_${orderId}`);
  if ((await ticket.get()).exists) await ticket.update({ refundedAt: nowIso() });
  await ref.set({ status: 'refunded', refundedBy: a.uid, refundReason: reason, updatedAt: nowIso() }, { merge: true });
  if (pi.metadata?.uid) await notify(pi.metadata.uid, 'order', 'Refund on its way', 'We refunded your order in full. Banks usually show it in 5–10 days.', '/tickets');
  await audit(a.uid, 'order.refund', orderId, { reason, amountCents: pi.amount });
  return { result: 'refunded' };
});

/** Reply to a support message; the member gets it as a notification (and push). */
export const adminReplySupport = onCall(opts, async (req) => {
  const a = await requireAdmin(req);
  await rateLimit(`adminSupport:${a.uid}`, 200, 3600);
  const { ticketId, reply, close } = parse(z.object({ ticketId: id, reply: text(0, 1000), close: z.boolean() }).strict(), req.data);
  const ref = db.doc(`support/${ticketId}`);
  const t = (await ref.get()).data();
  if (!t) throw new HttpsError('not-found', 'Message not found.');
  await ref.update({
    ...(reply ? { replies: FieldValue.arrayUnion({ by: a.uid, text: reply, at: nowIso() }) } : {}),
    status: close ? 'done' : 'open', updatedAt: nowIso(),
  });
  if (reply) await notify(t.userId, 'system', 'The Cookout team replied', reply.slice(0, 180), '/settings/help');
  await audit(a.uid, close ? 'support.close' : 'support.reply', ticketId);
  return { ok: true };
});

/** Announcement to everyone, hosts only or guests only. Arrives as an in-app notification and a push. */
export const adminBroadcast = onCall({ ...opts, timeoutSeconds: 540, memory: '512MiB' }, async (req) => {
  const a = await requireAdmin(req);
  await rateLimit(`adminBroadcast:${a.uid}`, 5, 3600);
  const input = parse(z.object({
    title: text(3, 60), body: text(5, 180), audience: z.enum(['all', 'hosts', 'guests']),
    href: z.string().regex(/^\/[A-Za-z0-9/_?=&-]{0,120}$/).optional(),
  }).strict(), req.data);
  let q: FirebaseFirestore.Query = db.collection('users');
  if (input.audience === 'hosts') q = q.where('role', '==', 'host');
  if (input.audience === 'guests') q = q.where('role', '==', 'guest');
  const users = await q.select('suspended').limit(50000).get();
  const ids = users.docs.filter((d) => d.get('suspended') !== true).map((d) => d.id);
  await notifyMany(ids, 'system', input.title, input.body, input.href);
  const ref = await db.collection('broadcasts').add({ ...input, by: a.uid, at: nowIso(), sent: ids.length });
  await audit(a.uid, 'broadcast.send', ref.id, { audience: input.audience, sent: ids.length });
  return { sent: ids.length };
});

/** Take a live event down (rule-breaking, unsafe, fraud): cancels it, refunds every paid plate, tells everyone. */
export const adminTakeDownEvent = onCall({ ...opts, secrets: [STRIPE_SECRET_KEY], timeoutSeconds: 300 }, async (req) => {
  const a = await requireAdmin(req);
  requireRecentLogin(a, 60);
  await rateLimit(`adminTakeDown:${a.uid}`, 20, 3600);
  const { eventId, reason, refund } = parse(z.object({ eventId: id, reason: text(5, 300), refund: z.boolean() }).strict(), req.data);
  const ref = db.doc(`events/${eventId}`);
  const e = (await ref.get()).data();
  if (!e) throw new HttpsError('not-found', 'Event not found.');
  if (e.status === 'cancelled') return { refunded: 0 };
  await ref.update({ status: 'cancelled', adminNote: reason, cancelledBy: a.uid, updatedAt: nowIso() });
  const refunded = refund ? await refundEventTickets(eventId, `Removed by The Cookout: ${reason}`) : 0;
  const holders = await db.collection('tickets').where('eventId', '==', eventId).select('userId').get();
  await notifyMany(new Set([...holders.docs.map((d) => d.get('userId') as string), ...(e.rsvps ?? [])]), 'eventChange', 'Event cancelled',
    `${e.title} was cancelled.${refunded ? ' Paid plates are refunded to your card.' : ''}`, `/event/${eventId}`);
  await notify(e.hostId, 'system', 'Your event was taken down', reason, `/hosting/manage/${eventId}`);
  await audit(a.uid, 'event.takedown', eventId, { reason, refunded });
  return { refunded };
});

/** One-off maintenance: make the public profile for any account that's missing one. Never changes existing ones. */
export const adminBackfillProfiles = onCall({ ...opts, timeoutSeconds: 540 }, async (req) => {
  const a = await requireAdmin(req);
  await rateLimit(`adminBackfill:${a.uid}`, 3, 3600);
  const users = await db.collection('users').limit(20000).get();
  let made = 0;
  for (let i = 0; i < users.docs.length; i += 300) {
    const chunk = users.docs.slice(i, i + 300);
    const existing = await db.getAll(...chunk.map((u) => db.doc(`profiles/${u.id}`)));
    const batch = db.batch();
    chunk.forEach((u, j) => {
      if (existing[j].exists) return;
      const d = u.data();
      batch.create(db.doc(`profiles/${u.id}`), {
        name: d.name ?? '', avatarUri: d.avatarUri ?? null, bio: d.bio ?? '', area: d.area ?? '', groupName: d.groupName ?? null,
        hostType: d.hostType ?? 'individual', isHost: d.role === 'host', joinedAt: d.joinedAt ?? null,
      });
      made++;
    });
    await batch.commit();
  }
  await audit(a.uid, 'profiles.backfill', 'profiles', { made });
  return { made };
});
