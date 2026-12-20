import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { canDoor } from '../lib/team';
import { rewardReferral } from './phase3';
import { db, FieldValue, nowIso, SERVICE_FEE_CENTS } from '../lib/core';
import { requireUser } from '../lib/guards';
import { notify } from '../lib/notify';
import { BOOSTS, boostWasted, lastCallPct, loyaltyReady, planAllows, priceOrder, type Plan } from '../lib/plans';
import { rateLimit } from '../lib/rateLimit';
import { STRIPE_SECRET_KEY, stripe } from '../lib/stripe';
import { id, parse, text } from '../lib/validate';
import { ticketCode } from '../lib/codes';
import { log } from '../lib/log';
import { slotOpen, type Slot } from '../lib/slots';

const withStripe = { secrets: [STRIPE_SECRET_KEY], cors: false };

async function stripeCustomer(uid: string) {
  const ref = db.doc(`users/${uid}/private/stripe`);
  const existing = (await ref.get()).get('customerId') as string | undefined;
  if (existing) return existing;
  const c = await stripe().customers.create({ metadata: { uid } }, { idempotencyKey: `customer_${uid}` });
  await ref.set({ customerId: c.id }, { merge: true });
  return c.id;
}

async function canAttend(uid: string, eventId: string, e: FirebaseFirestore.DocumentData) {
  if (e.status !== 'approved') throw new HttpsError('failed-precondition', 'This event isn’t open.');
  if (new Date(e.end).getTime() < Date.now()) throw new HttpsError('failed-precondition', 'This event has ended.');
  if (e.hostId === uid) throw new HttpsError('failed-precondition', 'You’re the host of this event.');
  const host = (await db.doc(`users/${e.hostId}`).get()).data();
  if (host?.blocked?.includes(uid)) throw new HttpsError('permission-denied', 'You can’t join this event.');
  if (e.isPrivate) {
    const r = (await db.doc(`requests/${eventId}_${uid}`).get()).data();
    if (r?.status !== 'accepted') throw new HttpsError('permission-denied', 'Ask the host to come first.');
  }
}

const checkoutInput = z.object({
  checkoutId: z.string().uuid(),
  eventId: id,
  lines: z.array(z.object({ itemId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), qty: z.number().int().min(0).max(10) })).max(10),
  donation: z.number().int().min(0).max(500).default(0),
  slotId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/).optional(),
  /** Spend a full loyalty card on this order: one plate free. */
  useReward: z.boolean().optional(),
  /** Paying as part of a group order. */
  groupId: id.optional(),
}).strict();

/**
 * Start a card payment. Prices, fees and availability come from the database, never the client.
 * The ticket is created by the Stripe webhook only after Stripe confirms the payment.
 */
