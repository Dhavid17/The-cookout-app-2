/**
 * Professionals: DJs, planners, caterers, photographers… list their business; hosts browse and book them for an
 * event. A booking (id = `${eventId}_${proId}`) is readable only by that host, that pro and admins. When the pro
 * accepts, they join the event's public `team` and a conversation opens between them.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { db, FieldValue, nowIso } from '../lib/core';
import { requireUser } from '../lib/guards';
import { notify } from '../lib/notify';
import { rateLimit } from '../lib/rateLimit';
import { id, parse, proInput, text } from '../lib/validate';

const opts = { cors: false } as const;
const threadId = (a: string, b: string) => [a, b].sort().join('__');
const bookingId = z.string().regex(/^[A-Za-z0-9_-]{1,260}$/);

/** Create or edit my business profile. Ratings and counts are never taken from the client. */
export const saveProProfile = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`pro:${c.uid}`, 30, 3600);
  const input = parse(proInput, req.data);
  const ref = db.doc(`pros/${c.uid}`);
  const prev = (await ref.get()).data();
  await ref.set({
    ...input,
    instagram: input.instagram ? input.instagram.replace(/^@/, '') : null,
    website: input.website ?? null,
    rating: prev?.rating ?? 0, reviewCount: prev?.reviewCount ?? 0, bookingsDone: prev?.bookingsDone ?? 0,
    createdAt: prev?.createdAt ?? nowIso(), updatedAt: nowIso(),
  });
  return { ok: true };
});

export const requestBooking = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`booking:${c.uid}`, 30, 86400);
  const { eventId, proId, note, budget } = parse(z.object({ eventId: id, proId: id, note: text(10, 600), budget: z.number().min(0).max(1000000).optional() }).strict(), req.data);
  if (proId === c.uid) throw new HttpsError('invalid-argument', 'You can’t book yourself.');
  const [ev, pro] = await Promise.all([db.doc(`events/${eventId}`).get(), db.doc(`pros/${proId}`).get()]);
  const e = ev.data();
  if (!e || e.hostId !== c.uid) throw new HttpsError('permission-denied', 'Pick one of your own events.');
  if (e.status === 'cancelled' || e.status === 'rejected') throw new HttpsError('failed-precondition', 'That event isn’t going ahead.');
  if (new Date(e.end).getTime() < Date.now()) throw new HttpsError('failed-precondition', 'That event has ended.');
  const p = pro.data();
  if (!p || !p.listed) throw new HttpsError('not-found', 'This professional isn’t taking bookings.');
  const blocked = (await db.doc(`users/${proId}`).get()).get('blocked') as string[] | undefined;
  if (blocked?.includes(c.uid)) throw new HttpsError('failed-precondition', 'This professional isn’t taking bookings.');
  const ref = db.doc(`bookings/${eventId}_${proId}`);
  await db.runTransaction(async (tx) => {
    const prev = (await tx.get(ref)).data();
    if (prev && (prev.status === 'pending' || prev.status === 'accepted')) throw new HttpsError('already-exists', prev.status === 'pending' ? 'You already asked them for this event.' : 'They’re already booked for this event.');
    tx.set(ref, { eventId, hostId: c.uid, proId, note, budget: budget ?? null, status: 'pending', eventTitle: e.title, eventStart: e.start, createdAt: nowIso(), decidedAt: null, review: null });
  });
  const hostName = (await db.doc(`users/${c.uid}`).get()).get('name') ?? 'A host';
  await notify(proId, 'booking', 'New booking request', `${hostName} wants to book you for ${e.title}.`, '/pros/bookings', { fromUid: c.uid });
  return { ok: true };
});

