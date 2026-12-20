import { onSchedule } from 'firebase-functions/v2/scheduler';
import { db, nowIso } from '../lib/core';
import { notify, notifyMany } from '../lib/notify';
import { log } from '../lib/log';
import { STRIPE_SECRET_KEY, stripe } from '../lib/stripe';
import { HOUR } from '../lib/time';
import { TWILIO_TOKEN, textReminder } from '../callable/phase2';

const WINDOW = 15 * 60 * 1000;

async function attendees(eventId: string, rsvps: string[] = []) {
  const t = await db.collection('tickets').where('eventId', '==', eventId).select('userId', 'refundedAt').get();
  return [...new Set([...t.docs.filter((d) => !d.get('refundedAt')).map((d) => d.get('userId') as string), ...rsvps])].filter((u) => u !== 'deleted');
}

/** Fire once per (event, kind). The ledger doc makes reruns and overlapping windows safe. */
async function once(eventId: string, kind: string) {
  try { await db.doc(`reminders/${eventId}_${kind}`).create({ at: nowIso() }); return true; } catch { return false; }
}

/**
 * Event reminders for everyone holding a plate, ticket or RSVP:
 *   • 1 day before   • 2 hours before   • when it starts   • after it ends: "rate it"
 * Hosts also get a 2-hour heads-up with their numbers. Runs every 15 minutes.
 */
export const eventReminders = onSchedule({ schedule: 'every 15 minutes', timeZone: 'America/New_York', retryCount: 2, secrets: [TWILIO_TOKEN] }, async () => {
  const now = Date.now();
  const plan: { kind: string; offset: number; field: 'start' | 'end'; title: (t: string) => string; body: (e: FirebaseFirestore.DocumentData) => string }[] = [
    { kind: 'day', offset: 24 * HOUR, field: 'start', title: () => 'Tomorrow 🔥', body: (e) => `${e.title} — ${new Date(e.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })} at ${e.venue?.name}.` },
    { kind: '2h', offset: 2 * HOUR, field: 'start', title: (t) => `${t} starts in 2 hours`, body: (e) => `Your QR code is ready in Tickets. ${e.venue?.name ?? ''}`.trim() },
    { kind: 'start', offset: 0, field: 'start', title: (t) => `${t} is on now`, body: () => 'Show your QR code at the door.' },
    { kind: 'rate', offset: -2 * HOUR, field: 'end', title: () => 'How was it?', body: (e) => `Rate ${e.title} — it helps other guests and the host.` },
  ];
  for (const p of plan) {
    const from = new Date(now + p.offset).toISOString();
    const to = new Date(now + p.offset + WINDOW).toISOString();
    const snap = await db.collection('events').where('status', '==', 'approved').where(p.field, '>=', from).where(p.field, '<', to).limit(500).get();
    for (const doc of snap.docs) {
      if (!(await once(doc.id, p.kind))) continue;
      const e = doc.data();
      const people = await attendees(doc.id, e.rsvps);
      const href = p.kind === 'rate' ? `/review/${doc.id}` : `/event/${doc.id}`;
      await notifyMany(people, 'reminder', p.title(e.title), p.body(e), href);
      // Text reminders for people who opted in: the day before and 2 hours before only.
      if (p.kind === 'day' || p.kind === '2h') for (const u of people) await textReminder(u, `Cookout: ${p.title(e.title)}. ${p.body(e)}`);
      if (p.kind === '2h') {
        await notify(e.hostId, 'reminder', `${e.title} starts in 2 hours`, `${people.length} guests coming. Open the scanner at the door.`, `/hosting/manage/${doc.id}`);
      }
      log.info('reminder sent', { eventId: doc.id, kind: p.kind, count: people.length });
    }
  }
});

/** Free Platinum month: reminder 3 days before, then back to the previous plan automatically. */
export const trialSweep = onSchedule({ schedule: 'every 6 hours', retryCount: 2 }, async () => {
  const now = Date.now();
  const soon = new Date(now + 3 * 24 * HOUR).toISOString();
  const users = await db.collection('users').where('trialEndsAt', '<=', soon).limit(1000).get();
  for (const u of users.docs) {
    const end = new Date(u.get('trialEndsAt')).getTime();
    if (end <= now) {
      await u.ref.update({ plan: u.get('planBeforeTrial') ?? 'free', trialEndsAt: null, updatedAt: nowIso() });
      await notify(u.id, 'system', 'Your free month ended', 'You’re back on Free. Upgrade any time to keep selling plates.', '/hosting/plans');
    } else if (await once(`trial_${u.id}`, String(end))) {
      await notify(u.id, 'system', '3 days left of Platinum', 'Your free month ends soon and you’ll go back to Free automatically.', '/hosting/plans');
    }
  }
});

/**
 * Pay hosts after their event: 2 hours after it ends, transfer plate money (minus refunds; the $2.50 fees
 * stay with the platform) to the host's Stripe Connect account. One transfer per event (idempotency key).
 */
export const hostPayouts = onSchedule({ schedule: 'every 60 minutes', secrets: [STRIPE_SECRET_KEY], retryCount: 2 }, async () => {
  const cutoff = new Date(Date.now() - 2 * HOUR).toISOString();
  const events = await db.collection('events').where('status', '==', 'approved').where('end', '<=', cutoff).where('paidOut', '==', false).limit(100).get();
  for (const e of events.docs) {
    const acct = (await db.doc(`users/${e.get('hostId')}/private/stripe`).get()).get('accountId');
    const host = (await db.doc(`users/${e.get('hostId')}`).get()).data();
    if (!acct || !host?.stripeConnected) continue; // held until the host connects a bank
    const tickets = await db.collection('tickets').where('eventId', '==', e.id).where('kind', '==', 'paid').get();
    const cents = tickets.docs.filter((t) => !t.get('refundedAt')).reduce((a, t) => a + Math.round(Number(t.get('subtotal')) * 100), 0);
    if (cents > 0) {
      await stripe().transfers.create({ amount: cents, currency: 'usd', destination: acct, transfer_group: e.id, metadata: { eventId: e.id } }, { idempotencyKey: `payout_${e.id}` });
      await notify(e.get('hostId'), 'system', 'Payout on the way', `$${(cents / 100).toFixed(2)} for ${e.get('title')} is heading to your bank.`, '/hosting/payouts');
    }
    await e.ref.update({ paidOut: true, payoutCents: cents, paidOutAt: nowIso() });
  }
});

/** Weekly "new cookouts this week" round-up for people who kept that switch on. Mondays 10:00. */
export const weeklyRoundup = onSchedule({ schedule: 'every monday 10:00', timeZone: 'America/New_York' }, async () => {
  const now = new Date().toISOString();
  const week = new Date(Date.now() + 7 * 24 * HOUR).toISOString();
  const events = await db.collection('events').where('status', '==', 'approved').where('start', '>=', now).where('start', '<', week).select('title').limit(50).get();
  if (events.empty) return;
  const names = events.docs.slice(0, 2).map((d) => d.get('title')).join(', ');
  const users = await db.collection('users').where('notif.nearby', '==', true).select().limit(5000).get();
  await notifyMany(users.docs.map((d) => d.id), 'nearby', `${events.size} cookouts this week`, `${names}${events.size > 2 ? ' and more' : ''}.`, '/discover');
});
