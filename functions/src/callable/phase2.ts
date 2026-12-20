/**
 * Ticket swap, last call, loyalty cards, weekly repeats, group orders, text reminders and host insights.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineSecret, defineString } from 'firebase-functions/params';
import { z } from 'zod';
import { db, FieldValue, nowIso } from '../lib/core';
import { requireUser } from '../lib/guards';
import { notify, notifyMany } from '../lib/notify';
import { rateLimit } from '../lib/rateLimit';
import { STRIPE_SECRET_KEY, stripe } from '../lib/stripe';
import { FREE_EVENT_LIMIT, LIMIT_STATUSES, planAllows, weeklyCopies, type Plan } from '../lib/plans';
import { canManage } from '../lib/team';
import { newId, ticketCode } from '../lib/codes';
import { log } from '../lib/log';
import { id, parse, text } from '../lib/validate';

const opts = { cors: false };
const withStripe = { secrets: [STRIPE_SECRET_KEY], cors: false };
const HOLD_MS = 15 * 60 * 1000;

// ---------------------------------------------------------------- ticket swap (face value only)

/** "Can't make it": put a paid ticket up for someone else to buy at exactly what you paid. You're refunded when it sells. */
export const offerSwap = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`swap:${c.uid}`, 20, 3600);
  const { ticketId } = parse(z.object({ ticketId: id }).strict(), req.data);
  const ref = db.doc(`tickets/${ticketId}`);
  const ev = await db.runTransaction(async (tx) => {
    const t = (await tx.get(ref)).data();
    if (!t || t.userId !== c.uid) throw new HttpsError('not-found', 'Ticket not found.');
    if (t.kind !== 'paid' || t.refundedAt || t.checkedInAt) throw new HttpsError('failed-precondition', 'Only unused paid tickets can be swapped.');
    if (t.groupId) throw new HttpsError('failed-precondition', 'Leave the group order first.');
    const eRef = db.doc(`events/${t.eventId}`);
    const e = (await tx.get(eRef)).data();
    if (!e || e.status !== 'approved' || new Date(e.start).getTime() - Date.now() < 60 * 60 * 1000) throw new HttpsError('failed-precondition', 'Swaps close an hour before the start.');
    if (t.swap?.status === 'open') return null;
    tx.update(ref, { swap: { status: 'open', at: nowIso(), heldBy: null, heldUntil: null } });
    tx.update(eRef, { swapsOpen: FieldValue.increment(1) });
    return { id: t.eventId as string, title: e.title as string };
  });
  if (ev) {
    // People on the waitlist hear first.
    const waiting = await db.collection(`events/${ev.id}/waitlist`).limit(2000).get();
    await notifyMany(waiting.docs.map((d) => d.id), 'waitlist', 'A plate just opened up', `Someone can’t make ${ev.title}. Get it at face value before it goes.`, `/event/${ev.id}`);
  }
  return { ok: true };
});

export const cancelSwap = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { ticketId } = parse(z.object({ ticketId: id }).strict(), req.data);
  const ref = db.doc(`tickets/${ticketId}`);
  await db.runTransaction(async (tx) => {
    const t = (await tx.get(ref)).data();
    if (!t || t.userId !== c.uid || t.swap?.status !== 'open') throw new HttpsError('failed-precondition', 'Nothing to cancel.');
    if (t.swap.heldUntil && new Date(t.swap.heldUntil).getTime() > Date.now()) throw new HttpsError('failed-precondition', 'Someone is paying for it right now. Try again in a few minutes.');
    tx.update(ref, { swap: FieldValue.delete() });
    tx.update(db.doc(`events/${t.eventId}`), { swapsOpen: FieldValue.increment(-1) });
  });
  return { ok: true };
});