/** The pro answers. Accepting adds them to the event's team and opens a chat with the host. */
export const respondBooking = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { bookingId: bid, accept } = parse(z.object({ bookingId, accept: z.boolean() }).strict(), req.data);
  const ref = db.doc(`bookings/${bid}`);
  const out = await db.runTransaction(async (tx) => {
    const b = (await tx.get(ref)).data();
    if (!b || b.proId !== c.uid) throw new HttpsError('not-found', 'Booking not found.');
    if (b.status !== 'pending') throw new HttpsError('failed-precondition', 'You already answered this one.');
    const evRef = db.doc(`events/${b.eventId}`);
    const e = (await tx.get(evRef)).data();
    if (!e || e.status === 'cancelled') throw new HttpsError('failed-precondition', 'That event was cancelled.');
    const p = (await tx.get(db.doc(`pros/${c.uid}`))).data();
    if (accept) {
      const team = ((e.team ?? []) as { proId: string }[]).filter((m) => m.proId !== c.uid);
      tx.update(evRef, { team: [...team, { proId: c.uid, businessName: p?.businessName ?? 'Pro', category: p?.category ?? 'Event planner' }].slice(0, 20) });
    }
    tx.update(ref, { status: accept ? 'accepted' : 'declined', decidedAt: nowIso() });
    return { hostId: b.hostId as string, eventTitle: e.title as string, name: (p?.businessName as string) ?? 'The pro' };
  });
  if (accept) {
    const tid = threadId(c.uid, out.hostId);
    await db.doc(`threads/${tid}`).set({ members: [c.uid, out.hostId].sort(), createdAt: nowIso(), readBy: {} }, { merge: true });
    await notify(out.hostId, 'booking', `${out.name} said yes 🎉`, `They’re booked for ${out.eventTitle}. Message them to plan the details.`, `/chat/${tid}`, { fromUid: c.uid });
  } else {
    await notify(out.hostId, 'booking', 'Booking declined', `${out.name} can’t make ${out.eventTitle}. Try another pro.`, '/pros', { fromUid: c.uid });
  }
  return { ok: true };
});

/** Either side calls it off. A pro who was booked comes off the event's team. */
export const cancelBooking = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { bookingId: bid } = parse(z.object({ bookingId }).strict(), req.data);
  const ref = db.doc(`bookings/${bid}`);
  const out = await db.runTransaction(async (tx) => {
    const b = (await tx.get(ref)).data();
    if (!b || (b.hostId !== c.uid && b.proId !== c.uid)) throw new HttpsError('not-found', 'Booking not found.');
    if (b.status !== 'pending' && b.status !== 'accepted') return null;
    const evRef = db.doc(`events/${b.eventId}`);
    const e = (await tx.get(evRef)).data();
    if (b.status === 'accepted' && e) tx.update(evRef, { team: ((e.team ?? []) as { proId: string }[]).filter((m) => m.proId !== b.proId) });
    tx.update(ref, { status: 'cancelled', cancelledBy: c.uid, decidedAt: nowIso() });
    return { other: (b.hostId === c.uid ? b.proId : b.hostId) as string, eventTitle: (e?.title as string) ?? 'the event', byHost: b.hostId === c.uid };
  });
  if (out) await notify(out.other, 'booking', 'Booking cancelled', `${out.byHost ? 'The host' : 'The pro'} cancelled the booking for ${out.eventTitle}.`, out.byHost ? '/pros/bookings' : '/pros', { fromUid: c.uid });
  return { ok: true };
});

/** After the event, the host rates the pro. One review per booking; it updates the pro's public rating. */
export const reviewBooking = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`proReview:${c.uid}`, 20, 86400);
  const { bookingId: bid, rating, text: body } = parse(z.object({ bookingId, rating: z.number().int().min(1).max(5), text: text(5, 500) }).strict(), req.data);
  const ref = db.doc(`bookings/${bid}`);
  await db.runTransaction(async (tx) => {
    const b = (await tx.get(ref)).data();
    if (!b || b.hostId !== c.uid) throw new HttpsError('not-found', 'Booking not found.');
    if (b.status !== 'accepted') throw new HttpsError('failed-precondition', 'Only completed bookings can be reviewed.');
    if (b.review) throw new HttpsError('already-exists', 'You already reviewed this booking.');
    const e = (await tx.get(db.doc(`events/${b.eventId}`))).data();
    if (e && new Date(e.end).getTime() > Date.now()) throw new HttpsError('failed-precondition', 'You can review after the event.');
    const proRef = db.doc(`pros/${b.proId}`);
    const p = (await tx.get(proRef)).data() ?? {};
    const n = Number(p.reviewCount ?? 0);
    const avg = (Number(p.rating ?? 0) * n + rating) / (n + 1);
    tx.update(ref, { review: { rating, text: body, at: nowIso() } });
    // Public copy for the pro's profile page (no budget, no private notes).
    tx.set(db.doc(`proReviews/${bid}`), { proId: b.proId, hostId: c.uid, rating, text: body, eventTitle: b.eventTitle ?? '', createdAt: nowIso() });
    tx.set(proRef, { rating: Math.round(avg * 100) / 100, reviewCount: n + 1, bookingsDone: FieldValue.increment(1) }, { merge: true });
  });
  return { ok: true };
});
