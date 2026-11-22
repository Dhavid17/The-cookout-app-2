import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { auth, db, nowIso } from '../lib/core';
import { requireAdmin } from '../lib/guards';
import { notify } from '../lib/notify';
import { id, parse } from '../lib/validate';

const opts = { cors: false } as const;
const audit = (by: string, action: string, target: string, extra: object = {}) => db.collection('auditLog').add({ at: nowIso(), by, action, target, ...extra });

export const moderateReview = onCall(opts, async (req) => {
  const a = await requireAdmin(req);
  const { reviewId, approve } = parse(z.object({ reviewId: z.string().regex(/^[A-Za-z0-9_-]{1,260}$/), approve: z.boolean() }).strict(), req.data);
  const ref = db.doc(`reviews/${reviewId}`);
  const r = (await ref.get()).data();
  if (!r) throw new HttpsError('not-found', 'Review not found.');
  await ref.update({ status: approve ? 'approved' : 'rejected', moderatedBy: a.uid, moderatedAt: nowIso() });
  await audit(a.uid, approve ? 'review.approve' : 'review.reject', reviewId);
  if (approve) await notify(r.hostId, 'review', 'New review', `You got a ${r.rating}-star review.`, `/hosts/${r.hostId}`);
  return { ok: true };
});

export const resolveReport = onCall(opts, async (req) => {
  const a = await requireAdmin(req);
  const { reportId, status } = parse(z.object({ reportId: id, status: z.enum(['resolved', 'dismissed']) }).strict(), req.data);
  await db.doc(`reports/${reportId}`).update({ status, resolvedBy: a.uid, resolvedAt: nowIso() });
  await audit(a.uid, `report.${status}`, reportId);
  return { ok: true };
});

/**
 * Change a user's role. Admin role is granted only here (or by the bootstrap script) and is mirrored into a
 * custom claim. Admins cannot change their own role, so a hijacked admin session can't lock others out by
 * promoting/demoting itself, and the last admin can't be removed.
 */
export const setUserRole = onCall(opts, async (req) => {
  const a = await requireAdmin(req);
  const { userId, role } = parse(z.object({ userId: id, role: z.enum(['guest', 'host', 'admin']) }).strict(), req.data);
  if (userId === a.uid) throw new HttpsError('failed-precondition', 'You can’t change your own role.');
  const ref = db.doc(`users/${userId}`);
  const u = (await ref.get()).data();
  if (!u) throw new HttpsError('not-found', 'User not found.');
  if (u.role === 'admin' && role !== 'admin') {
    const admins = await db.collection('users').where('role', '==', 'admin').count().get();
    if (admins.data().count <= 1) throw new HttpsError('failed-precondition', 'There must be at least one admin.');
  }
  const user = await auth.getUser(userId);
  await auth.setCustomUserClaims(userId, { ...(user.customClaims ?? {}), admin: role === 'admin', role });
  await ref.update({ role, updatedAt: nowIso() });
  await auth.revokeRefreshTokens(userId); // forces fresh claims on next refresh
  await audit(a.uid, 'user.role', userId, { role });
  return { ok: true };
});

export const setSuspended = onCall(opts, async (req) => {
  const a = await requireAdmin(req);
  const { userId, suspended } = parse(z.object({ userId: id, suspended: z.boolean() }).strict(), req.data);
  if (userId === a.uid) throw new HttpsError('failed-precondition', 'You can’t suspend yourself.');
  const user = await auth.getUser(userId);
  await auth.setCustomUserClaims(userId, { ...(user.customClaims ?? {}), suspended });
  await auth.updateUser(userId, { disabled: suspended });
  await db.doc(`users/${userId}`).update({ suspended, updatedAt: nowIso() });
  if (suspended) await auth.revokeRefreshTokens(userId);
  await audit(a.uid, suspended ? 'user.suspend' : 'user.restore', userId);
  return { ok: true };
});