/** Buy a swapped ticket. It's held for you for 15 minutes while you pay. */
export const createSwapCheckout = onCall(withStripe, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`swapbuy:${c.uid}`, 10, 600);
  const { eventId, checkoutId } = parse(z.object({ eventId: id, checkoutId: z.string().uuid() }).strict(), req.data);
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!e || e.status !== 'approved' || e.isPrivate) throw new HttpsError('failed-precondition', 'This event isn’t open.');
  if (e.hostId === c.uid) throw new HttpsError('failed-precondition', 'You’re the host of this event.');
  const open = await db.collection('tickets').where('eventId', '==', eventId).where('swap.status', '==', 'open').limit(20).get();
  const now = Date.now();
  let picked: FirebaseFirestore.QueryDocumentSnapshot | null = null;
  for (const d of open.docs) {
    if (d.get('userId') === c.uid) continue;
    const ok = await db.runTransaction(async (tx) => {
      const t = (await tx.get(d.ref)).data();
      if (!t || t.swap?.status !== 'open' || t.refundedAt) return false;
      if (t.swap.heldUntil && new Date(t.swap.heldUntil).getTime() > now && t.swap.heldBy !== c.uid) return false;
      tx.update(d.ref, { 'swap.heldBy': c.uid, 'swap.heldUntil': new Date(now + HOLD_MS).toISOString() });
      return true;
    });
    if (ok) { picked = d; break; }
  }
  if (!picked) throw new HttpsError('resource-exhausted', 'All swaps were just taken. Join the waitlist and we’ll tell you about the next one.');
  const amount = Math.round(Number(picked.get('total')) * 100);
  const pi = await stripe().paymentIntents.create({
    amount, currency: 'usd', automatic_payment_methods: { enabled: true }, transfer_group: eventId,
    metadata: { kind: 'swap', uid: c.uid, eventId, ticketId: picked.id, hostId: e.hostId },
  }, { idempotencyKey: `swap_${c.uid}_${checkoutId}` });
  await db.doc(`orders/${pi.id}`).set({ kind: 'swap', uid: c.uid, eventId, hostId: e.hostId, eventTitle: e.title ?? '', amountCents: amount, count: 1, status: 'pending', createdAt: nowIso(), updatedAt: nowIso() }, { merge: true });
  return { paymentIntent: pi.client_secret, totalCents: amount, lines: picked.get('lines') };
});

/** From the verified Stripe webhook: hand the ticket to the buyer, then refund the seller in full. */
export async function fulfilSwap(pi: { id: string; metadata: Record<string, string> }) {
  const { uid, ticketId, eventId } = pi.metadata;
  const ref = db.doc(`tickets/${ticketId}`);
  const seller = await db.runTransaction(async (tx) => {
    const t = (await tx.get(ref)).data();
    if (!t || t.swap?.status !== 'open' || t.refundedAt || t.checkedInAt) return null;
    tx.update(ref, {
      userId: uid, code: ticketCode(), paymentIntentId: pi.id, swap: FieldValue.delete(),
      swappedFrom: FieldValue.arrayUnion({ uid: t.userId, paymentIntentId: t.paymentIntentId, at: nowIso() }),
    });
    tx.update(db.doc(`events/${eventId}`), { swapsOpen: FieldValue.increment(-1) });
    return { uid: t.userId as string, pi: t.paymentIntentId as string, total: Number(t.total) };
  });
  if (!seller) {
    await stripe().refunds.create({ payment_intent: pi.id, reason: 'requested_by_customer' }, { idempotencyKey: `refund_${pi.id}` });
    await db.doc(`orders/${pi.id}`).set({ status: 'refunded', note: 'Swap no longer available', updatedAt: nowIso() }, { merge: true });
    await notify(uid, 'order', 'Order refunded', 'That plate was no longer available, so we refunded you in full.', `/event/${eventId}`);
    return 'unavailable';
  }
  await db.doc(`orders/${pi.id}`).set({ status: 'fulfilled', ticketId, updatedAt: nowIso() }, { merge: true });
  try {
    await stripe().refunds.create({ payment_intent: seller.pi, reason: 'requested_by_customer', metadata: { swap: ticketId } }, { idempotencyKey: `swaprefund_${ticketId}_${pi.id}` });
    await db.doc(`orders/${seller.pi}`).set({ status: 'refunded', note: 'Swapped to another guest', updatedAt: nowIso() }, { merge: true });
  } catch (err) {
    log.error('swap seller refund failed', { ticketId, err: String(err) });
  }
  await notify(seller.uid, 'order', 'Your plate found a new home', `We refunded you $${seller.total.toFixed(2)}. It can take 5 to 10 days to show.`, `/tickets`);
  await notify(uid, 'order', 'You got it', 'The swapped plate is yours. Your QR code is in Tickets.', `/ticket/${ticketId}`);
  return 'ok';
}

// ---------------------------------------------------------------- last call

