import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { db, FieldValue, nowIso } from '../lib/core';
import { requireAdmin, requireUser } from '../lib/guards';
import { notify, notifyAdmins, notifyMany } from '../lib/notify';
import { FREE_EVENT_LIMIT, planAllows, type Plan } from '../lib/plans';
import { rateLimit } from '../lib/rateLimit';
import { eventInput, id, parse, text } from '../lib/validate';
import { newId } from '../lib/codes';
import { mergeSlots, type Slot } from '../lib/slots';
import { log } from '../lib/log';
import { refundEventTickets } from './orders';
import { STRIPE_SECRET_KEY } from '../lib/stripe';

const opts = { cors: false } as const;

async function ticketHolders(eventId: string) {
  const t = await db.collection('tickets').where('eventId', '==', eventId).select('userId').get();
  return t.docs.map((d) => d.get('userId') as string);
}

/** Create or edit an event (host only). Status, sales counts, boosts and truck location are never client-settable. */
export const saveEvent = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`saveEvent:${c.uid}`, 30, 3600);
  if (c.role !== 'host' && c.role !== 'admin') throw new HttpsError('permission-denied', 'Set up hosting first.');
  const input = parse(eventInput, req.data);
  const plan = c.plan as Plan;

  const start = new Date(input.start).getTime();
  const end = new Date(input.end).getTime();
  if (!(end > start)) throw new HttpsError('invalid-argument', 'The event must end after it starts.');
  if (end - start > 3 * 86400000) throw new HttpsError('invalid-argument', 'Events can last up to 3 days.');
  if (input.submit && start < Date.now()) throw new HttpsError('invalid-argument', 'Pick a time in the future.');
  if (new Set(input.items.map((i) => i.id)).size !== input.items.length) throw new HttpsError('invalid-argument', 'Duplicate item ids.');

  const selling = !input.isFree && input.items.length > 0;
  if (selling && !planAllows(plan, 'sales')) throw new HttpsError('permission-denied', 'Selling plates needs the Gold plan.');
  if (input.donations && !planAllows(plan, 'donations')) throw new HttpsError('permission-denied', 'Donations need the Gold plan.');

  const ref = input.id ? db.doc(`events/${input.id}`) : db.collection('events').doc(newId());
  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const prev = snap.data();
    if (prev) {
      if (prev.hostId !== c.uid) throw new HttpsError('permission-denied', 'You can only edit your own events.');
      if (prev.status === 'cancelled') throw new HttpsError('failed-precondition', 'Cancelled events can’t be edited.');
      if (new Date(prev.end).getTime() < Date.now()) throw new HttpsError('failed-precondition', 'This event has ended.');
    } else if (!planAllows(plan, 'unlimited')) {
      const active = await tx.get(db.collection('events').where('hostId', '==', c.uid).where('status', 'in', ['draft', 'pending', 'changes', 'approved']).count());
      if (active.data().count >= FREE_EVENT_LIMIT) throw new HttpsError('resource-exhausted', `Free plan allows ${FREE_EVENT_LIMIT} events. Upgrade for more.`);
    }
    // Preserve sold counts; never let quantity drop below what's already sold; never remove sold items.
    const prevItems: { id: string; sold: number }[] = prev?.items ?? [];
    for (const pi of prevItems) if (pi.sold > 0 && !input.items.some((i) => i.id === pi.id)) throw new HttpsError('failed-precondition', 'Items that already sold can’t be removed.');
    const items = selling ? input.items.map((i) => {
      const sold = prevItems.find((p) => p.id === i.id)?.sold ?? 0;
      if (i.qty < sold) throw new HttpsError('invalid-argument', `${i.name}: quantity can’t be below the ${sold} already sold.`);
      return { ...i, sold };
    }) : [];

    let pickupSlots: Slot[] = [];
    try {
      pickupSlots = selling ? mergeSlots(input.pickupSlots ?? [], (prev?.pickupSlots ?? []) as Slot[], start, end) : [];
    } catch (err) {
      const m = (err as Error).message;
      throw new HttpsError('invalid-argument', m === 'slot-outside-event' ? 'Pickup times must be during the event.' : m === 'slot-below-booked' ? 'A pickup window can’t hold fewer orders than are already booked.'
        : m === 'slot-booked-removed' ? 'Pickup windows with orders can’t be removed.' : 'Pickup times must be unique.');
    }
    if (!selling && (prev?.pickupSlots ?? []).some((p: Slot) => p.taken > 0)) throw new HttpsError('failed-precondition', 'Pickup windows with orders can’t be removed.');

    const status = input.submit ? 'pending' : prev?.status === 'approved' ? 'approved' : prev?.status ?? 'draft';
    const isPrivate = input.isPrivate;
    const doc = {
      hostId: c.uid, title: input.title, tagline: input.tagline ?? '', category: input.category, description: input.description,
      start: new Date(start).toISOString(), end: new Date(end).toISOString(),
      // Private events publish only an approximate area; the exact address lives in /secure/venue.
      venue: isPrivate ? { name: input.venue.name, address: 'Shared once the host accepts you', lat: Math.round(input.venue.lat * 100) / 100, lng: Math.round(input.venue.lng * 100) / 100 } : input.venue,
      capacity: input.capacity, items, isFree: !selling, isPrivate, donations: input.donations, flyer: input.flyer, coverUri: input.coverUri ?? null,
      videoUri: input.videoUri ?? null, pickupSlots,
      status, adminNote: input.submit ? null : prev?.adminNote ?? null, updatedAt: nowIso(),
      ...(prev ? {} : { createdAt: nowIso(), rsvps: [], volunteerRoles: [], featuredUntil: null, truck: null, paidOut: false, waitlistCount: 0, everApproved: false }),
    };
    tx.set(ref, doc, { merge: true });
    tx.set(ref.collection('secure').doc('venue'), input.venue);
    return { id: ref.id, wasApproved: prev?.status === 'approved' };
  });

  if (input.submit) {
    await notifyAdmins(result.wasApproved ? 'Event changed — review needed' : 'New event to review', input.title, `/admin/review/${result.id}`);
    if (result.wasApproved) await notifyMany(await ticketHolders(result.id), 'eventChange', 'Event updated', `${input.title} has new details. Check the time and place.`, `/event/${result.id}`);
  }
  return { id: result.id };
});