export const createCheckout = onCall(withStripe, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`checkout:${c.uid}`, 20, 600);
  const input = parse(checkoutInput, req.data);
  const e = (await db.doc(`events/${input.eventId}`).get()).data();
  if (!e) throw new HttpsError('not-found', 'Event not found.');
  await canAttend(c.uid, input.eventId, e);
  if (input.donation > 0 && !e.donations) throw new HttpsError('invalid-argument', 'This event doesn’t take donations.');
  const host = (await db.doc(`users/${e.hostId}`).get()).data();
  if (!planAllows(host?.plan as Plan, 'sales')) throw new HttpsError('failed-precondition', 'This host can’t take payments right now.');

  let reward = false;
  if (input.useReward) {
    const card = (await db.doc(`loyalty/${e.hostId}_${c.uid}`).get()).data();
    if (!loyaltyReady(card?.stamps ?? 0, host?.loyalty?.every)) throw new HttpsError('failed-precondition', 'Your loyalty card isn’t full yet.');
    reward = true;
  }
  if (input.groupId) {
    const g = (await db.doc(`groups/${input.groupId}`).get()).data();
    if (!g || g.eventId !== input.eventId || !(g.members ?? []).includes(c.uid)) throw new HttpsError('permission-denied', 'Join the group first.');
  }

  const credits = ((await db.doc(`users/${c.uid}`).get()).get('feeCredits') as number | undefined) ?? 0;

  let order;
  try {
    order = priceOrder(e.items ?? [], input.lines, input.donation * 100, SERVICE_FEE_CENTS, { lastCallPct: lastCallPct(e as never), reward });
  } catch (err) {
    const m = (err as Error).message;
    throw new HttpsError('failed-precondition', m.startsWith('sold-out') ? 'Some plates just sold out. Lower the number and try again.' : m === 'empty-order' ? 'Pick at least one plate.' : 'That item isn’t available.');
  }
  if (order.count > 20) throw new HttpsError('invalid-argument', 'Up to 20 plates per order.');
  // Bring-a-friend credit: one service fee waived (Cookout covers it; the host is paid in full).
  const feeCreditCents = credits > 0 && order.count > 0 ? SERVICE_FEE_CENTS : 0;
  order = { ...order, feeCents: order.feeCents - feeCreditCents, totalCents: order.totalCents - feeCreditCents };
  if (!slotOpen(e.pickupSlots as Slot[] | undefined, input.slotId)) throw new HttpsError('failed-precondition', input.slotId ? 'That pickup time just filled up. Pick another one.' : 'Pick a pickup time.');

  const customer = await stripeCustomer(c.uid);
  const [ephemeralKey, pi] = await Promise.all([
    stripe().ephemeralKeys.create({ customer }, { apiVersion: '2026-11-18.endive' }),
    stripe().paymentIntents.create({
      amount: order.totalCents,
      currency: 'usd',
      customer,
      automatic_payment_methods: { enabled: true },
      transfer_group: input.eventId,
      metadata: {
        kind: 'order', uid: c.uid, eventId: input.eventId, hostId: e.hostId,
        lines: JSON.stringify(order.lines.map((l) => [l.itemId, l.qty, l.unitCents])),
        donationCents: String(order.donationCents), feeCents: String(order.feeCents), subtotalCents: String(order.subtotalCents),
        ...(input.slotId ? { slotId: input.slotId } : {}),
        ...(order.rewardCents ? { rewardCents: String(order.rewardCents) } : {}),
        ...(feeCreditCents ? { feeCreditCents: String(feeCreditCents) } : {}),
        ...(input.groupId ? { groupId: input.groupId } : {}),
      },
    }, { idempotencyKey: `checkout_${c.uid}_${input.checkoutId}` }),
  ]);
  // Order ledger: lets the team see payments that never turned into tickets (see adminConsole.ts).
  await db.doc(`orders/${pi.id}`).set({
    kind: 'order', uid: c.uid, eventId: input.eventId, hostId: e.hostId, eventTitle: e.title ?? '', amountCents: order.totalCents,
    count: order.count, status: 'pending', createdAt: nowIso(), updatedAt: nowIso(),
  }, { merge: true });
  return { paymentIntent: pi.client_secret, ephemeralKey: ephemeralKey.secret, customer, totalCents: order.totalCents };
});

/** Paid boost into the Featured strip (Android / web only — hidden on iPhone). */
export const createBoostCheckout = onCall(withStripe, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`boost:${c.uid}`, 10, 3600);
  const { eventId, days, checkoutId } = parse(z.object({ eventId: id, days: z.union([z.literal(3), z.literal(7), z.literal(14)]), checkoutId: z.string().uuid() }).strict(), req.data);
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!e || e.hostId !== c.uid) throw new HttpsError('permission-denied', 'Not your event.');
  if (e.status !== 'approved') throw new HttpsError('failed-precondition', 'Only live events can be promoted.');
  const now = Date.now();
  if (new Date(e.end).getTime() <= now) throw new HttpsError('failed-precondition', 'This event has ended.');
  if (boostWasted({ now, eventStart: new Date(e.start).getTime(), eventEnd: new Date(e.end).getTime(), featuredUntil: e.featuredUntil ? new Date(e.featuredUntil).getTime() : null, days }))
    throw new HttpsError('failed-precondition', 'A shorter pin already keeps you on top through your event. Pick fewer days.');
  const customer = await stripeCustomer(c.uid);
  const [ephemeralKey, pi] = await Promise.all([
    stripe().ephemeralKeys.create({ customer }, { apiVersion: '2026-11-18.endive' }),
    stripe().paymentIntents.create({ amount: BOOSTS[days], currency: 'usd', customer, automatic_payment_methods: { enabled: true }, metadata: { kind: 'boost', uid: c.uid, eventId, days: String(days) } },
      { idempotencyKey: `boost_${c.uid}_${checkoutId}` }),
  ]);
  await db.doc(`orders/${pi.id}`).set({
    kind: 'boost', uid: c.uid, eventId, hostId: c.uid, eventTitle: e.title ?? '', amountCents: BOOSTS[days], count: days, status: 'pending', createdAt: nowIso(), updatedAt: nowIso(),
  }, { merge: true });
  return { paymentIntent: pi.client_secret, ephemeralKey: ephemeralKey.secret, customer };
});

