import * as functionsV1 from 'firebase-functions/v1';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { AggregateField } from 'firebase-admin/firestore';
import { auth, db, nowIso } from '../lib/core';
import { EXPO_ACCESS_TOKEN, pushToUser } from '../lib/push';

/** New account: private profile with safe defaults. Role/plan are server-managed from here on. */
export const onAuthUserCreated = functionsV1.region('us-central1').auth.user().onCreate(async (user) => {
  await auth.setCustomUserClaims(user.uid, { role: 'guest', admin: false });
  await db.doc(`users/${user.uid}`).set({
    name: (user.displayName ?? '').slice(0, 60) || 'New cook',
    email: user.email ?? null,
    avatarUri: null, bio: '', area: '', interests: [], blocked: [], groupName: null,
    notif: { messages: true, eventChanges: true, nearby: true, requests: true },
    role: 'guest', plan: 'free', hostType: 'individual', stripeConnected: false, suspended: false, usedTrial: false,
    joinedAt: nowIso(), updatedAt: nowIso(),
  }, { merge: true });
});

/** Mirror only public fields into /profiles so other users never see email, plan or Stripe status. */
export const onUserWritten = onDocumentWritten('users/{uid}', async (event) => {
  const after = event.data?.after.data();
  const ref = db.doc(`profiles/${event.params.uid}`);
  if (!after) { await ref.delete().catch(() => undefined); return; }
  await ref.set({
    name: after.name ?? '', avatarUri: after.avatarUri ?? null, bio: after.bio ?? '', area: after.area ?? '',
    groupName: after.groupName ?? null, hostType: after.hostType ?? 'individual', isHost: after.role === 'host', joinedAt: after.joinedAt ?? null,
    hostRating: after.hostRating ?? null, hostReviewCount: after.hostReviewCount ?? 0,
    idVerified: after.idVerified === true, badges: after.badges ?? [], sellerType: after.sellerType ?? null, loyalty: after.loyalty ?? null, areaKey: String(after.area ?? '').split(',')[0].trim().toLowerCase() || null,
  });
});

/**
 * Keep each host's review average on their profile. Discover ranks events by it, so well-reviewed hosts show
 * first. Only approved reviews count; recomputed from scratch so a deleted or rejected review is taken out too.
 */
export const onReviewWritten = onDocumentWritten('reviews/{id}', async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  const hostId = (after?.hostId ?? before?.hostId) as string | undefined;
  if (!hostId) return;
  if (before?.status === after?.status && before?.rating === after?.rating) return;
  const agg = await db.collection('reviews').where('hostId', '==', hostId).where('status', '==', 'approved')
    .aggregate({ n: AggregateField.count(), avg: AggregateField.average('rating') }).get();
  const n = agg.data().n;
  const avg = agg.data().avg;
  await db.doc(`users/${hostId}`).set({ hostRating: n ? Math.round((avg ?? 0) * 100) / 100 : null, hostReviewCount: n }, { merge: true });
});

/** Every in-app notification becomes a phone push (switches already checked when it was created). */
export const onNotificationCreated = onDocumentCreated({ document: 'notifications/{id}', secrets: [EXPO_ACCESS_TOKEN] }, async (event) => {
  const n = event.data?.data();
  if (!n || n.push === false) return;
  const unread = await db.collection('notifications').where('userId', '==', n.userId).where('read', '==', false).count().get();
  await pushToUser(n.userId, { title: n.title, body: n.body, data: { href: n.href ?? '/notifications', id: event.params.id, type: n.type }, badge: unread.data().count });
});
