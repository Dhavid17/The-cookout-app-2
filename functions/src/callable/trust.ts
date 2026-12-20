/**
 * Trust and food safety.
 * - startIdCheck: a Stripe Identity session (photo ID + selfie). The webhook marks the host idVerified.
 * - submitCredential: a cottage food registration, food handler card, truck permit or commercial kitchen
 *   licence, uploaded privately and reviewed by an admin. Approved ones become badges on the host's profile.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { db, FieldValue, nowIso } from '../lib/core';
import { requireAdmin, requireUser } from '../lib/guards';
import { notify, notifyAdmins } from '../lib/notify';
import { rateLimit } from '../lib/rateLimit';
import { STRIPE_SECRET_KEY, stripe } from '../lib/stripe';
import { httpsUrl, id, parse, text } from '../lib/validate';

export const CREDENTIALS = ['cottage', 'handler', 'truck', 'kitchen'] as const;
const opts = { cors: false };

export const startIdCheck = onCall({ ...opts, secrets: [STRIPE_SECRET_KEY] }, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`idcheck:${c.uid}`, 5, 86400);
  const u = (await db.doc(`users/${c.uid}`).get()).data() ?? {};
  if (u.idVerified) return { already: true };
  const vs = await stripe().identity.verificationSessions.create({
    type: 'document', metadata: { uid: c.uid },
    options: { document: { require_matching_selfie: true, allowed_types: ['driving_license', 'id_card', 'passport'] } },
    return_url: 'thecookout://trust',
  }, { idempotencyKey: `idv_${c.uid}_${new Date().toISOString().slice(0, 13)}` });
  await db.doc(`users/${c.uid}`).update({ idCheckStartedAt: nowIso() });
  return { url: vs.url };
});

export const submitCredential = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`cred:${c.uid}`, 20, 86400);
  const input = parse(z.object({
    kind: z.enum(CREDENTIALS), docUri: httpsUrl, number: text(0, 60).optional(), issuer: text(0, 80).optional(),
    expires: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }).strict(), req.data);
  if (input.expires && new Date(input.expires).getTime() < Date.now()) throw new HttpsError('invalid-argument', 'That document has expired.');
  await db.doc(`credentials/${c.uid}_${input.kind}`).set({ uid: c.uid, ...input, status: 'pending', submittedAt: nowIso(), note: null });
  await notifyAdmins('Credential to review', `${input.kind} from a host`, `/admin/credentials`);
  return { ok: true };
});

export const adminReviewCredential = onCall(opts, async (req) => {
  const admin = await requireAdmin(req);
  const { uid, kind, decision, note } = parse(z.object({ uid: id, kind: z.enum(CREDENTIALS), decision: z.enum(['approve', 'reject']), note: text(0, 300).optional() }).strict(), req.data);
  const ref = db.doc(`credentials/${uid}_${kind}`);
  const cred = (await ref.get()).data();
  if (!cred) throw new HttpsError('not-found', 'Not found.');
  await ref.update({ status: decision === 'approve' ? 'approved' : 'rejected', note: note ?? null, reviewedBy: admin.uid, reviewedAt: nowIso() });
  await db.doc(`users/${uid}`).update({ badges: decision === 'approve' ? FieldValue.arrayUnion(kind) : FieldValue.arrayRemove(kind), updatedAt: nowIso() });
  await db.collection('auditLog').add({ at: nowIso(), by: admin.uid, action: `credential.${decision}`, target: `${uid}_${kind}` });
  const label = { cottage: 'cottage food registration', handler: 'food handler card', truck: 'truck permit', kitchen: 'kitchen licence' }[kind];
  await notify(uid, 'system', decision === 'approve' ? 'Badge added' : 'Document not accepted', decision === 'approve' ? `Your ${label} was approved. The badge now shows on your events.` : `Your ${label} wasn’t accepted${note ? `: ${note}` : '.'}`, '/trust');
  return { ok: true };
});