/** Free RSVP toggle. Also creates/removes the RSVP ticket used for door check-in. */
export const toggleRsvp = onCall({ cors: false }, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`rsvp:${c.uid}`, 30, 3600);
  const { eventId } = parse(z.object({ eventId: id }).strict(), req.data);
  const ref = db.doc(`events/${eventId}`);
  const e = (await ref.get()).data();
  if (!e) throw new HttpsError('not-found', 'Event not found.');
  await canAttend(c.uid, eventId, e);
  if ((e.items ?? []).length > 0) throw new HttpsError('failed-precondition', 'This event sells plates — use checkout.');
  const ticketRef = db.doc(`tickets/rsvp_${eventId}_${c.uid}`);
  const going = await db.runTransaction(async (tx) => {
    const fresh = (await tx.get(ref)).data()!;
    const rsvps: string[] = fresh.rsvps ?? [];
    if (rsvps.includes(c.uid)) {
      tx.update(ref, { rsvps: FieldValue.arrayRemove(c.uid) });
      tx.delete(ticketRef);
      return false;
    }
    if (rsvps.length >= fresh.capacity) throw new HttpsError('resource-exhausted', 'This event is full.');
    tx.update(ref, { rsvps: FieldValue.arrayUnion(c.uid) });
    tx.set(ticketRef, { eventId, hostId: fresh.hostId, userId: c.uid, kind: 'rsvp', code: ticketCode(), lines: [], subtotal: 0, fee: 0, total: 0, createdAt: nowIso(), checkedInAt: null });
    return true;
  });
  if (going) await notify(e.hostId, 'request', 'New RSVP', `Someone is going to ${e.title}.`, `/hosting/manage/${eventId}`, { fromUid: c.uid });
  return { going };
});

/** Ask to come to a private event. Request id is deterministic so a user can only have one per event. */
export const requestJoin = onCall({ cors: false }, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`request:${c.uid}`, 10, 3600);
  const { eventId, note } = parse(z.object({ eventId: id, note: text(0, 300) }).strict(), req.data);
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!e || e.status !== 'approved' || !e.isPrivate) throw new HttpsError('failed-precondition', 'This event doesn’t take requests.');
  if (e.hostId === c.uid) throw new HttpsError('failed-precondition', 'You’re the host.');
  const ref = db.doc(`requests/${eventId}_${c.uid}`);
  try {
    await ref.create({ eventId, hostId: e.hostId, userId: c.uid, note, status: 'pending', createdAt: nowIso() });
  } catch {
    throw new HttpsError('already-exists', 'You already asked to come.');
  }
  await notify(e.hostId, 'request', 'New request to join', `Someone asked to come to ${e.title}.`, `/hosting/manage/${eventId}?tab=requests`, { fromUid: c.uid });
  return { ok: true };
});

export const respondRequest = onCall({ cors: false }, async (req) => {
  const c = await requireUser(req);
  const { requestId, accept } = parse(z.object({ requestId: z.string().regex(/^[A-Za-z0-9_-]{1,260}$/), accept: z.boolean() }).strict(), req.data);
  const ref = db.doc(`requests/${requestId}`);
  const r = await db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data();
    if (!d || d.hostId !== c.uid) throw new HttpsError('permission-denied', 'Not your event.');
    if (d.status !== 'pending') throw new HttpsError('failed-precondition', 'Already answered.');
    tx.update(ref, { status: accept ? 'accepted' : 'declined', answeredAt: nowIso() });
    return d;
  });
  const e = (await db.doc(`events/${r.eventId}`).get()).data();
  await notify(r.userId, 'request', accept ? 'You’re in!' : 'Request declined', accept ? `${e?.title}: the host said yes. Grab your seat now.` : `${e?.title}: the host couldn’t fit you this time.`, `/event/${r.eventId}`);
  return { ok: true };
});