export const setLastCall = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { eventId, pct } = parse(z.object({ eventId: id, pct: z.number().int().min(0).max(50) }).strict(), req.data);
  const ref = db.doc(`events/${eventId}`);
  const e = (await ref.get()).data();
  if (!e || !canManage(e as never, c.uid)) throw new HttpsError('permission-denied', 'Only the host can do that.');
  if (pct === 0) { await ref.update({ lastCall: null }); return { ok: true }; }
  if (e.status !== 'approved' || new Date(e.end).getTime() < Date.now()) throw new HttpsError('failed-precondition', 'Last call works while the event is on.');
  const left = (e.items ?? []).reduce((a: number, i: { qty: number; sold: number }) => a + Math.max(0, i.qty - i.sold), 0);
  if (!left) throw new HttpsError('failed-precondition', 'Everything is sold out already.');
  const first = !e.lastCall;
  await ref.update({ lastCall: { pct, from: nowIso() } });
  if (first) {
    // Followers of the host and people on the waitlist.
    const followers = await db.collection('users').where('following', 'array-contains', e.hostId).select().limit(5000).get();
    const waiting = await ref.collection('waitlist').select().limit(2000).get();
    await notifyMany([...followers.docs, ...waiting.docs].map((d) => d.id), 'nearby', `Last call: ${pct}% off`, `${left} left at ${e.title}. Grab one before they’re gone.`, `/event/${eventId}`);
  }
  return { ok: true };
});

// ---------------------------------------------------------------- loyalty card

export const setLoyalty = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { every } = parse(z.object({ every: z.number().int().min(0).max(20) }).strict(), req.data);
  if (c.role !== 'host' && c.role !== 'admin') throw new HttpsError('permission-denied', 'Hosts only.');
  if (every !== 0 && every < 3) throw new HttpsError('invalid-argument', 'Pick 3 or more plates.');
  await db.doc(`users/${c.uid}`).update({ loyalty: every ? { every } : null, updatedAt: nowIso() });
  return { ok: true };
});

// ---------------------------------------------------------------- weekly repeats

export const repeatEvent = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`repeat:${c.uid}`, 10, 3600);
  const { eventId, weeks } = parse(z.object({ eventId: id, weeks: z.number().int().min(1).max(12) }).strict(), req.data);
  const ref = db.doc(`events/${eventId}`);
  const e = (await ref.get()).data();
  if (!e || e.hostId !== c.uid) throw new HttpsError('permission-denied', 'Only the host can repeat this event.');
  if (!['approved', 'pending', 'draft'].includes(e.status)) throw new HttpsError('failed-precondition', 'This event can’t be repeated.');
  const plan = (c.plan ?? 'free') as Plan;
  if (!planAllows(plan, 'unlimited')) {
    const made = await db.collection('events').where('hostId', '==', c.uid).where('status', 'in', [...LIMIT_STATUSES]).count().get();
    if (made.data().count + weeks > FREE_EVENT_LIMIT) throw new HttpsError('failed-precondition', `Free hosts can make ${FREE_EVENT_LIMIT} events. Upgrade to repeat this one.`);
  }
  const seriesId = e.seriesId ?? eventId;
  const venue = (await ref.collection('secure').doc('venue').get()).data() ?? e.venue;
  const batch = db.batch();
  const ids: string[] = [];
  for (const when of weeklyCopies(e.start, e.end, weeks)) {
    const nid = newId();
    ids.push(nid);
    const copy = {
      ...e, ...when, seriesId,
      items: (e.items ?? []).map((i: Record<string, unknown>) => ({ ...i, sold: 0, soldOutAt: null })),
      pickupSlots: (e.pickupSlots ?? []).map((sl: { start: string }) => ({ ...sl, taken: 0,
        start: new Date(new Date(sl.start).getTime() + (new Date(when.start).getTime() - new Date(e.start).getTime())).toISOString() })),
      // Same content as an event the team already approved; anything else goes through review.
      status: e.status === 'approved' ? 'approved' : e.status,
      rsvps: [], waitlistCount: 0, featuredUntil: null, featuredFrom: null, paidOut: false, lastCall: null, swapsOpen: 0,
      truck: null, createdAt: nowIso(), updatedAt: nowIso(),
    };
    batch.set(db.doc(`events/${nid}`), copy);
    batch.set(db.doc(`events/${nid}/secure/venue`), venue);
  }
  batch.update(ref, { seriesId });
  await batch.commit();
  return { ids };
});

// ---------------------------------------------------------------- group orders

export const createGroup = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`group:${c.uid}`, 20, 3600);
  const { eventId, name } = parse(z.object({ eventId: id, name: text(1, 40) }).strict(), req.data);
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!e || e.status !== 'approved' || e.isFree) throw new HttpsError('failed-precondition', 'Group orders work for events selling plates.');
  const gid = newId().slice(0, 10);
  await db.doc(`groups/${gid}`).set({ eventId, name, ownerId: c.uid, members: [c.uid], paid: {}, createdAt: nowIso(), updatedAt: nowIso() });
  return { id: gid };
});