/** Admin decision on a submitted event. The host gets an in-app notification and a phone push. */
export const adminReviewEvent = onCall(opts, async (req) => {
  const admin = await requireAdmin(req);
  const { eventId, decision, note } = parse(z.object({ eventId: id, decision: z.enum(['approve', 'changes', 'reject']), note: text(0, 500).optional() }).strict(), req.data);
  if (decision !== 'approve' && (!note || note.length < 5)) throw new HttpsError('invalid-argument', 'Add a note for the host.');
  const ref = db.doc(`events/${eventId}`);
  const ev = await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const e = s.data();
    if (!e) throw new HttpsError('not-found', 'Event not found.');
    if (e.status !== 'pending') throw new HttpsError('failed-precondition', 'This event is not waiting for review.');
    tx.update(ref, {
      status: decision === 'approve' ? 'approved' : decision === 'changes' ? 'changes' : 'rejected', adminNote: note ?? null, reviewedBy: admin.uid, reviewedAt: nowIso(), updatedAt: nowIso(),
      ...(decision === 'approve' ? { everApproved: true } : {}),
    });
    tx.create(db.collection('auditLog').doc(), { at: nowIso(), by: admin.uid, action: `event.${decision}`, target: eventId, note: note ?? null });
    return e;
  });
  const title = decision === 'approve' ? 'Your event is live 🎉' : decision === 'changes' ? 'Changes requested' : 'Event not approved';
  const body = decision === 'approve' ? `${ev.title} is now on Discover.` : `${ev.title}: ${note}`;
  await notify(ev.hostId, 'system', title, body, decision === 'approve' ? `/event/${eventId}` : `/hosting/create?id=${eventId}`);
  // First approval of a public event: tell the host's followers (once per event, not on every edit).
  if (decision === 'approve' && !ev.everApproved && !ev.isPrivate) {
    const [host, fans] = await Promise.all([
      db.doc(`profiles/${ev.hostId}`).get(),
      db.collection('users').where('following', 'array-contains', ev.hostId).select().limit(5000).get(),
    ]);
    const name = (host.get('groupName') as string) || (host.get('name') as string) || 'A host you follow';
    await notifyMany(fans.docs.map((d) => d.id), 'follow', `New from ${name}`, `${ev.title} — tap to see the flyer.`, `/event/${eventId}`);
  }
  return { ok: true };
});