/** Door check-in. Only the event's host can check people in, only for that event, only once. */
export const checkIn = onCall({ cors: false }, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`checkin:${c.uid}`, 600, 3600);
  const { eventId, code } = parse(z.object({ eventId: id, code: z.string().trim().toUpperCase().regex(/^CK-[A-Z0-9-]{4,24}$/) }).strict(), req.data);
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!canDoor(e as never, c.uid)) throw new HttpsError('permission-denied', 'Only the host and their team can check guests in.');
  const q = await db.collection('tickets').where('code', '==', code).limit(1).get();
  if (q.empty) return { status: 'not-found' };
  const t = q.docs[0];
  if (t.get('eventId') !== eventId) return { status: 'wrong-event' };
  if (t.get('refundedAt')) return { status: 'refunded' };
  const result = await db.runTransaction(async (tx) => {
    const fresh = await tx.get(t.ref);
    if (fresh.get('checkedInAt')) return 'already';
    tx.update(t.ref, { checkedInAt: nowIso(), checkedInBy: c.uid });
    return 'ok';
  });
  const guest = (await db.doc(`profiles/${t.get('userId')}`).get()).get('name') ?? 'Guest';
  return { status: result, name: guest, kind: t.get('kind'), lines: t.get('lines') };
});

/** Refund every paid, unrefunded ticket for an event (used on cancellation). Idempotent per ticket. */
export async function refundEventTickets(eventId: string, reason: string) {
  const tickets = await db.collection('tickets').where('eventId', '==', eventId).where('kind', '==', 'paid').get();
  let n = 0;
  for (const t of tickets.docs) {
    if (t.get('refundedAt') || !t.get('paymentIntentId')) continue;
    try {
      await stripe().refunds.create({ payment_intent: t.get('paymentIntentId'), reason: 'requested_by_customer', metadata: { eventId, reason } }, { idempotencyKey: `refund_${t.id}` });
      await t.ref.update({ refundedAt: nowIso() });
      n++;
    } catch (err) {
      log.error('refund failed', { ticketId: t.id, eventId, err: String(err) });
    }
  }
  return n;
}

