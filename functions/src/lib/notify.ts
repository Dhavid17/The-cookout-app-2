import { db, FieldValue, nowIso } from './core';

export type NotifType = 'message' | 'eventChange' | 'nearby' | 'request' | 'review' | 'system' | 'admin' | 'reminder' | 'order' | 'follow' | 'waitlist' | 'volunteer' | 'booking';
/** Which user switch (Settings → Notifications) controls each type. Types not listed always deliver. */
const PREF: Partial<Record<NotifType, 'messages' | 'eventChanges' | 'nearby' | 'requests'>> = {
  message: 'messages', eventChange: 'eventChanges', reminder: 'eventChanges', waitlist: 'eventChanges', nearby: 'nearby', follow: 'nearby', request: 'requests', volunteer: 'requests', booking: 'requests',
};

/**
 * Create an in-app notification. The `onNotificationCreated` trigger turns it into a phone push.
 * Respects the recipient's switches and never notifies someone about a person they blocked.
 */
export async function notify(userId: string, type: NotifType, title: string, body: string, href?: string, opts: { fromUid?: string; push?: boolean } = {}) {
  const u = (await db.doc(`users/${userId}`).get()).data();
  if (!u || u.suspended) return;
  const key = PREF[type];
  if (key && u.notif?.[key] === false) return;
  if (opts.fromUid && Array.isArray(u.blocked) && u.blocked.includes(opts.fromUid)) return;
  await db.collection('notifications').add({
    userId, type, title: title.slice(0, 80), body: body.slice(0, 180), href: href ?? null, read: false, at: nowIso(),
    push: opts.push !== false, createdAt: FieldValue.serverTimestamp(),
  });
}

export async function notifyMany(userIds: Iterable<string>, type: NotifType, title: string, body: string, href?: string) {
  const unique = [...new Set(userIds)];
  for (let i = 0; i < unique.length; i += 50) await Promise.all(unique.slice(i, i + 50).map((u) => notify(u, type, title, body, href)));
}

export async function notifyAdmins(title: string, body: string, href?: string) {
  const admins = await db.collection('users').where('role', '==', 'admin').limit(50).get();
  await notifyMany(admins.docs.map((d) => d.id), 'admin', title, body, href);
}
