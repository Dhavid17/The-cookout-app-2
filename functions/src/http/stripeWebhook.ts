import { onRequest } from 'firebase-functions/v2/https';
import type Stripe from 'stripe';
import { db, nowIso } from '../lib/core';
import { log } from '../lib/log';
import { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, stripe } from '../lib/stripe';
import { fulfilOrder } from '../callable/orders';
import { fulfilSwap } from '../callable/phase2';
import { boostWindow } from '../lib/plans';
import { notify } from '../lib/notify';

/**
 * Stripe webhook. Every request is verified against the signing secret using the raw body; unsigned or
 * tampered requests get 400 and do nothing. Each event id is processed once (idempotency ledger).
 */
export const stripeWebhook = onRequest({ secrets: [STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET], cors: false, maxInstances: 10 }, async (req, res) => {
  if (req.method !== 'POST') { res.status(405).send('Method not allowed'); return; }
  const sig = req.header('stripe-signature');
  if (!sig) { res.status(400).send('Missing signature'); return; }
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(req.rawBody, sig, STRIPE_WEBHOOK_SECRET.value(), 300);
  } catch {
    log.warn('stripe webhook signature rejected', { ip: req.ip });
    res.status(400).send('Invalid signature');
    return;
  }

  const ledger = db.doc(`webhookEvents/${event.id}`);
  try {
    await ledger.create({ type: event.type, receivedAt: nowIso() });
  } catch {
    res.status(200).send('duplicate'); // already handled
    return;
  }

  try {
    switch (event.type) {
      case 'payment_intent.succeeded': {
        const pi = event.data.object as Stripe.PaymentIntent;
        const md = pi.metadata ?? {};
        await db.doc(`orders/${pi.id}`).set({ status: 'paid', paidAt: nowIso(), updatedAt: nowIso() }, { merge: true });
        if (md.kind === 'order') {
          const r = await fulfilOrder({ id: pi.id, amount: pi.amount, metadata: md });
          log.info('order fulfilled', { pi: pi.id, result: r });
        } else if (md.kind === 'swap') {
          const r = await fulfilSwap({ id: pi.id, metadata: md });
          log.info('swap fulfilled', { pi: pi.id, result: r });
        } else if (md.kind === 'boost') {
          const ref = db.doc(`events/${md.eventId}`);
          await db.runTransaction(async (tx) => {
            const e = (await tx.get(ref)).data();
            if (!e || e.hostId !== md.uid) return;
            const w = boostWindow({
              now: Date.now(), eventStart: new Date(e.start).getTime(), eventEnd: new Date(e.end).getTime(), days: Number(md.days),
              featuredFrom: e.featuredFrom ? new Date(e.featuredFrom).getTime() : null,
              featuredUntil: e.featuredUntil ? new Date(e.featuredUntil).getTime() : null,
            });
            tx.update(ref, { featuredFrom: new Date(w.from).toISOString(), featuredUntil: new Date(w.until).toISOString() });
          });
          await db.doc(`orders/${pi.id}`).set({ status: 'fulfilled', updatedAt: nowIso() }, { merge: true });
          await notify(md.uid, 'system', 'You’re on top!', 'Your flyer is now first on Discover, through your event.', `/event/${md.eventId}`);
        }
        break;
      }
      case 'charge.refunded': {
        const ch = event.data.object as Stripe.Charge;
        const piId = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id;
        if (piId && ch.refunded) {
          const t = db.doc(`tickets/pi_${piId}`);
          const snap = await t.get();
          // After a swap the ticket belongs to the buyer's payment; refunding the seller doesn't void it.
          if (snap.exists && snap.get('paymentIntentId') === piId) await t.update({ refundedAt: nowIso() });
          await db.doc(`orders/${piId}`).set({ status: 'refunded', updatedAt: nowIso() }, { merge: true });
        }
        break;
      }
      case 'payment_intent.payment_failed':
      case 'payment_intent.canceled': {
        const pi = event.data.object as Stripe.PaymentIntent;
        await db.doc(`orders/${pi.id}`).set({ status: event.type === 'payment_intent.canceled' ? 'canceled' : 'failed', updatedAt: nowIso() }, { merge: true });
        break;
      }
      case 'account.updated': {
        const acct = event.data.object as Stripe.Account;
        const uid = acct.metadata?.uid;
        if (uid) await db.doc(`users/${uid}`).update({ stripeConnected: !!(acct.charges_enabled || acct.payouts_enabled), updatedAt: nowIso() });
        break;
      }
      case 'identity.verification_session.verified': {
        const vs = event.data.object as Stripe.Identity.VerificationSession;
        const uid = vs.metadata?.uid;
        if (uid) {
          await db.doc(`users/${uid}`).update({ idVerified: true, idVerifiedAt: nowIso(), updatedAt: nowIso() });
          await notify(uid, 'system', 'ID verified', 'Your ID check passed. Guests now see the Verified badge on your events.', '/hosting');
        }
        break;
      }
      case 'identity.verification_session.requires_input': {
        const vs = event.data.object as Stripe.Identity.VerificationSession;
        const uid = vs.metadata?.uid;
        if (uid) await notify(uid, 'system', 'ID check needs another try', 'Stripe couldn’t confirm your ID. Open Hosting → Get verified to try again.', '/trust');
        break;
      }
      default:
        break;
    }
    await ledger.update({ processedAt: nowIso() });
    res.status(200).send('ok');
  } catch (err) {
    log.error('stripe webhook processing failed', { type: event.type, id: event.id, err: String(err) });
    await ledger.delete(); // let Stripe retry
    res.status(500).send('retry');
  }
});
