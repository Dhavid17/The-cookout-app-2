/**
 * Volunteers. Guests apply for a shift with the Volunteers Form; the host accepts or declines. Only accepted
 * volunteers take a spot (`volunteerRoles[].takenBy`), so a host is never surprised by a stranger filling a shift.
 * Applications (id = `${eventId}_${uid}`) are readable only by the applicant, the host and admins.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { db, nowIso } from '../lib/core';
import { newId } from '../lib/codes';
import { requireUser } from '../lib/guards';
import { notify } from '../lib/notify';
import { planAllows, type Plan } from '../lib/plans';
import { rateLimit } from '../lib/rateLimit';
import { id, parse, text, volunteerForm } from '../lib/validate';

const opts = { cors: false } as const;
type Role = { id: string; title: string; shift: string; slots: number; takenBy: string[] };

export const addVolunteerRole = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { eventId, title, shift, slots } = parse(z.object({ eventId: id, title: text(2, 40), shift: text(2, 40), slots: z.number().int().min(1).max(100) }).strict(), req.data);
  if (!planAllows(c.plan as Plan, 'volunteers')) throw new HttpsError('permission-denied', 'Volunteer roles need the Platinum plan.');
  const ref = db.doc(`events/${eventId}`);
  await db.runTransaction(async (tx) => {
    const e = (await tx.get(ref)).data();
    if (!e || e.hostId !== c.uid) throw new HttpsError('permission-denied', 'Not your event.');
    if (new Date(e.end).getTime() < Date.now()) throw new HttpsError('failed-precondition', 'This event has ended.');
    if ((e.volunteerRoles ?? []).length >= 20) throw new HttpsError('resource-exhausted', 'Up to 20 roles per event.');
    tx.update(ref, { volunteerRoles: [...(e.volunteerRoles ?? []), { id: newId(), title, shift, slots, takenBy: [] }] });
  });
  return { ok: true };
});

/** Remove a role. Anyone who applied for it is told it was taken down. */
export const removeVolunteerRole = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { eventId, roleId } = parse(z.object({ eventId: id, roleId: id }).strict(), req.data);
  const ref = db.doc(`events/${eventId}`);
  const apps = await db.collection('volunteerApps').where('eventId', '==', eventId).where('roleId', '==', roleId).where('status', 'in', ['pending', 'approved']).get();
  const title = await db.runTransaction(async (tx) => {
    const e = (await tx.get(ref)).data();
    if (!e || e.hostId !== c.uid) throw new HttpsError('permission-denied', 'Not your event.');
    const roles = (e.volunteerRoles ?? []) as Role[];
    const r = roles.find((x) => x.id === roleId);
    if (!r) throw new HttpsError('not-found', 'Role not found.');
    tx.update(ref, { volunteerRoles: roles.filter((x) => x.id !== roleId) });
    apps.docs.forEach((d) => tx.update(d.ref, { status: 'declined', decidedAt: nowIso() }));
    return `${r.title} at ${e.title}`;
  });
  await Promise.all(apps.docs.map((d) => notify(d.get('userId'), 'volunteer', 'Volunteer shift removed', `The host took down ${title}. Thanks for offering to help.`, `/event/${eventId}`)));
  return { ok: true };
});

export const applyVolunteer = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`volunteer:${c.uid}`, 20, 3600);
  const { eventId, roleId, form } = parse(z.object({ eventId: id, roleId: id, form: volunteerForm }).strict(), req.data);
  const evRef = db.doc(`events/${eventId}`);
  const appRef = db.doc(`volunteerApps/${eventId}_${c.uid}`);
  const out = await db.runTransaction(async (tx) => {
    const [evSnap, appSnap] = await Promise.all([tx.get(evRef), tx.get(appRef)]);
    const e = evSnap.data();
    if (!e || e.status !== 'approved') throw new HttpsError('not-found', 'Event not found.');
    if (e.hostId === c.uid) throw new HttpsError('failed-precondition', 'Hosts manage roles from the dashboard.');
    if (new Date(e.end).getTime() < Date.now()) throw new HttpsError('failed-precondition', 'This event has ended.');
    const r = ((e.volunteerRoles ?? []) as Role[]).find((x) => x.id === roleId);
    if (!r) throw new HttpsError('not-found', 'That shift is no longer open.');
    if (r.takenBy.length >= r.slots) throw new HttpsError('resource-exhausted', 'That shift is full.');
    const prev = appSnap.data();
    if (prev?.status === 'approved') throw new HttpsError('already-exists', 'You’re already on the team for this event. Withdraw first to switch shifts.');
    if (prev?.status === 'declined' && prev.roleId === roleId) throw new HttpsError('failed-precondition', 'The host already answered your request for this shift.');
    tx.set(appRef, { eventId, hostId: e.hostId, roleId, userId: c.uid, status: 'pending', form, createdAt: prev?.createdAt ?? nowIso(), updatedAt: nowIso(), decidedAt: null });
    tx.update(db.doc(`users/${c.uid}`), { volunteerProfile: form });
    return { hostId: e.hostId as string, title: r.title, eventTitle: e.title as string };
  });
  await notify(out.hostId, 'volunteer', 'New volunteer request', `${form.name} wants to help with ${out.title} at ${out.eventTitle}.`, `/hosting/manage/${eventId}?tab=volunteers`, { fromUid: c.uid });
  return { ok: true };
});

