import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { addDays } from '../lib/time';
import { auth, db, FieldValue, nowIso, storage } from '../lib/core';
import { requireRecentLogin, requireUser } from '../lib/guards';
import { notify } from '../lib/notify';
import { rateLimit } from '../lib/rateLimit';
import { STRIPE_SECRET_KEY, stripe } from '../lib/stripe';
import { parse, text } from '../lib/validate';
import { refundEventTickets } from './orders';
import { log } from '../lib/log';

const opts = { cors: false } as const;

/** First-time hosting. Becomes a host; the free Platinum month is a separate, one-time action. */
export const becomeHost = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { hostType, groupName } = parse(z.object({ hostType: z.enum(['individual', 'group', 'commercial']), groupName: text(0, 60).optional() }).strict(), req.data);
  if (c.role === 'admin') return { ok: true };
  const user = await auth.getUser(c.uid);
  await auth.setCustomUserClaims(c.uid, { ...(user.customClaims ?? {}), role: 'host' });
  await db.doc(`users/${c.uid}`).update({ role: 'host', hostType, groupName: groupName || null, hostOnboarded: true, updatedAt: nowIso() });
  return { ok: true };
});

/** One free month of Platinum per account, no card. Reverts automatically (see scheduled/trials.ts). */
export const startTrial = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const ref = db.doc(`users/${c.uid}`);
  const ends = await db.runTransaction(async (tx) => {
    const u = (await tx.get(ref)).data()!;
    if (u.usedTrial) throw new HttpsError('failed-precondition', 'You’ve already used your free month.');
    if (u.role !== 'host') throw new HttpsError('failed-precondition', 'Set up hosting first.');
    const end = addDays(new Date(), 30).toISOString();
    tx.update(ref, { plan: 'platinum', trialEndsAt: end, usedTrial: true, planBeforeTrial: u.plan ?? 'free', updatedAt: nowIso() });
    return end;
  });
  await notify(c.uid, 'system', 'Platinum is on — free for 30 days', 'No card needed. We’ll remind you 3 days before it goes back to Free.', '/hosting/plans');
  return { trialEndsAt: ends };
});

/** Stripe Connect onboarding link so hosts can receive payouts. Bank details never touch our servers. */
export const connectStripe = onCall({ ...opts, secrets: [STRIPE_SECRET_KEY] }, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`connect:${c.uid}`, 10, 3600);
  if (c.role !== 'host') throw new HttpsError('failed-precondition', 'Set up hosting first.');
  const ref = db.doc(`users/${c.uid}/private/stripe`);
  let accountId = (await ref.get()).get('accountId') as string | undefined;
  if (!accountId) {
    const acct = await stripe().accounts.create({ type: 'express', country: 'US', capabilities: { transfers: { requested: true } }, metadata: { uid: c.uid } }, { idempotencyKey: `connect_${c.uid}` });
    accountId = acct.id;
    await ref.set({ accountId }, { merge: true });
  }
  const link = await stripe().accountLinks.create({
    account: accountId, type: 'account_onboarding',
    refresh_url: 'https://the-cookout-92ffe.web.app/hosting/payouts?refresh=1',
    return_url: 'https://the-cookout-92ffe.web.app/hosting/payouts?done=1',
  });
  return { url: link.url };
});

/**
 * Delete the caller's account and personal data. Requires a sign-in in the last 5 minutes.
 * Upcoming events they host are cancelled and refunded first; payment records Stripe must keep stay in Stripe.
 */
export const deleteAccount = onCall({ ...opts, secrets: [STRIPE_SECRET_KEY], timeoutSeconds: 300 }, async (req) => {
  const c = await requireUser(req);
  requireRecentLogin(c);
  const { confirm } = parse(z.object({ confirm: z.literal('DELETE') }).strict(), req.data);
  void confirm;
  const uid = c.uid;
  if (c.role === 'admin') {
    const admins = await db.collection('users').where('role', '==', 'admin').count().get();
    if (admins.data().count <= 1) throw new HttpsError('failed-precondition', 'Add another admin before deleting the last admin account.');
  }

  const hosted = await db.collection('events').where('hostId', '==', uid).get();
  for (const e of hosted.docs) {
    const upcoming = new Date(e.get('end')).getTime() > Date.now() && e.get('status') !== 'cancelled';
    if (upcoming) {
      await e.ref.update({ status: 'cancelled', updatedAt: nowIso(), cancelledBy: 'account-deleted' });
      await refundEventTickets(e.id, 'Host deleted account');
    }
  }

  const writer = db.bulkWriter();
  const del = async (q: FirebaseFirestore.Query) => (await q.get()).docs.forEach((d) => writer.delete(d.ref));
  await Promise.all([
    del(db.collection('notifications').where('userId', '==', uid)),
    del(db.collection('reviews').where('userId', '==', uid)),
    del(db.collection('requests').where('userId', '==', uid)),
    // Newer features: friends, loyalty cards, host documents, catering requests.
    del(db.collection('friends').where('members', 'array-contains', uid)),
    del(db.collection('loyalty').where('uid', '==', uid)),
    del(db.collection('loyalty').where('hostId', '==', uid)),
    del(db.collection('credentials').where('uid', '==', uid)),
    del(db.collection('catering').where('uid', '==', uid)),
  ]);
  // Leave group orders.
  (await db.collection('groups').where('members', 'array-contains', uid).get()).docs.forEach((g) => writer.update(g.ref, { members: FieldValue.arrayRemove(uid) }));
  // Off co-host teams.
  (await db.collection('events').where('cohostIds', 'array-contains', uid).get()).docs.forEach((e) => {
    const list = ((e.get('cohosts') ?? []) as { uid: string }[]).filter((x) => x.uid !== uid);
    writer.update(e.ref, { cohosts: list, cohostIds: list.map((x) => x.uid) });
  });
  // Anonymise their tickets (hosts keep sales totals) rather than deleting financial records.
  (await db.collection('tickets').where('userId', '==', uid).get()).docs.forEach((d) => writer.update(d.ref, { userId: 'deleted', code: `DELETED-${d.id}` }));
  // Leave threads: remove messages they wrote.
  const threads = await db.collection('threads').where('members', 'array-contains', uid).get();
  for (const t of threads.docs) (await t.ref.collection('messages').where('from', '==', uid).get()).docs.forEach((m) => writer.delete(m.ref));
  await writer.close();

  await db.recursiveDelete(db.doc(`users/${uid}`));
  await db.doc(`profiles/${uid}`).delete();
  try {
    const bucket = storage().bucket();
    await Promise.all(['avatars', 'covers', 'videos', 'pros', 'credentials'].map((f) => bucket.deleteFiles({ prefix: `${f}/${uid}/` })));
  } catch (err) {
    log.warn('storage cleanup failed', { uid, err: String(err) });
  }
  await auth.deleteUser(uid);
  log.info('account deleted', { uid });
  return { ok: true };
});
