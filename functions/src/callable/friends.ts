/**
 * Friends on Cookout. A friendship is one doc, id = the two uids sorted and joined with "__".
 * When a friend gets a plate or RSVPs (and hasn't turned off "Show friends where I'm going"),
 * a trigger adds them to users/{you}/friendsGoing/{eventId}, which the app shows as "2 friends going".
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { z } from 'zod';
import { auth, db, FieldValue, nowIso } from '../lib/core';
import { requireUser } from '../lib/guards';
import { notify } from '../lib/notify';
import { rateLimit } from '../lib/rateLimit';
import { id, parse } from '../lib/validate';

const opts = { cors: false };
export const pairId = (a: string, b: string) => [a, b].sort().join('__');

async function friendsOf(uid: string) {
  const q = await db.collection('friends').where('members', 'array-contains', uid).where('status', '==', 'accepted').limit(1000).get();
  return q.docs.map((d) => (d.get('members') as string[]).find((m) => m !== uid)!).filter(Boolean);
}

export const addFriend = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`friend:${c.uid}`, 60, 3600);
  const input = parse(z.object({ uid: id.optional(), email: z.string().trim().toLowerCase().email().max(200).optional() }).strict().refine((v) => v.uid || v.email, 'Pick someone'), req.data);
  const other = input.uid ?? (await auth.getUserByEmail(input.email!).catch(() => null))?.uid;
  if (!other) throw new HttpsError('not-found', 'No Cookout account uses that email.');
  if (other === c.uid) throw new HttpsError('invalid-argument', 'That’s you.');
  const blocked = ((await db.doc(`users/${other}`).get()).get('blocked') ?? []) as string[];
  if (blocked.includes(c.uid)) throw new HttpsError('not-found', 'No Cookout account uses that email.');
  const ref = db.doc(`friends/${pairId(c.uid, other)}`);
  const status = await db.runTransaction(async (tx) => {
    const f = (await tx.get(ref)).data();
    if (f?.status === 'accepted') return 'accepted';
    if (f?.status === 'pending' && f.from === other) { tx.update(ref, { status: 'accepted', acceptedAt: nowIso() }); return 'accepted'; }
    tx.set(ref, { members: [c.uid, other].sort(), from: c.uid, to: other, status: 'pending', createdAt: nowIso() });
    return 'pending';
  });
  const me = (await db.doc(`profiles/${c.uid}`).get()).get('name') ?? 'Someone';
  await notify(other, 'follow', status === 'accepted' ? 'You’re now friends' : 'Friend request', status === 'accepted' ? `You and ${me} are friends on Cookout.` : `${me} wants to be friends on Cookout.`, '/friends', { fromUid: c.uid });
  return { status, uid: other };
});

export const respondFriend = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { uid, accept } = parse(z.object({ uid: id, accept: z.boolean() }).strict(), req.data);
  const ref = db.doc(`friends/${pairId(c.uid, uid)}`);
  const f = (await ref.get()).data();
  if (!f || f.to !== c.uid || f.status !== 'pending') throw new HttpsError('not-found', 'Request not found.');
  if (accept) {
    await ref.update({ status: 'accepted', acceptedAt: nowIso() });
    const me = (await db.doc(`profiles/${c.uid}`).get()).get('name') ?? 'Someone';
    await notify(uid, 'follow', 'Friend request accepted', `You and ${me} are friends on Cookout.`, '/friends', { fromUid: c.uid });
  } else await ref.delete();
  return { ok: true };
});

export const removeFriend = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { uid } = parse(z.object({ uid: id }).strict(), req.data);
  const ref = db.doc(`friends/${pairId(c.uid, uid)}`);
  const f = (await ref.get()).data();
  if (f && (f.members as string[]).includes(c.uid)) await ref.delete();
  return { ok: true };
});

export const inviteFriend = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`invite:${c.uid}`, 100, 86400);
  const { eventId, uids } = parse(z.object({ eventId: id, uids: z.array(id).min(1).max(50) }).strict(), req.data);
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!e || e.status !== 'approved') throw new HttpsError('not-found', 'Event not found.');
  const mine = new Set(await friendsOf(c.uid));
  const me = (await db.doc(`profiles/${c.uid}`).get()).get('name') ?? 'A friend';
  let sent = 0;
  for (const u of uids) {
    if (!mine.has(u)) continue;
    await notify(u, 'request', `${me} invited you`, `Come to ${e.title}.`, `/event/${eventId}`, { fromUid: c.uid });
    sent++;
  }
  return { sent };
});

/** Fan a ticket out to the holder's friends as "friends going". Refunds take them off again. */
export const onTicketForFriends = onDocumentWritten('tickets/{id}', async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  const t = after ?? before;
  if (!t) return;
  const going = !!after && !after.refundedAt;
  const wasGoing = !!before && !before.refundedAt;
  if (going === wasGoing) return;
  const uid = t.userId as string;
  if (going && (await db.doc(`users/${uid}`).get()).get('showGoing') === false) return;
  const ev = (await db.doc(`events/${t.eventId}`).get()).data();
  if (!ev || ev.isPrivate) return;
  const friends = await friendsOf(uid);
  const batch = db.batch();
  for (const f of friends) {
    const ref = db.doc(`users/${f}/friendsGoing/${t.eventId}`);
    batch.set(ref, { eventId: t.eventId, start: ev.start, uids: going ? FieldValue.arrayUnion(uid) : FieldValue.arrayRemove(uid), updatedAt: nowIso() }, { merge: true });
  }
  await batch.commit();
});