/** Host accepts (takes a spot) or declines (frees a spot if they had one). */
export const respondVolunteer = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { appId, accept } = parse(z.object({ appId: z.string().regex(/^[A-Za-z0-9_-]{1,260}$/), accept: z.boolean() }).strict(), req.data);
  const appRef = db.doc(`volunteerApps/${appId}`);
  const out = await db.runTransaction(async (tx) => {
    const a = (await tx.get(appRef)).data();
    if (!a) throw new HttpsError('not-found', 'Request not found.');
    if (a.hostId !== c.uid) throw new HttpsError('permission-denied', 'Not your event.');
    if (a.status === 'withdrawn') throw new HttpsError('failed-precondition', 'They withdrew.');
    const evRef = db.doc(`events/${a.eventId}`);
    const e = (await tx.get(evRef)).data();
    if (!e) throw new HttpsError('not-found', 'Event not found.');
    const roles = (e.volunteerRoles ?? []) as Role[];
    const r = roles.find((x) => x.id === a.roleId);
    if (accept) {
      if (!r) throw new HttpsError('not-found', 'That shift was removed.');
      if (!r.takenBy.includes(a.userId)) {
        if (r.takenBy.length >= r.slots) throw new HttpsError('resource-exhausted', 'That shift is full. Add spots or decline.');
        r.takenBy = [...r.takenBy, a.userId];
      }
    } else if (r) {
      r.takenBy = r.takenBy.filter((u) => u !== a.userId);
    }
    tx.update(evRef, { volunteerRoles: roles });
    tx.update(appRef, { status: accept ? 'approved' : 'declined', decidedAt: nowIso() });
    return { userId: a.userId as string, title: r?.title ?? 'the shift', eventTitle: e.title as string, eventId: a.eventId as string, was: a.status as string };
  });
  if (accept) await notify(out.userId, 'volunteer', 'You’re on the team 🙌', `${out.eventTitle}: you’re confirmed for ${out.title}. The host may message you with details.`, `/event/${out.eventId}`);
  else await notify(out.userId, 'volunteer', out.was === 'approved' ? 'Volunteer shift changed' : 'Volunteer request', `${out.eventTitle}: the host ${out.was === 'approved' ? 'took you off' : 'couldn’t fit you on'} ${out.title}. Thanks for offering.`, `/event/${out.eventId}`);
  return { ok: true };
});

export const withdrawVolunteer = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { eventId } = parse(z.object({ eventId: id }).strict(), req.data);
  const appRef = db.doc(`volunteerApps/${eventId}_${c.uid}`);
  const evRef = db.doc(`events/${eventId}`);
  const out = await db.runTransaction(async (tx) => {
    const [a, e] = await Promise.all([tx.get(appRef).then((s) => s.data()), tx.get(evRef).then((s) => s.data())]);
    if (!a || a.userId !== c.uid) throw new HttpsError('not-found', 'Request not found.');
    if (a.status === 'withdrawn' || a.status === 'declined') return null;
    if (e) {
      const roles = ((e.volunteerRoles ?? []) as Role[]).map((r) => ({ ...r, takenBy: r.takenBy.filter((u) => u !== c.uid) }));
      tx.update(evRef, { volunteerRoles: roles });
    }
    tx.update(appRef, { status: 'withdrawn', decidedAt: nowIso() });
    return { hostId: a.hostId as string, name: a.form?.name as string, eventTitle: (e?.title as string) ?? 'your event', was: a.status as string };
  });
  if (out?.was === 'approved') await notify(out.hostId, 'volunteer', 'A volunteer dropped out', `${out.name} can no longer help at ${out.eventTitle}.`, `/hosting/manage/${eventId}?tab=volunteers`, { fromUid: c.uid });
  return { ok: true };
});