/** Host or admin cancels: everyone holding a ticket or RSVP is notified, paid orders are refunded. */
export const cancelEvent = onCall({ ...opts, secrets: [STRIPE_SECRET_KEY] }, async (req) => {
  const c = await requireUser(req);
  const { eventId } = parse(z.object({ eventId: id }).strict(), req.data);
  const ref = db.doc(`events/${eventId}`);
  const e = (await ref.get()).data();
  if (!e) throw new HttpsError('not-found', 'Event not found.');
  if (e.hostId !== c.uid) await requireAdmin(req).catch(() => { throw new HttpsError('permission-denied', 'Only the host can cancel this event.'); });
  const isAdmin = e.hostId !== c.uid;
  if (e.status === 'cancelled') return { ok: true };
  await ref.update({ status: 'cancelled', updatedAt: nowIso(), cancelledBy: c.uid });
  if (isAdmin && e.hostId !== c.uid) await db.collection('auditLog').add({ at: nowIso(), by: c.uid, action: 'event.cancel', target: eventId });
  const refunded = await refundEventTickets(eventId, 'Event cancelled');
  const holders = new Set([...(await ticketHolders(eventId)), ...(e.rsvps ?? [])]);
  await notifyMany(holders, 'eventChange', 'Event cancelled', `${e.title} was cancelled.${refunded ? ' Paid plates are refunded to your card.' : ''}`, `/event/${eventId}`);
  log.info('event cancelled', { eventId, refunded });
  return { ok: true, refunded };
});

/** Food-truck location. Only the host of a Food Truck event, only while it's on. */
export const setTruckLocation = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`truck:${c.uid}`, 240, 3600); // up to one update per 30 s plus check-ins
  const { eventId, live, mode, lat, lng, hold } = parse(z.object({ eventId: id, live: z.boolean(), mode: z.enum(['gps', 'pin']), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), hold: z.boolean().optional() }).strict(), req.data);
  const ref = db.doc(`events/${eventId}`);
  const e = (await ref.get()).data();
  if (!e || e.hostId !== c.uid) throw new HttpsError('permission-denied', 'Not your event.');
  if (e.category !== 'Food Truck' || e.status !== 'approved') throw new HttpsError('failed-precondition', 'Location sharing is for live food-truck events.');
  if (live && new Date(e.end).getTime() < Date.now()) throw new HttpsError('failed-precondition', 'This event has ended.');
  // hold: the host left the live screen; their last spot stays on the map for 20 minutes.
  const holdUntil = live && hold ? new Date(Date.now() + 20 * 60_000).toISOString() : null;
  await ref.update({ truck: { live, mode, lat, lng, updatedAt: nowIso(), holdUntil } });
  return { ok: true };
});

export const addVolunteerRole = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { eventId, title, shift, slots } = parse(z.object({ eventId: id, title: text(2, 40), shift: text(2, 40), slots: z.number().int().min(1).max(100) }).strict(), req.data);
  if (!planAllows(c.plan as Plan, 'volunteers')) throw new HttpsError('permission-denied', 'Volunteer roles need the Platinum plan.');
  const ref = db.doc(`events/${eventId}`);
  await db.runTransaction(async (tx) => {
    const e = (await tx.get(ref)).data();
    if (!e || e.hostId !== c.uid) throw new HttpsError('permission-denied', 'Not your event.');
    if ((e.volunteerRoles ?? []).length >= 20) throw new HttpsError('resource-exhausted', 'Up to 20 roles per event.');
    tx.update(ref, { volunteerRoles: [...(e.volunteerRoles ?? []), { id: newId(), title, shift, slots, takenBy: [] }] });
  });
  return { ok: true };
});

