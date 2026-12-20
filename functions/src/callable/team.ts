/**
 * Co-hosts and the door.
 * - addCohost / removeCohost: the host adds people by the email they signed up with.
 * - doorList: everything the scanner needs to work with no signal (ticket codes, names, what they ordered).
 * - checkInBatch: scans made offline are sent when the phone is back online. First scan wins.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { auth, db, FieldValue, nowIso } from '../lib/core';
import { requireUser } from '../lib/guards';
import { notify } from '../lib/notify';
import { rateLimit } from '../lib/rateLimit';
import { canDoor, MAX_COHOSTS, type Cohost } from '../lib/team';
import { id, parse } from '../lib/validate';

const opts = { cors: false };
const code = z.string().trim().toUpperCase().regex(/^CK-[A-Z0-9-]{4,24}$/);

export const addCohost = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`cohost:${c.uid}`, 30, 3600);
  const { eventId, email, role } = parse(z.object({ eventId: id, email: z.string().trim().toLowerCase().email().max(200), role: z.enum(['manager', 'door']) }).strict(), req.data);
  const who = await auth.getUserByEmail(email).catch(() => null);
  if (!who) throw new HttpsError('not-found', 'No Cookout account uses that email. Ask them to sign up first.');
  if (who.uid === c.uid) throw new HttpsError('invalid-argument', 'You’re already the host.');
  const name = (await db.doc(`profiles/${who.uid}`).get()).get('name') ?? email.split('@')[0];
  const ref = db.doc(`events/${eventId}`);
  const title = await db.runTransaction(async (tx) => {
    const e = (await tx.get(ref)).data();
    if (!e || e.hostId !== c.uid) throw new HttpsError('permission-denied', 'Only the host can add co-hosts.');
    const list: Cohost[] = (e.cohosts ?? []).filter((x: Cohost) => x.uid !== who.uid);
    if (list.length >= MAX_COHOSTS) throw new HttpsError('resource-exhausted', `Up to ${MAX_COHOSTS} co-hosts per event.`);
    list.push({ uid: who.uid, role, name });
    tx.update(ref, { cohosts: list, cohostIds: list.map((x) => x.uid), updatedAt: nowIso() });
    return e.title as string;
  });
  await notify(who.uid, 'request', 'You’re on the team', `You were added to ${title} as ${role === 'manager' ? 'a co-host' : 'door help'}.`, `/hosting/scan/${eventId}`, { fromUid: c.uid });
  return { uid: who.uid, name, role };
});

export const removeCohost = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { eventId, uid } = parse(z.object({ eventId: id, uid: id }).strict(), req.data);
  const ref = db.doc(`events/${eventId}`);
  await db.runTransaction(async (tx) => {
    const e = (await tx.get(ref)).data();
    // A co-host may also take themselves off.
    if (!e || (e.hostId !== c.uid && uid !== c.uid)) throw new HttpsError('permission-denied', 'Only the host can change the team.');
    const list: Cohost[] = (e.cohosts ?? []).filter((x: Cohost) => x.uid !== uid);
    tx.update(ref, { cohosts: list, cohostIds: list.map((x) => x.uid), updatedAt: nowIso() });
  });
  return { ok: true };
});

export const doorList = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`doorList:${c.uid}`, 60, 3600);
  const { eventId } = parse(z.object({ eventId: id }).strict(), req.data);
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!canDoor(e as never, c.uid)) throw new HttpsError('permission-denied', 'You’re not on this event’s team.');
  const tickets = await db.collection('tickets').where('eventId', '==', eventId).limit(5000).get();
  const uids = [...new Set(tickets.docs.map((t) => t.get('userId') as string))];
  const names = new Map<string, string>();
  for (let i = 0; i < uids.length; i += 100) {
    const snaps = await db.getAll(...uids.slice(i, i + 100).map((u) => db.doc(`profiles/${u}`)));
    snaps.forEach((s) => names.set(s.id, (s.get('name') as string) ?? 'Guest'));
  }
  return {
    at: nowIso(),
    tickets: tickets.docs.filter((t) => !t.get('refundedAt')).map((t) => ({
      code: t.get('code') as string, name: names.get(t.get('userId')) ?? 'Guest', kind: t.get('kind') as string,
      lines: t.get('lines') ?? [], checkedInAt: (t.get('checkedInAt') as string) ?? null,
    })),
  };
});

export const checkInBatch = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`checkinBatch:${c.uid}`, 60, 3600);
  const { eventId, scans } = parse(z.object({ eventId: id, scans: z.array(z.object({ code, at: z.string().datetime() })).min(1).max(500) }).strict(), req.data);
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!canDoor(e as never, c.uid)) throw new HttpsError('permission-denied', 'You’re not on this event’s team.');
  const results: { code: string; status: string }[] = [];
  for (const s of scans) {
    const q = await db.collection('tickets').where('code', '==', s.code).limit(1).get();
    const t = q.docs[0];
    if (!t) { results.push({ code: s.code, status: 'not-found' }); continue; }
    if (t.get('eventId') !== eventId) { results.push({ code: s.code, status: 'wrong-event' }); continue; }
    if (t.get('refundedAt')) { results.push({ code: s.code, status: 'refunded' }); continue; }
    // A scan time can't be in the future; keep the earliest real scan.
    const at = new Date(Math.min(new Date(s.at).getTime(), Date.now())).toISOString();
    const status = await db.runTransaction(async (tx) => {
      const fresh = await tx.get(t.ref);
      if (fresh.get('checkedInAt')) return 'already';
      tx.update(t.ref, { checkedInAt: at, checkedInBy: c.uid, checkedInOffline: true });
      return 'ok';
    });
    results.push({ code: s.code, status });
  }
  await db.doc(`events/${eventId}`).update({ lastDoorSync: FieldValue.serverTimestamp() }).catch(() => undefined);
  return { results };
});
