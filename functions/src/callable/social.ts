import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { db, FieldValue, nowIso } from '../lib/core';
import { requireUser } from '../lib/guards';
import { notify, notifyAdmins } from '../lib/notify';
import { rateLimit } from '../lib/rateLimit';
import { id, parse, text } from '../lib/validate';

const opts = { cors: false } as const;
const threadId = (a: string, b: string) => [a, b].sort().join('__');

/** Open (or find) a 1:1 thread. Thread id is derived from both uids so duplicates can't exist. */
export const openThread = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`openThread:${c.uid}`, 60, 3600);
  const { otherId } = parse(z.object({ otherId: id }).strict(), req.data);
  if (otherId === c.uid) throw new HttpsError('invalid-argument', 'You can’t message yourself.');
  const other = (await db.doc(`users/${otherId}`).get()).data();
  if (!other || other.suspended) throw new HttpsError('not-found', 'User not found.');
  const tid = threadId(c.uid, otherId);
  const ref = db.doc(`threads/${tid}`);
  await ref.set({ members: [c.uid, otherId].sort(), createdAt: nowIso(), readBy: {} }, { merge: true });
  return { threadId: tid };
});

export const sendMessage = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`msg:${c.uid}`, 30, 60);
  await rateLimit(`msgDay:${c.uid}`, 1000, 86400);
  const { threadId: tid, text: body } = parse(z.object({ threadId: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/), text: text(1, 2000) }).strict(), req.data);
  const ref = db.doc(`threads/${tid}`);
  const th = (await ref.get()).data();
  if (!th || !th.members.includes(c.uid)) throw new HttpsError('permission-denied', 'Not your conversation.');
  const otherId = th.members.find((m: string) => m !== c.uid) as string;
  const [me, other] = await Promise.all([db.doc(`users/${c.uid}`).get(), db.doc(`users/${otherId}`).get()]);
  if (me.get('blocked')?.includes(otherId)) throw new HttpsError('failed-precondition', 'Unblock this person to message them.');
  const blockedByOther = other.get('blocked')?.includes(c.uid) === true;
  const at = nowIso();
  const batch = db.batch();
  batch.create(ref.collection('messages').doc(), { from: c.uid, text: body, at, hidden: blockedByOther });
  batch.update(ref, { lastAt: at, lastText: blockedByOther ? '' : body.slice(0, 120), lastFrom: c.uid, [`readBy.${c.uid}`]: at });
  await batch.commit();
  // A blocked sender sees their message as sent, but the recipient is never notified.
  if (!blockedByOther) await notify(otherId, 'message', me.get('name') ?? 'New message', body.slice(0, 90), `/chat/${tid}`, { fromUid: c.uid });
  return { ok: true };
});

/** Reviews: only for guests who held a ticket/RSVP and only after the event ended. Admin checks them first. */
export const addReview = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`review:${c.uid}`, 10, 86400);
  const { eventId, rating, text: body } = parse(z.object({ eventId: id, rating: z.number().int().min(1).max(5), text: text(10, 500) }).strict(), req.data);
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!e) throw new HttpsError('not-found', 'Event not found.');
  if (new Date(e.end).getTime() > Date.now()) throw new HttpsError('failed-precondition', 'You can review after the event.');
  const held = await db.collection('tickets').where('eventId', '==', eventId).where('userId', '==', c.uid).limit(1).get();
  if (held.empty) throw new HttpsError('permission-denied', 'Only guests who went can review.');
  try {
    await db.doc(`reviews/${eventId}_${c.uid}`).create({ eventId, hostId: e.hostId, userId: c.uid, rating, text: body, status: 'pending', createdAt: nowIso() });
  } catch {
    throw new HttpsError('already-exists', 'You already reviewed this event.');
  }
  await notifyAdmins('Review to check', `New ${rating}-star review for ${e.title}.`, '/admin/moderation');
  return { ok: true };
});

export const report = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`report:${c.uid}`, 10, 3600);
  const input = parse(z.object({ targetType: z.enum(['user', 'event', 'review', 'message']), targetId: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/), reason: text(3, 60), details: text(0, 600).optional(), block: z.boolean().default(false) }).strict(), req.data);
  await db.collection('reports').add({ ...input, reporterId: c.uid, status: 'open', createdAt: nowIso() });
  if (input.block && input.targetType === 'user' && input.targetId !== c.uid) await db.doc(`users/${c.uid}`).update({ blocked: FieldValue.arrayUnion(input.targetId) });
  await notifyAdmins('New report', `${input.reason} — ${input.targetType}`, '/admin/reports');
  return { ok: true };
});

export const submitSupport = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`support:${c.uid}`, 5, 3600);
  const { subject, body } = parse(z.object({ subject: text(3, 100), body: text(10, 3000) }).strict(), req.data);
  await db.collection('support').add({ userId: c.uid, subject, body, createdAt: nowIso(), status: 'open' });
  return { ok: true };
});

/** Save the device's Expo push token. Max 10 devices per account. */
export const registerPushToken = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`pushToken:${c.uid}`, 20, 3600);
  const { token, remove } = parse(z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$/), remove: z.boolean().default(false) }).strict(), req.data);
  const ref = db.doc(`users/${c.uid}/private/push`);
  await db.runTransaction(async (tx) => {
    const cur: string[] = (await tx.get(ref)).data()?.tokens ?? [];
    const next = remove ? cur.filter((t) => t !== token) : [token, ...cur.filter((t) => t !== token)].slice(0, 10);
    tx.set(ref, { tokens: next, updatedAt: nowIso() }, { merge: true });
  });
  // The same device must not keep delivering to the previous account after a switch.
  if (!remove) {
    const others = await db.collectionGroup('private').where('tokens', 'array-contains', token).limit(10).get();
    await Promise.all(others.docs.filter((d) => d.ref.path !== ref.path).map((d) => d.ref.update({ tokens: FieldValue.arrayRemove(token) })));
  }
  return { ok: true };
});

/** Follow or unfollow a host. Stored server-side so the follow list can't be stuffed and the host is told once. */
export const toggleFollow = onCall({ cors: false }, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`follow:${c.uid}`, 60, 3600);
  const { hostId } = parse(z.object({ hostId: id }).strict(), req.data);
  if (hostId === c.uid) throw new HttpsError('invalid-argument', 'You can’t follow yourself.');
  const host = (await db.doc(`users/${hostId}`).get()).data();
  if (!host || (host.role !== 'host' && host.role !== 'admin') || host.suspended) throw new HttpsError('not-found', 'Host not found.');
  const ref = db.doc(`users/${c.uid}`);
  const following = await db.runTransaction(async (tx) => {
    const list: string[] = (await tx.get(ref)).get('following') ?? [];
    if (list.includes(hostId)) { tx.update(ref, { following: FieldValue.arrayRemove(hostId) }); return false; }
    if (list.length >= 500) throw new HttpsError('resource-exhausted', 'You can follow up to 500 hosts.');
    tx.update(ref, { following: FieldValue.arrayUnion(hostId) });
    return true;
  });
  if (following) await notify(hostId, 'follow', 'New follower', 'Someone follows you now and will hear about your next cookout.', `/hosts/${hostId}`, { fromUid: c.uid });
  return { following };
});
