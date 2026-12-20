/**
 * Listing writer, photo album and comments, bring-a-friend rewards, catering requests,
 * neighborhood follows and order status for pickup.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { z } from 'zod';
import { db, FieldValue, nowIso } from '../lib/core';
import { requireUser } from '../lib/guards';
import { notify, notifyMany } from '../lib/notify';
import { rateLimit } from '../lib/rateLimit';
import { canDoor } from '../lib/team';
import { log } from '../lib/log';
import { httpsUrl, id, parse, text } from '../lib/validate';
import { templateListing } from '../lib/listing';

const opts = { cors: false };

// ---------------------------------------------------------------- listing writer

export const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');

export const writeListing = onCall({ ...opts, secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 60 }, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`write:${c.uid}`, 20, 86400);
  const input = parse(z.object({
    title: text(0, 40).optional(), category: text(2, 30), notes: text(0, 500).optional(),
    items: z.array(z.object({ name: text(1, 60), price: z.number().min(0).max(10000) })).max(10).default([]),
    venue: text(0, 80).optional(), tone: z.enum(['warm', 'hype', 'classy']).default('warm'),
  }).strict(), req.data);
  const fallback = templateListing(input);
  let key = '';
  try { key = ANTHROPIC_API_KEY.value(); } catch { /* not configured */ }
  if (key === 'unset') key = '';
  if (!key) return { ...fallback, source: 'template' };
  const prompt = `Write a short listing for a neighborhood event on a food and community app.
Event type: ${input.category}. Working title: ${input.title || 'none'}. Venue: ${input.venue || 'not given'}.
Menu: ${input.items.map((i) => `${i.name} ($${i.price})`).join('; ') || 'none'}.
Host notes: ${input.notes || 'none'}. Tone: ${input.tone}.
Rules: plain friendly English, no emojis, no hashtags, no dashes used as punctuation, no claims the host didn't make (no health, organic or award claims), no prices beyond those given.
Reply as JSON only: {"title": up to 40 characters, "tagline": up to 50 characters, "description": 2 to 4 sentences, up to 600 characters}.`;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 400, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!r.ok) throw new Error(`status ${r.status}`);
    const body = (await r.json()) as { content?: { type: string; text?: string }[] };
    const raw = body.content?.find((b) => b.type === 'text')?.text ?? '';
    const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as { title?: string; tagline?: string; description?: string };
    const clean = (v: unknown, n: number) => String(v ?? '').replace(/[\u2013\u2014]/g, ',').replace(/\s+/g, ' ').trim().slice(0, n);
    const out = { title: clean(json.title, 40) || fallback.title, tagline: clean(json.tagline, 50) || fallback.tagline, description: clean(json.description, 600) || fallback.description };
    return { ...out, source: 'ai' };
  } catch (err) {
    log.warn('listing writer fell back', { err: String(err) });
    return { ...fallback, source: 'template' };
  }
});

// ---------------------------------------------------------------- photos and comments

async function attendedOrRunning(uid: string, eventId: string) {
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!e || e.status !== 'approved') throw new HttpsError('not-found', 'Event not found.');
  if (canDoor(e as never, uid)) return e;
  const t = await db.collection('tickets').where('eventId', '==', eventId).where('userId', '==', uid).limit(1).get();
  if (t.empty && !(e.rsvps ?? []).includes(uid)) throw new HttpsError('permission-denied', 'Only guests who came can add to the album.');
  return e;
}

export const addPhoto = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`photo:${c.uid}`, 30, 3600);
  const { eventId, uri, caption } = parse(z.object({ eventId: id, uri: httpsUrl, caption: text(0, 140).optional() }).strict(), req.data);
  const e = await attendedOrRunning(c.uid, eventId);
  if (e.isPrivate) throw new HttpsError('failed-precondition', 'Private events don’t have a shared album.');
  if (new Date(e.start).getTime() - Date.now() > 3600000) throw new HttpsError('failed-precondition', 'The album opens when the event starts.');
  const ref = await db.collection(`events/${eventId}/photos`).add({ uid: c.uid, uri, caption: caption ?? '', at: nowIso(), hidden: false });
  if (e.hostId !== c.uid) await notify(e.hostId, 'review', 'New photo', `Someone added a photo to ${e.title}.`, `/album/${eventId}`, { fromUid: c.uid, push: false });
  return { id: ref.id };
});