export const joinGroup = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`groupjoin:${c.uid}`, 30, 3600);
  const { groupId } = parse(z.object({ groupId: z.string().regex(/^[A-Za-z0-9]{6,20}$/) }).strict(), req.data);
  const ref = db.doc(`groups/${groupId}`);
  const g = await db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data();
    if (!d) throw new HttpsError('not-found', 'That group link doesn’t work any more.');
    if ((d.members ?? []).length >= 30 && !d.members.includes(c.uid)) throw new HttpsError('resource-exhausted', 'This group is full.');
    tx.update(ref, { members: FieldValue.arrayUnion(c.uid), updatedAt: nowIso() });
    return d;
  });
  if (g.ownerId !== c.uid && !(g.members ?? []).includes(c.uid)) {
    const name = (await db.doc(`profiles/${c.uid}`).get()).get('name') ?? 'Someone';
    await notify(g.ownerId, 'request', `${name} joined your group`, g.name, `/group/${groupId}`, { fromUid: c.uid });
  }
  return { eventId: g.eventId };
});

export const leaveGroup = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { groupId } = parse(z.object({ groupId: z.string().regex(/^[A-Za-z0-9]{6,20}$/) }).strict(), req.data);
  await db.doc(`groups/${groupId}`).update({ members: FieldValue.arrayRemove(c.uid), updatedAt: nowIso() }).catch(() => undefined);
  return { ok: true };
});

// ---------------------------------------------------------------- insights

/** Count a view of an event page and where it came from (?ref=share, host, discover, search, map...). */
export const logView = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { eventId, ref } = parse(z.object({ eventId: id, ref: z.string().regex(/^[a-z0-9_-]{1,20}$/).default('app') }).strict(), req.data);
  // One count per person per event per hour.
  try { await db.doc(`rate/view_${eventId}_${c.uid}_${new Date().toISOString().slice(0, 13)}`).create({ at: nowIso() }); } catch { return { ok: true }; }
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!e || e.hostId === c.uid) return { ok: true };
  await db.doc(`insights/${eventId}`).set({ hostId: e.hostId, views: FieldValue.increment(1), [`sources.${ref}`]: FieldValue.increment(1), updatedAt: nowIso() }, { merge: true });
  return { ok: true };
});

export const hostInsights = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`insights:${c.uid}`, 60, 3600);
  const { eventId } = parse(z.object({ eventId: id }).strict(), req.data);
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!e || !canManage(e as never, c.uid)) throw new HttpsError('permission-denied', 'Only the host can see this.');
  const ins = (await db.doc(`insights/${eventId}`).get()).data() ?? {};
  const tickets = (await db.collection('tickets').where('eventId', '==', eventId).get()).docs.filter((t) => !t.get('refundedAt'));
  const buyers = [...new Set(tickets.map((t) => t.get('userId') as string))];
  // Repeat guests: bought from this host before this event.
  let repeat = 0;
  for (const u of buyers.slice(0, 300)) {
    const prior = await db.collection('tickets').where('hostId', '==', e.hostId).where('userId', '==', u).where('createdAt', '<', e.createdAt ?? e.start).limit(1).get();
    if (!prior.empty) repeat++;
  }
  return {
    views: ins.views ?? 0, sources: ins.sources ?? {}, buyers: buyers.length, repeat,
    plates: tickets.reduce((a, t) => a + ((t.get('lines') ?? []) as { qty: number }[]).reduce((b, l) => b + l.qty, 0), 0),
    revenue: tickets.reduce((a, t) => a + Number(t.get('subtotal') ?? 0), 0),
    checkedIn: tickets.filter((t) => t.get('checkedInAt')).length,
  };
});

// ---------------------------------------------------------------- text reminders (Twilio)