/** Fulfil a confirmed order. Called only from the verified Stripe webhook. Oversold orders are refunded. */
export async function fulfilOrder(pi: { id: string; amount: number; metadata: Record<string, string> }) {
  const { uid, eventId, hostId } = pi.metadata;
  const lines = JSON.parse(pi.metadata.lines || '[]') as [string, number, number][];
  const ticketRef = db.doc(`tickets/pi_${pi.id}`);
  const evRef = db.doc(`events/${eventId}`);
  const outcome = await db.runTransaction(async (tx) => {
    if ((await tx.get(ticketRef)).exists) return 'duplicate';
    const e = (await tx.get(evRef)).data();
    const waitRef = uid ? evRef.collection('waitlist').doc(uid) : null;
    const waiting = waitRef ? (await tx.get(waitRef)).exists : false;
    if (!e || e.status !== 'approved') return 'unavailable';
    const items = [...(e.items ?? [])] as { id: string; name: string; qty: number; sold: number }[];
    for (const [itemId, qty] of lines) {
      const it = items.find((i) => i.id === itemId);
      if (!it || it.qty - it.sold < qty) return 'oversold';
    }
    for (const [itemId, qty] of lines) {
      const it = items.find((i) => i.id === itemId)! as { qty: number; sold: number; soldOutAt?: string };
      it.sold += qty;
      if (it.sold >= it.qty && !it.soldOutAt) it.soldOutAt = nowIso(); // for host insights: how fast it went
    }
    // The window was open at checkout; if it filled while the card was processing we still honour the paid order.
    const slots = [...(e.pickupSlots ?? [])] as Slot[];
    const slot = pi.metadata.slotId ? slots.find((s) => s.id === pi.metadata.slotId) : undefined;
    if (slot) slot.taken += 1;
    tx.update(evRef, { items, ...(slot ? { pickupSlots: slots } : {}) });
    if (waitRef && waiting) { tx.delete(waitRef); tx.update(evRef, { waitlistCount: FieldValue.increment(-1) }); }
    tx.set(ticketRef, {
      eventId, hostId, userId: uid, kind: 'paid', code: ticketCode(), paymentIntentId: pi.id,
      lines: lines.map(([itemId, qty, unitCents]) => ({ itemId, name: items.find((i) => i.id === itemId)?.name ?? 'Item', qty, unitPrice: unitCents / 100 })),
      subtotal: Number(pi.metadata.subtotalCents) / 100, fee: Number(pi.metadata.feeCents) / 100, total: pi.amount / 100,
      slotId: slot?.id ?? null, slotStart: slot?.start ?? null,
      groupId: pi.metadata.groupId ?? null, reward: Number(pi.metadata.rewardCents ?? 0) / 100,
      createdAt: nowIso(), checkedInAt: null, refundedAt: null,
    });
    return { title: e.title as string, count: lines.reduce((a, l) => a + l[1], 0) };
  });
  const ledger = db.doc(`orders/${pi.id}`);
  if (outcome === 'oversold' || outcome === 'unavailable') {
    await stripe().refunds.create({ payment_intent: pi.id, reason: 'requested_by_customer' }, { idempotencyKey: `refund_${pi.id}` });
    await ledger.set({ status: 'refunded', note: outcome === 'oversold' ? 'Sold out before payment finished' : 'Event closed before payment finished', updatedAt: nowIso() }, { merge: true });
    await notify(uid, 'order', 'Order refunded', 'Those plates sold out before your payment finished, so we refunded you in full.', `/event/${eventId}`);
    return outcome;
  }
  if (outcome === 'duplicate') await ledger.set({ status: 'fulfilled', ticketId: `pi_${pi.id}`, updatedAt: nowIso() }, { merge: true });
  if (typeof outcome === 'object') {
    await ledger.set({ status: 'fulfilled', ticketId: `pi_${pi.id}`, updatedAt: nowIso() }, { merge: true });
    await notify(uid, 'order', 'You’re all set 🔥', `${outcome.count} for ${outcome.title}. Your QR code is in Tickets.`, `/ticket/pi_${pi.id}`);
    await notify(hostId, 'order', 'New order', `${outcome.count} sold for ${outcome.title}.`, `/hosting/manage/${eventId}?tab=orders`);
    await stampLoyalty(hostId, uid, outcome.count, Number(pi.metadata.rewardCents ?? 0) > 0);
    if (Number(pi.metadata.feeCreditCents ?? 0) > 0) await db.doc(`users/${uid}`).update({ feeCredits: FieldValue.increment(-1) });
    await rewardReferral(uid);
    if (pi.metadata.groupId) await groupPaid(pi.metadata.groupId, uid, outcome.count);
    return 'ok';
  }
  return outcome;
}


/** Add stamps for paid plates; spend a full card when the order used the reward. */
async function stampLoyalty(hostId: string, uid: string, plates: number, usedReward: boolean) {
  const every = (await db.doc(`users/${hostId}`).get()).get('loyalty.every') as number | undefined;
  if (!every) return;
  const ref = db.doc(`loyalty/${hostId}_${uid}`);
  const after = await db.runTransaction(async (tx) => {
    const now = ((await tx.get(ref)).get('stamps') as number | undefined) ?? 0;
    // The free plate doesn't earn a stamp.
    const next = Math.max(0, now - (usedReward ? every : 0)) + plates - (usedReward ? 1 : 0);
    tx.set(ref, { hostId, uid, stamps: next, every, updatedAt: nowIso() }, { merge: true });
    return next;
  });
  if (after >= every && !usedReward) await notify(uid, 'order', 'Free plate unlocked', 'Your loyalty card is full. Your next plate from this host is on the house.', `/hosts/${hostId}`);
}

async function groupPaid(groupId: string, uid: string, plates: number) {
  const ref = db.doc(`groups/${groupId}`);
  const g = (await ref.get()).data();
  if (!g) return;
  await ref.update({ [`paid.${uid}`]: FieldValue.increment(plates), updatedAt: nowIso() });
  if (g.ownerId !== uid) {
    const name = (await db.doc(`profiles/${uid}`).get()).get('name') ?? 'Someone';
    await notify(g.ownerId, 'order', `${name} paid`, `${plates} for your group “${g.name}”.`, `/group/${groupId}`);
  }
}