export const addComment = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`comment:${c.uid}`, 30, 3600);
  const { eventId, text: body } = parse(z.object({ eventId: id, text: text(1, 400) }).strict(), req.data);
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (!e || e.status !== 'approved' || e.isPrivate) throw new HttpsError('not-found', 'Event not found.');
  const host = (await db.doc(`users/${e.hostId}`).get()).data();
  if (host?.blocked?.includes(c.uid)) throw new HttpsError('permission-denied', 'You can’t comment here.');
  const ref = await db.collection(`events/${eventId}/comments`).add({ uid: c.uid, text: body, at: nowIso(), hidden: false });
  if (e.hostId !== c.uid) await notify(e.hostId, 'message', 'New question or comment', body.slice(0, 120), `/event/${eventId}`, { fromUid: c.uid });
  return { id: ref.id };
});

/** Remove your own photo or comment; the host (or team) can remove anything on their event. */
export const removePost = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { eventId, kind, postId } = parse(z.object({ eventId: id, kind: z.enum(['photos', 'comments']), postId: id }).strict(), req.data);
  const ref = db.doc(`events/${eventId}/${kind}/${postId}`);
  const p = (await ref.get()).data();
  if (!p) return { ok: true };
  const e = (await db.doc(`events/${eventId}`).get()).data();
  if (p.uid !== c.uid && !canDoor(e as never, c.uid) && c.role !== 'admin') throw new HttpsError('permission-denied', 'You can’t remove that.');
  await ref.delete();
  return { ok: true };
});

// ---------------------------------------------------------------- bring a friend

/**
 * Called once by a new account that opened someone's invite link. When the new person's first paid order
 * goes through, both get one free service fee (see `rewardReferral`, called from the payment webhook).
 */
export const claimReferral = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { by } = parse(z.object({ by: id }).strict(), req.data);
  if (by === c.uid) throw new HttpsError('invalid-argument', 'That’s your own link.');
  const meRef = db.doc(`users/${c.uid}`);
  await db.runTransaction(async (tx) => {
    const me = (await tx.get(meRef)).data();
    if (!me) throw new HttpsError('not-found', 'Account not found.');
    if (me.referredBy) return;
    if (Date.now() - new Date(me.joinedAt ?? me.createdAt ?? 0).getTime() > 7 * 86400000) throw new HttpsError('failed-precondition', 'Invite links work for new accounts only.');
    const inviter = (await tx.get(db.doc(`users/${by}`))).data();
    if (!inviter) throw new HttpsError('not-found', 'That invite link doesn’t work.');
    tx.update(meRef, { referredBy: by, referralRewarded: false });
  });
  return { ok: true };
});

export async function rewardReferral(uid: string) {
  const ref = db.doc(`users/${uid}`);
  const by = await db.runTransaction(async (tx) => {
    const u = (await tx.get(ref)).data();
    if (!u?.referredBy || u.referralRewarded) return null;
    tx.update(ref, { referralRewarded: true, feeCredits: FieldValue.increment(1) });
    tx.update(db.doc(`users/${u.referredBy}`), { feeCredits: FieldValue.increment(1), referrals: FieldValue.increment(1) });
    return u.referredBy as string;
  });
  if (by) {
    await notify(by, 'system', 'Your friend came through', 'Your next service fee is on us. Thanks for bringing them.', '/invite');
    await notify(uid, 'system', 'Welcome gift', 'Your next service fee is on us.', '/invite');
  }
}

// ---------------------------------------------------------------- catering requests