export const TWILIO_SID = defineString('TWILIO_ACCOUNT_SID', { default: '' });
export const TWILIO_VERIFY_SID = defineString('TWILIO_VERIFY_SID', { default: '' });
export const TWILIO_FROM = defineString('TWILIO_FROM', { default: '' });
/** WhatsApp sender, e.g. +14155238886 (a Twilio WhatsApp-enabled number). Optional. */
export const TWILIO_WHATSAPP_FROM = defineString('TWILIO_WHATSAPP_FROM', { default: '' });
const channelIn = z.enum(['sms', 'whatsapp']).default('sms');
export const TWILIO_TOKEN = defineSecret('TWILIO_AUTH_TOKEN');
const phoneE164 = z.string().trim().regex(/^\+[1-9]\d{7,14}$/, 'Use the full number with country code, like +15551234567');
const twilioReady = () => { let t = ''; try { t = TWILIO_TOKEN.value(); } catch { /* not set */ } return !!(TWILIO_SID.value() && TWILIO_VERIFY_SID.value() && t && t !== 'unset'); };

async function twilio(path: string, form: Record<string, string>, base = 'https://verify.twilio.com/v2') {
  const r = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${TWILIO_SID.value()}:${TWILIO_TOKEN.value()}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString(),
  });
  const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error(`twilio ${r.status} ${String(body.message ?? '')}`);
  return body;
}

export const startPhoneVerify = onCall({ ...opts, secrets: [TWILIO_TOKEN] }, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`phone:${c.uid}`, 5, 3600);
  const { phone, channel } = parse(z.object({ phone: phoneE164, channel: channelIn }).strict(), req.data);
  if (!twilioReady()) throw new HttpsError('unavailable', 'Text reminders aren’t switched on yet.');
  if (channel === 'whatsapp' && !TWILIO_WHATSAPP_FROM.value()) throw new HttpsError('unavailable', 'WhatsApp reminders aren’t switched on yet. Use text messages.');
  await twilio(`/Services/${TWILIO_VERIFY_SID.value()}/Verifications`, { To: phone, Channel: channel });
  return { ok: true };
});

export const confirmPhone = onCall({ ...opts, secrets: [TWILIO_TOKEN] }, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`phonecode:${c.uid}`, 10, 3600);
  const { phone, code, channel } = parse(z.object({ phone: phoneE164, code: z.string().regex(/^\d{4,10}$/), channel: channelIn }).strict(), req.data);
  if (!twilioReady()) throw new HttpsError('unavailable', 'Text reminders aren’t switched on yet.');
  const r = await twilio(`/Services/${TWILIO_VERIFY_SID.value()}/VerificationCheck`, { To: phone, Code: code });
  if (r.status !== 'approved') throw new HttpsError('invalid-argument', 'That code didn’t match.');
  await db.doc(`users/${c.uid}/private/contact`).set({ phone, verifiedAt: nowIso() }, { merge: true });
  await db.doc(`users/${c.uid}`).update({ smsReminders: true, smsChannel: channel, phoneLast4: phone.slice(-4), updatedAt: nowIso() });
  return { ok: true };
});

export const setSmsReminders = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { on, channel } = parse(z.object({ on: z.boolean(), channel: z.enum(['sms', 'whatsapp']).optional() }).strict(), req.data);
  if (channel === 'whatsapp' && !TWILIO_WHATSAPP_FROM.value()) throw new HttpsError('unavailable', 'WhatsApp reminders aren’t switched on yet.');
  const has = (await db.doc(`users/${c.uid}/private/contact`).get()).get('phone');
  if (on && !has) throw new HttpsError('failed-precondition', 'Add and confirm your number first.');
  await db.doc(`users/${c.uid}`).update({ smsReminders: on, ...(channel ? { smsChannel: channel } : {}), updatedAt: nowIso() });
  return { ok: true };
});

/** Used by the reminder job. Only people who confirmed a number and kept texts on. Fails quietly. */
export async function textReminder(uid: string, body: string) {
  if (!TWILIO_SID.value()) return;
  const u = (await db.doc(`users/${uid}`).get()).data();
  if (!u?.smsReminders || u.suspended) return;
  const phone = (await db.doc(`users/${uid}/private/contact`).get()).get('phone') as string | undefined;
  if (!phone) return;
  const wa = u.smsChannel === 'whatsapp' && !!TWILIO_WHATSAPP_FROM.value();
  const from = wa ? `whatsapp:${TWILIO_WHATSAPP_FROM.value()}` : TWILIO_FROM.value();
  if (!from) return;
  try {
    await twilio(`/Accounts/${TWILIO_SID.value()}/Messages.json`, { To: wa ? `whatsapp:${phone}` : phone, From: from, Body: `${body.slice(0, 300)}${wa ? '' : ' Reply STOP to opt out.'}` }, 'https://api.twilio.com/2010-04-01');
  } catch (err) { log.warn('sms failed', { uid, err: String(err) }); }
}
