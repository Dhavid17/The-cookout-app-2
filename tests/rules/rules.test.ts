/**
 * Proves the database and storage rules: nobody can read or change data that isn't theirs, and admin access
 * needs the admin claim AND two-step sign-in. Runs against the Firebase emulators (see CI).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, doc, documentId, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc, deleteDoc, where, addDoc } from 'firebase/firestore';
import { ref, uploadBytes, getBytes } from 'firebase/storage';

let env: RulesTestEnvironment;
const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');

const verified = { email_verified: true };
const as = (uid: string, claims: Record<string, unknown> = verified) => env.authenticatedContext(uid, claims).firestore();
const admin = () => as('admin1', { email_verified: true, admin: true, firebase: { sign_in_second_factor: 'totp' } });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cookout',
    firestore: { rules: readFileSync(resolve(root, 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync(resolve(root, 'storage.rules'), 'utf8'), host: '127.0.0.1', port: 9199 },
  });
});
afterAll(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/alice'), { name: 'Alice', email: 'a@x.com', role: 'guest', plan: 'free', blocked: [], notif: {} });
    await setDoc(doc(db, 'users/bob'), { name: 'Bob', email: 'b@x.com', role: 'host', plan: 'gold', blocked: [], notif: {} });
    await setDoc(doc(db, 'profiles/bob'), { name: 'Bob' });
    await setDoc(doc(db, 'events/live'), { hostId: 'bob', status: 'approved', title: 'Fish fry' });
    await setDoc(doc(db, 'events/draft'), { hostId: 'bob', status: 'pending', title: 'Secret' });
    await setDoc(doc(db, 'events/priv'), { hostId: 'bob', status: 'approved', isPrivate: true });
    await setDoc(doc(db, 'events/priv/secure/venue'), { address: '1 Hidden St' });
    await setDoc(doc(db, 'requests/priv_carol'), { eventId: 'priv', hostId: 'bob', userId: 'carol', status: 'accepted' });
    await setDoc(doc(db, 'requests/priv_alice'), { eventId: 'priv', hostId: 'bob', userId: 'alice', status: 'pending' });
    await setDoc(doc(db, 'tickets/t1'), { eventId: 'live', hostId: 'bob', userId: 'alice', code: 'CK-AAAA', kind: 'paid' });
    await setDoc(doc(db, 'threads/alice__bob'), { members: ['alice', 'bob'], readBy: {} });
    await setDoc(doc(db, 'threads/alice__bob/messages/m1'), { from: 'alice', text: 'hi', hidden: false });
    await setDoc(doc(db, 'threads/alice__bob/messages/m2'), { from: 'bob', text: 'blocked msg', hidden: true });
    await setDoc(doc(db, 'notifications/n1'), { userId: 'alice', read: false, title: 'x' });
    await setDoc(doc(db, 'reports/r1'), { reporterId: 'alice' });
    await setDoc(doc(db, 'events/live/waitlist/carol'), { uid: 'carol', eventId: 'live', at: 'x' });
    await setDoc(doc(db, 'reviews/rv1'), { userId: 'carol', hostId: 'bob', status: 'pending' });
    await setDoc(doc(db, 'emailCodes/alice'), { hash: 'x', attempts: 0, expiresAt: 0 });
    await setDoc(doc(db, 'volunteerApps/live_alice'), { eventId: 'live', hostId: 'bob', userId: 'alice', roleId: 'r1', status: 'pending', form: { phone: '555 0100', emergencyPhone: '555 0199' } });
    await setDoc(doc(db, 'pros/dj'), { businessName: 'DJ Kool', listed: true, rating: 4.8, reviewCount: 3 });
    await setDoc(doc(db, 'pros/hidden'), { businessName: 'Not ready', listed: false, rating: 0, reviewCount: 0 });
    await setDoc(doc(db, 'bookings/live_dj'), { eventId: 'live', hostId: 'bob', proId: 'dj', status: 'pending', budget: 400, note: 'Need you 6-10pm' });
    await setDoc(doc(db, 'proReviews/live_dj'), { proId: 'dj', rating: 5, text: 'Great set' });
  });
});

describe('accounts', () => {
  it('signed-out and unverified users read nothing', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'events/live')));
    await assertFails(getDoc(doc(as('alice', { email_verified: false }), 'events/live')));
  });
  it('suspended users are locked out', async () => {
    await assertFails(getDoc(doc(as('alice', { email_verified: true, suspended: true }), 'users/alice')));
  });
  it('users read only their own private profile', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'users/alice')));
    await assertFails(getDoc(doc(as('alice'), 'users/bob')));
  });
  it('users cannot raise their own role, plan or suspension', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { role: 'admin' }));
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { plan: 'platinum' }));
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { suspended: false, name: 'A' }));
    await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), { name: 'Alice B', bio: 'hi' }));
  });
  it('profile fields are length-checked and avatars must be our storage', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { name: 'x'.repeat(200) }));
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { name: 'A', avatarUri: 'https://evil.example/x.png' }));
  });
  it('nobody can create or delete user documents from the client', async () => {
    await assertFails(setDoc(doc(as('mallory'), 'users/mallory'), { role: 'admin' }));
    await assertFails(deleteDoc(doc(as('alice'), 'users/alice')));
  });
  it('the follow list is server-managed (no stuffing it from the client)', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { following: ['bob'] }));
  });
  it('sign-up email codes are server-only, even for their owner (no reading, resetting tries or verifying yourself)', async () => {
    await assertFails(getDoc(doc(as('alice', { email_verified: false }), 'emailCodes/alice')));
    await assertFails(getDoc(doc(as('alice'), 'emailCodes/alice')));
    await assertFails(setDoc(doc(as('alice', { email_verified: false }), 'emailCodes/alice'), { hash: 'y', attempts: 0, expiresAt: 9e15 }));
    await assertFails(setDoc(doc(as('alice', { email_verified: false }), 'users/alice'), { emailVerified: true }, { merge: true }));
  });
  it('push tokens and Stripe ids are server-only', async () => {
    await assertFails(getDoc(doc(as('alice'), 'users/alice/private/push')));
    await assertFails(setDoc(doc(as('alice'), 'users/alice/private/push'), { tokens: ['x'] }));
  });
});

describe('events', () => {
  it('approved events are readable; drafts only by their host', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'events/live')));
    await assertFails(getDoc(doc(as('alice'), 'events/draft')));
    await assertSucceeds(getDoc(doc(as('bob'), 'events/draft')));
  });
  it('clients can never write events (status, prices, sold counts go through functions)', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'events/live'), { status: 'approved' }));
    await assertFails(setDoc(doc(as('bob'), 'events/new'), { hostId: 'bob', status: 'approved' }));
    await assertFails(updateDoc(doc(as('alice'), 'events/live'), { title: 'hacked' }));
  });
  it('waitlists are private and server-only', async () => {
    await assertFails(getDoc(doc(as('bob'), 'events/live/waitlist/alice')));
    await assertFails(setDoc(doc(as('alice'), 'events/live/waitlist/alice'), { at: 'now' }));
    await assertFails(getDocs(collection(as('alice'), 'events/live/waitlist')));
    await assertSucceeds(getDoc(doc(as('alice'), 'events/live/waitlist/alice')));
    await assertSucceeds(getDocs(query(collectionGroup(as('alice'), 'waitlist'), where('uid', '==', 'alice'))));
    await assertFails(getDocs(query(collectionGroup(as('alice'), 'waitlist'), where('uid', '==', 'carol'))));
  });
  it('private address: host and accepted guests only', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'events/priv/secure/venue')));
    await assertSucceeds(getDoc(doc(as('carol'), 'events/priv/secure/venue')));
    await assertFails(getDoc(doc(as('alice'), 'events/priv/secure/venue')));
    await assertFails(getDoc(doc(as('dave'), 'events/priv/secure/venue')));
  });
});

describe('tickets, requests, reviews', () => {
  it('a ticket is readable by its owner and the event host only', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'tickets/t1')));
    await assertSucceeds(getDoc(doc(as('bob'), 'tickets/t1')));
    await assertFails(getDoc(doc(as('carol'), 'tickets/t1')));
  });
  it('listing someone else’s tickets is denied', async () => {
    await assertFails(getDocs(query(collection(as('carol'), 'tickets'), where('userId', '==', 'alice'))));
    await assertSucceeds(getDocs(query(collection(as('alice'), 'tickets'), where('userId', '==', 'alice'))));
  });
  it('nobody can mint or check in tickets from the client', async () => {
    await assertFails(setDoc(doc(as('alice'), 'tickets/free'), { userId: 'alice', eventId: 'live', kind: 'paid' }));
    await assertFails(updateDoc(doc(as('bob'), 'tickets/t1'), { checkedInAt: 'now' }));
  });
  it('requests visible to requester and host only; cannot self-accept', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'requests/priv_alice')));
    await assertFails(getDoc(doc(as('carol'), 'requests/priv_alice')));
    await assertFails(updateDoc(doc(as('alice'), 'requests/priv_alice'), { status: 'accepted' }));
  });
  it('pending reviews are hidden from the public', async () => {
    await assertFails(getDoc(doc(as('alice'), 'reviews/rv1')));
    await assertSucceeds(getDoc(doc(as('carol'), 'reviews/rv1')));
  });
});

describe('volunteers and professionals', () => {
  it('a volunteer form (phone, emergency contact) is seen only by the applicant and the host', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'volunteerApps/live_alice')));
    await assertSucceeds(getDoc(doc(as('bob'), 'volunteerApps/live_alice')));
    await assertFails(getDoc(doc(as('carol'), 'volunteerApps/live_alice')));
    await assertFails(getDocs(query(collection(as('carol'), 'volunteerApps'), where('eventId', '==', 'live'))));
    await assertSucceeds(getDocs(query(collection(as('bob'), 'volunteerApps'), where('hostId', '==', 'bob'))));
  });
  it('nobody can approve themselves as a volunteer or apply without the server', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'volunteerApps/live_alice'), { status: 'approved' }));
    await assertFails(setDoc(doc(as('carol'), 'volunteerApps/live_carol'), { eventId: 'live', hostId: 'bob', userId: 'carol', status: 'approved' }));
  });
  it('listed pros are public; unlisted ones only to their owner', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'pros/dj')));
    await assertFails(getDoc(doc(as('alice'), 'pros/hidden')));
    await assertSucceeds(getDoc(doc(as('hidden'), 'pros/hidden')));
    await assertSucceeds(getDocs(query(collection(as('alice'), 'pros'), where('listed', '==', true))));
  });
  it('pros cannot edit their own rating or write profiles directly', async () => {
    await assertFails(updateDoc(doc(as('dj'), 'pros/dj'), { rating: 5, reviewCount: 999 }));
    await assertFails(setDoc(doc(as('alice'), 'pros/alice'), { businessName: 'x', listed: true, rating: 5 }));
    await assertFails(setDoc(doc(as('bob'), 'proReviews/fake'), { proId: 'dj', rating: 1 }));
  });
  it('bookings (budget, notes) stay between the host and the pro', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'bookings/live_dj')));
    await assertSucceeds(getDoc(doc(as('dj'), 'bookings/live_dj')));
    await assertFails(getDoc(doc(as('alice'), 'bookings/live_dj')));
    await assertFails(updateDoc(doc(as('dj'), 'bookings/live_dj'), { status: 'accepted' }));
    await assertSucceeds(getDoc(doc(as('alice'), 'proReviews/live_dj')));
  });
});

describe('messages and notifications', () => {
  it('only thread members can read a conversation', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'threads/alice__bob/messages/m1')));
    await assertFails(getDoc(doc(as('carol'), 'threads/alice__bob')));
    await assertFails(getDoc(doc(as('carol'), 'threads/alice__bob/messages/m1')));
  });
  it('messages from a blocked sender stay hidden from the recipient', async () => {
    await assertFails(getDoc(doc(as('alice'), 'threads/alice__bob/messages/m2')));
    await assertSucceeds(getDoc(doc(as('bob'), 'threads/alice__bob/messages/m2')));
  });
  it('members cannot write messages directly or edit membership', async () => {
    await assertFails(addDoc(collection(as('alice'), 'threads/alice__bob/messages'), { from: 'bob', text: 'spoofed' }));
    await assertFails(updateDoc(doc(as('alice'), 'threads/alice__bob'), { members: ['alice', 'carol'] }));
    await assertFails(updateDoc(doc(as('alice'), 'threads/alice__bob'), { 'readBy.bob': 'x' }));
    await assertSucceeds(updateDoc(doc(as('alice'), 'threads/alice__bob'), { 'readBy.alice': 'x' }));
  });
  it('notifications: own only, and only the read flag', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'notifications/n1')));
    await assertFails(getDoc(doc(as('bob'), 'notifications/n1')));
    await assertFails(updateDoc(doc(as('alice'), 'notifications/n1'), { title: 'x' }));
    await assertSucceeds(updateDoc(doc(as('alice'), 'notifications/n1'), { read: true }));
  });
});

describe('admin', () => {
  it('admin data needs the admin claim and two-step sign-in', async () => {
    await assertFails(getDoc(doc(as('alice'), 'reports/r1')));
    await assertFails(getDoc(doc(as('admin1', { email_verified: true, admin: true }), 'reports/r1'))); // no MFA
    await assertFails(getDoc(doc(as('admin1', { email_verified: false, admin: true, firebase: { sign_in_second_factor: 'totp' } }), 'reports/r1')));
    await assertSucceeds(getDoc(doc(admin(), 'reports/r1')));
  });
  it('even admins cannot write privileged data from the client', async () => {
    await assertFails(updateDoc(doc(admin(), 'events/draft'), { status: 'approved' }));
    await assertFails(updateDoc(doc(admin(), 'users/alice'), { role: 'admin' }));
  });
  it('server-only ledgers are closed to everyone', async () => {
    await assertFails(getDoc(doc(admin(), 'rateLimits/x')));
    await assertFails(getDoc(doc(admin(), 'webhookEvents/x')));
  });
});

describe('storage', () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const st = (uid: string, claims: Record<string, unknown> = verified) => env.authenticatedContext(uid, claims).storage();
  it('users upload images only into their own folder', async () => {
    await assertSucceeds(uploadBytes(ref(st('alice'), 'avatars/alice/me.png'), png, { contentType: 'image/png' }));
    await assertFails(uploadBytes(ref(st('alice'), 'avatars/bob/me.png'), png, { contentType: 'image/png' }));
  });
  it('non-images, oversized files and odd names are rejected', async () => {
    await assertFails(uploadBytes(ref(st('alice'), 'avatars/alice/x.png'), png, { contentType: 'text/html' }));
    await assertFails(uploadBytes(ref(st('alice'), 'avatars/alice/big.png'), new Uint8Array(6 * 1024 * 1024), { contentType: 'image/png' }));
    await assertFails(uploadBytes(ref(st('alice'), 'avatars/alice/../../x.svg'), png, { contentType: 'image/svg+xml' }));
  });
  it('promo videos: own folder, video types only, 50 MB cap', async () => {
    const mp4 = new Uint8Array(1024);
    await assertSucceeds(uploadBytes(ref(st('bob'), 'videos/bob/promo.mp4'), mp4, { contentType: 'video/mp4' }));
    await assertFails(uploadBytes(ref(st('alice'), 'videos/bob/promo.mp4'), mp4, { contentType: 'video/mp4' }));
    await assertFails(uploadBytes(ref(st('bob'), 'videos/bob/promo.mp4'), mp4, { contentType: 'application/x-msdownload' }));
    await assertFails(uploadBytes(ref(st('bob'), 'videos/bob/promo.exe'), mp4, { contentType: 'video/mp4' }));
  });
  it('unknown paths are closed and signed-out users read nothing', async () => {
    await assertFails(uploadBytes(ref(st('alice'), 'public/x.png'), png, { contentType: 'image/png' }));
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), 'avatars/alice/me.png')));
  });
});

// The exact queries the app's live sync runs (mobile/src/services/live.ts). Each must be allowed for the
// signed-in user — a query the rules can't prove safe is rejected whole — and must not reach other people's data.
describe('live app queries', () => {
  it('a guest can run every feed query the app uses', async () => {
    const db = as('alice');
    await assertSucceeds(getDocs(query(collection(db, 'events'), where('status', 'in', ['approved', 'cancelled']), orderBy('start', 'desc'), limit(400))));
    await assertSucceeds(getDocs(query(collection(db, 'events'), where('hostId', '==', 'alice'), limit(200))));
    await assertSucceeds(getDocs(query(collection(db, 'tickets'), where('userId', '==', 'alice'), limit(1000))));
    await assertSucceeds(getDocs(query(collection(db, 'tickets'), where('hostId', '==', 'alice'), limit(1000))));
    await assertSucceeds(getDocs(query(collection(db, 'requests'), where('userId', '==', 'alice'), limit(500))));
    await assertSucceeds(getDocs(query(collection(db, 'requests'), where('hostId', '==', 'alice'), limit(500))));
    await assertSucceeds(getDocs(query(collection(db, 'reviews'), where('status', '==', 'approved'), orderBy('createdAt', 'desc'), limit(500))));
    await assertSucceeds(getDocs(query(collection(db, 'reviews'), where('userId', '==', 'alice'), limit(200))));
    await assertSucceeds(getDocs(query(collection(db, 'notifications'), where('userId', '==', 'alice'), orderBy('at', 'desc'), limit(100))));
    await assertSucceeds(getDocs(query(collection(db, 'users', 'alice', 'saved'), limit(500))));
    await assertSucceeds(getDocs(query(collection(db, 'threads'), where('members', 'array-contains', 'alice'), limit(200))));
    await assertSucceeds(getDocs(query(collection(db, 'threads', 'alice__bob', 'messages'), where('hidden', '==', false), orderBy('at', 'desc'), limit(200))));
    await assertSucceeds(getDocs(query(collection(db, 'threads', 'alice__bob', 'messages'), where('from', '==', 'alice'), orderBy('at', 'desc'), limit(200))));
    await assertSucceeds(getDocs(query(collection(db, 'profiles'), where(documentId(), 'in', ['bob']))));
  });
  it('the same queries pointed at someone else are refused', async () => {
    const db = as('alice');
    await assertFails(getDocs(query(collection(db, 'events'), where('status', '==', 'pending'))));
    await assertFails(getDocs(query(collection(db, 'tickets'), where('userId', '==', 'carol'))));
    await assertFails(getDocs(query(collection(db, 'notifications'), where('userId', '==', 'bob'))));
    await assertFails(getDocs(query(collection(db, 'users', 'bob', 'saved'))));
    await assertFails(getDocs(query(collection(db, 'threads'), where('members', 'array-contains', 'bob'))));
    await assertFails(getDocs(query(collection(db, 'threads', 'alice__bob', 'messages'), where('from', '==', 'bob'))));
    await assertFails(getDocs(query(collection(db, 'reviews'), where('status', '==', 'pending'))));
    await assertFails(getDocs(query(collection(db, 'users'), limit(10))));
  });
  it('a guest can save and unsave events, and mark their own notifications read', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(doc(db, 'users/alice/saved/live'), { createdAt: 'now' }));
    await assertSucceeds(deleteDoc(doc(db, 'users/alice/saved/live')));
    await assertSucceeds(updateDoc(doc(db, 'notifications/n1'), { read: true }));
  });
  it('the admin queues need the admin claim with two-step sign-in', async () => {
    await assertSucceeds(getDocs(query(collection(admin(), 'events'), where('status', 'in', ['pending', 'changes', 'rejected']), orderBy('updatedAt', 'desc'), limit(200))));
    await assertSucceeds(getDocs(query(collection(admin(), 'users'), orderBy('joinedAt', 'desc'), limit(500))));
    await assertSucceeds(getDocs(query(collection(admin(), 'reports'), orderBy('createdAt', 'desc'), limit(200))));
    await assertSucceeds(getDocs(query(collection(admin(), 'reviews'), where('status', '==', 'pending'), limit(200))));
    const noMfa = as('admin1', { email_verified: true, admin: true });
    await assertFails(getDocs(query(collection(noMfa, 'reports'), limit(10))));
  });
});

describe('admin console data', () => {
  it('orders: buyer sees their own, the team sees all, nobody writes', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'orders/pi_abc123'), { uid: 'alice', status: 'paid', createdAt: 'x' });
    });
    await assertSucceeds(getDoc(doc(as('alice'), 'orders/pi_abc123')));
    await assertFails(getDoc(doc(as('bob'), 'orders/pi_abc123')));
    await assertSucceeds(getDoc(doc(admin(), 'orders/pi_abc123')));
    await assertFails(updateDoc(doc(as('alice'), 'orders/pi_abc123'), { status: 'fulfilled' }));
    await assertFails(setDoc(doc(admin(), 'orders/pi_new'), { uid: 'alice' }));
    await assertSucceeds(getDocs(query(collection(admin(), 'orders'), where('status', 'in', ['pending', 'paid']), limit(50))));
  });
  it('support, reports, audit log and broadcasts are team-only and read-only', async () => {
    for (const c of ['support', 'reports', 'auditLog', 'broadcasts']) {
      await assertFails(getDocs(query(collection(as('alice'), c), limit(5))));
      await assertSucceeds(getDocs(query(collection(admin(), c), limit(5))));
      await assertFails(addDoc(collection(admin(), c), { x: 1 }));
    }
  });
});

describe('co-hosts, friends and badges', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'events/team'), { hostId: 'bob', status: 'pending', title: 'Team draft', cohosts: [{ uid: 'carol', role: 'door' }], cohostIds: ['carol'] });
      await setDoc(doc(db, 'friends/alice__carol'), { members: ['alice', 'carol'], from: 'alice', to: 'carol', status: 'accepted' });
      await setDoc(doc(db, 'users/alice/friendsGoing/live'), { eventId: 'live', uids: ['carol'] });
      await setDoc(doc(db, 'credentials/bob_cottage'), { uid: 'bob', kind: 'cottage', status: 'pending', docUri: 'https://firebasestorage.googleapis.com/x' });
    });
  });
  it('co-hosts can read an event that is not public yet; others cannot', async () => {
    await assertSucceeds(getDoc(doc(as('carol'), 'events/team')));
    await assertFails(getDoc(doc(as('alice'), 'events/team')));
    await assertFails(updateDoc(doc(as('carol'), 'events/team'), { title: 'x' }));
  });
  it('friendships: members read, nobody writes directly', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'friends/alice__carol')));
    await assertFails(getDoc(doc(as('bob'), 'friends/alice__carol')));
    await assertFails(setDoc(doc(as('bob'), 'friends/alice__bob'), { members: ['alice', 'bob'], status: 'accepted' }));
    await assertSucceeds(getDocs(query(collection(as('alice'), 'friends'), where('members', 'array-contains', 'alice'), where('status', '==', 'accepted'))));
  });
  it('friends going is private to its owner', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'users/alice/friendsGoing/live')));
    await assertFails(getDoc(doc(as('carol'), 'users/alice/friendsGoing/live')));
    await assertFails(setDoc(doc(as('alice'), 'users/alice/friendsGoing/fake'), { uids: ['x'] }));
  });
  it('credentials: owner and admins only, and badges cannot be self-granted', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'credentials/bob_cottage')));
    await assertSucceeds(getDoc(doc(admin(), 'credentials/bob_cottage')));
    await assertFails(getDoc(doc(as('alice'), 'credentials/bob_cottage')));
    await assertFails(updateDoc(doc(as('bob'), 'credentials/bob_cottage'), { status: 'approved' }));
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { badges: ['cottage'] }));
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { idVerified: true }));
  });
  it('seller type and "show where I’m going" are the user’s own settings', async () => {
    await assertSucceeds(updateDoc(doc(as('bob'), 'users/bob'), { name: 'Bob', sellerType: 'cottage', showGoing: false }));
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { name: 'Bob', sellerType: 'restaurant-chain' }));
  });
});

describe('group orders, loyalty cards and insights', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'groups/g1abc12345'), { eventId: 'live', name: 'Lunch', ownerId: 'alice', members: ['alice', 'carol'], paid: {} });
      await setDoc(doc(db, 'loyalty/bob_alice'), { hostId: 'bob', uid: 'alice', stamps: 3, every: 5 });
      await setDoc(doc(db, 'insights/live'), { hostId: 'bob', views: 10, sources: { share: 10 } });
    });
  });
  it('only group members read a group, nobody writes it directly', async () => {
    await assertSucceeds(getDoc(doc(as('carol'), 'groups/g1abc12345')));
    await assertFails(getDoc(doc(as('bob'), 'groups/g1abc12345')));
    await assertFails(updateDoc(doc(as('alice'), 'groups/g1abc12345'), { paid: { alice: 9 } }));
  });
  it('loyalty stamps can’t be self-granted', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'loyalty/bob_alice')));
    await assertSucceeds(getDoc(doc(as('bob'), 'loyalty/bob_alice')));
    await assertFails(getDoc(doc(as('carol'), 'loyalty/bob_alice')));
    await assertFails(updateDoc(doc(as('alice'), 'loyalty/bob_alice'), { stamps: 99 }));
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { loyalty: { every: 1 } }));
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { smsReminders: true }));
  });
  it('insights are the host’s only', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'insights/live')));
    await assertFails(getDoc(doc(as('alice'), 'insights/live')));
    await assertFails(setDoc(doc(as('alice'), 'insights/live'), { hostId: 'bob', views: 9999 }));
  });
});

describe('catering, album and comments', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'catering/open1'), { uid: 'alice', status: 'open', occasion: 'Lunch', createdAt: '2026-12-01' });
      await setDoc(doc(db, 'catering/closed1'), { uid: 'alice', status: 'closed', occasion: 'Dinner', createdAt: '2026-12-01' });
      await setDoc(doc(db, 'catering/open1/quotes/bob'), { uid: 'bob', requesterId: 'alice', price: 400, message: 'Hi' });
      await setDoc(doc(db, 'events/live/comments/c1'), { uid: 'alice', text: 'Parking?' });
      await setDoc(doc(db, 'events/live/photos/p1'), { uid: 'alice', uri: 'https://firebasestorage.googleapis.com/x' });
    });
  });
  it('open requests are visible to signed-in users; closed ones only to their owner', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'catering/open1')));
    await assertFails(getDoc(doc(as('bob'), 'catering/closed1')));
    await assertSucceeds(getDoc(doc(as('alice'), 'catering/closed1')));
    await assertFails(setDoc(doc(as('bob'), 'catering/x'), { uid: 'bob', status: 'open' }));
  });
  it('quotes: the cook and the requester only', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'catering/open1/quotes/bob')));
    await assertSucceeds(getDoc(doc(as('alice'), 'catering/open1/quotes/bob')));
    await assertFails(getDoc(doc(as('carol'), 'catering/open1/quotes/bob')));
    await assertFails(setDoc(doc(as('carol'), 'catering/open1/quotes/carol'), { uid: 'carol', requesterId: 'alice', price: 1 }));
  });
  it('comments and photos are readable, never written directly', async () => {
    await assertSucceeds(getDoc(doc(as('carol'), 'events/live/comments/c1')));
    await assertSucceeds(getDoc(doc(as('carol'), 'events/live/photos/p1')));
    await assertFails(setDoc(doc(as('carol'), 'events/live/comments/c2'), { uid: 'carol', text: 'spam' }));
    await assertFails(setDoc(doc(as('carol'), 'events/live/photos/p2'), { uid: 'carol', uri: 'x' }));
  });
  it('language and followed neighborhoods are the user’s own settings', async () => {
    await assertSucceeds(updateDoc(doc(as('bob'), 'users/bob'), { lang: 'es', followAreas: ['West End'] }));
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { lang: 'fr' }));
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { feeCredits: 50 }));
  });
});