export const postCatering = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`catering:${c.uid}`, 5, 86400);
  const input = parse(z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), headcount: z.number().int().min(5).max(2000), budget: z.number().int().min(0).max(1000000),
    area: text(2, 60), occasion: text(2, 60), notes: text(0, 600).optional(), diet: z.array(text(2, 30)).max(10).default([]),
  }).strict(), req.data);
  if (new Date(input.date).getTime() < Date.now() - 86400000) throw new HttpsError('invalid-argument', 'Pick a date in the future.');
  const ref = await db.collection('catering').add({ ...input, uid: c.uid, status: 'open', quotes: 0, createdAt: nowIso(), updatedAt: nowIso() });
  // Hosts and pros near that area hear about it.
  const near = await db.collection('profiles').where('areaKey', '==', input.area.split(',')[0].trim().toLowerCase()).select().limit(300).get();
  await notifyMany(near.docs.map((d) => d.id).filter((u) => u !== c.uid), 'request', 'New catering request', `${input.occasion} for ${input.headcount} in ${input.area}.`, `/catering/${ref.id}`);
  return { id: ref.id };
});

export const quoteCatering = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`quote:${c.uid}`, 30, 86400);
  const { requestId, price, message } = parse(z.object({ requestId: id, price: z.number().int().min(1).max(1000000), message: text(5, 500) }).strict(), req.data);
  const isPro = (await db.doc(`pros/${c.uid}`).get()).exists;
  if (c.role !== 'host' && c.role !== 'admin' && !isPro) throw new HttpsError('permission-denied', 'Hosts and pros can send quotes.');
  const ref = db.doc(`catering/${requestId}`);
  const r = (await ref.get()).data();
  if (!r || r.status !== 'open') throw new HttpsError('failed-precondition', 'This request is closed.');
  if (r.uid === c.uid) throw new HttpsError('invalid-argument', 'That’s your own request.');
  const qRef = ref.collection('quotes').doc(c.uid);
  const isNew = !(await qRef.get()).exists;
  await qRef.set({ uid: c.uid, requesterId: r.uid, price, message, at: nowIso(), status: 'sent' });
  if (isNew) await ref.update({ quotes: FieldValue.increment(1), updatedAt: nowIso() });
  await notify(r.uid, 'request', 'New quote', `$${price} for your ${r.occasion}.`, `/catering/${requestId}`, { fromUid: c.uid });
  return { ok: true };
});

export const decideCatering = onCall(opts, async (req) => {
  const c = await requireUser(req);
  const { requestId, accept } = parse(z.object({ requestId: id, accept: id.optional() }).strict(), req.data);
  const ref = db.doc(`catering/${requestId}`);
  const r = (await ref.get()).data();
  if (!r || r.uid !== c.uid) throw new HttpsError('permission-denied', 'Not your request.');
  if (accept) {
    const q = ref.collection('quotes').doc(accept);
    if (!(await q.get()).exists) throw new HttpsError('not-found', 'Quote not found.');
    await q.update({ status: 'accepted' });
    await ref.update({ status: 'booked', acceptedUid: accept, updatedAt: nowIso() });
    await notify(accept, 'request', 'Quote accepted', `You’re booked for ${r.occasion} on ${r.date}. Message them to sort the details.`, `/catering/${requestId}`, { fromUid: c.uid });
  } else {
    await ref.update({ status: 'closed', updatedAt: nowIso() });
  }
  return { ok: true };
});

// ---------------------------------------------------------------- order status for pickup

export const setOrderStatus = onCall(opts, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`prep:${c.uid}`, 600, 3600);
  const { ticketId, status } = parse(z.object({ ticketId: id, status: z.enum(['preparing', 'ready', 'collected']) }).strict(), req.data);
  const ref = db.doc(`tickets/${ticketId}`);
  const t = (await ref.get()).data();
  if (!t) throw new HttpsError('not-found', 'Order not found.');
  const e = (await db.doc(`events/${t.eventId}`).get()).data();
  if (!canDoor(e as never, c.uid)) throw new HttpsError('permission-denied', 'Only the host’s team can update orders.');
  await ref.update({ prepStatus: status, prepAt: nowIso(), ...(status === 'collected' && !t.checkedInAt ? { checkedInAt: nowIso(), checkedInBy: c.uid } : {}) });
  if (status !== 'collected') {
    await notify(t.userId, 'order', status === 'ready' ? 'Your order is ready' : 'They’re making your order', status === 'ready' ? `Come get it at ${e?.venue?.name ?? 'the pickup spot'}. Show your QR code.` : `${e?.title ?? 'Your order'} is being prepared.`, `/ticket/${ticketId}`);
  }
  return { ok: true };
});