export const toggleVolunteer = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`volunteer:${c.uid}`, 30, 3600);
  const { eventId, roleId } = parse(z.object({ eventId: id, roleId: id }).strict(), req.data);
  const ref = db.doc(`events/${eventId}`);
  const out = await db.runTransaction(async (tx) => {
    const e = (await tx.get(ref)).data();
    if (!e || e.status !== 'approved') throw new HttpsError('not-found', 'Event not found.');
    if (e.hostId === c.uid) throw new HttpsError('failed-precondition', 'Hosts manage roles from the dashboard.');
    const roles = (e.volunteerRoles ?? []) as { id: string; title: string; slots: number; takenBy: string[] }[];
    const r = roles.find((x) => x.id === roleId);
    if (!r) throw new HttpsError('not-found', 'Role not found.');
    const has = r.takenBy.includes(c.uid);
    if (!has && r.takenBy.length >= r.slots) throw new HttpsError('resource-exhausted', 'That shift is full.');
    r.takenBy = has ? r.takenBy.filter((u) => u !== c.uid) : [...r.takenBy, c.uid];
    tx.update(ref, { volunteerRoles: roles });
    return { joined: !has, hostId: e.hostId as string, title: r.title, eventTitle: e.title as string };
  });
  if (out.joined) await notify(out.hostId, 'request', 'New volunteer', `Someone offered to help with ${out.title} at ${out.eventTitle}.`, `/hosting/manage/${eventId}?tab=volunteers`, { fromUid: c.uid });
  return { joined: out.joined };
});


/** Join or leave the "notify me" list of a sold-out event. Names on the list stay private (subcollection, server only). */
export const toggleWaitlist = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`waitlist:${c.uid}`, 30, 3600);
  const { eventId } = parse(z.object({ eventId: id }).strict(), req.data);
  const ref = db.doc(`events/${eventId}`);
  const wRef = ref.collection('waitlist').doc(c.uid);
  const joined = await db.runTransaction(async (tx) => {
    const [es, ws] = await Promise.all([tx.get(ref), tx.get(wRef)]);
    const e = es.data();
    if (!e || e.status !== 'approved' || new Date(e.end).getTime() < Date.now()) throw new HttpsError('failed-precondition', 'This event isn’t open.');
    if (e.hostId === c.uid) throw new HttpsError('failed-precondition', 'You’re the host.');
    if (ws.exists) { tx.delete(wRef); tx.update(ref, { waitlistCount: FieldValue.increment(-1) }); return false; }
    if ((e.waitlistCount ?? 0) >= 5000) throw new HttpsError('resource-exhausted', 'The waitlist is full.');
    tx.create(wRef, { uid: c.uid, eventId, at: nowIso() });
    tx.update(ref, { waitlistCount: FieldValue.increment(1) });
    return true;
  });
  return { joined };
});

/** Host adds more plates or tickets to a live event. Everyone on the waitlist is told straight away. */
export const restockItem = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`restock:${c.uid}`, 60, 3600);
  const { eventId, itemId, add } = parse(z.object({ eventId: id, itemId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), add: z.number().int().min(1).max(5000) }).strict(), req.data);
  const ref = db.doc(`events/${eventId}`);
  const out = await db.runTransaction(async (tx) => {
    const e = (await tx.get(ref)).data();
    if (!e || e.hostId !== c.uid) throw new HttpsError('permission-denied', 'Not your event.');
    if (e.status === 'cancelled' || new Date(e.end).getTime() < Date.now()) throw new HttpsError('failed-precondition', 'This event is closed.');
    const items = [...(e.items ?? [])] as { id: string; name: string; qty: number }[];
    const it = items.find((i) => i.id === itemId);
    if (!it) throw new HttpsError('not-found', 'Item not found.');
    if (it.qty + add > 10000) throw new HttpsError('invalid-argument', 'That’s more than one item can hold.');
    it.qty += add;
    tx.update(ref, { items, updatedAt: nowIso() });
    return { title: e.title as string, name: it.name, live: e.status === 'approved' };
  });
  if (out.live) {
    const waiting = await ref.collection('waitlist').limit(5000).get();
    await notifyMany(waiting.docs.map((d) => d.id), 'waitlist', 'Back in stock', `${out.title}: ${out.name} is available again. Grab yours before it goes.`, `/event/${eventId}`);
    const batch = db.batch();
    waiting.docs.slice(0, 499).forEach((d) => batch.delete(d.ref));
    batch.update(ref, { waitlistCount: Math.max(0, waiting.size - 499) });
    await batch.commit();
  }
  return { ok: true };
});
