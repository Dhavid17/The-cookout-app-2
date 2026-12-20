/**
 * Live mode: keeps the app store in step with Firestore.
 *
 * Screens keep reading the same store they use in demo mode; here the store is filled from real-time
 * listeners instead of seed data. Every query is scoped to what the security rules let this user read
 * (their own tickets, notifications, threads and requests; public events and approved reviews; admin
 * queues only for admins), so a query can never ask for someone else's data.
 */
import {
  collection, collectionGroup, doc, documentId, getDoc, getDocs, limit, onSnapshot, orderBy, query, where,
  type DocumentData, type Query, type QueryConstraint, type Unsubscribe,
} from 'firebase/firestore';
import { fb } from './firebase';
import { useApp } from '@/store/app';
import { useMore } from '@/store/more';
import { useCommunity } from '@/store/community';
import type { AppNotification, Booking, CateringRequest, CookoutEvent, Credential, JoinRequest, Message, ProProfile, ProReview, Report, Review, Thread, Ticket, User, VolunteerApp } from '@/data/types';

const undef = <T extends Record<string, unknown>>(o: T): T => {
  // Firestore stores "no value" as null; the app's types use undefined.
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) out[k] = v === null ? undefined : v;
  return out as T;
};

export const toEvent = (id: string, d: DocumentData): CookoutEvent => undef({
  id, hostId: d.hostId, title: d.title ?? 'Untitled', tagline: d.tagline || undefined, category: d.category ?? 'Food',
  start: d.start, end: d.end, venue: d.venue ?? { name: '', address: '', lat: 0, lng: 0 }, description: d.description ?? '',
  capacity: d.capacity ?? 0, items: d.items ?? [], isFree: !!d.isFree, isPrivate: !!d.isPrivate, donations: !!d.donations,
  status: d.status, adminNote: d.adminNote, flyer: d.flyer ?? { palette: 0, motif: 'sun' }, coverUri: d.coverUri, videoUri: d.videoUri,
  featuredUntil: d.featuredUntil, featuredFrom: d.featuredFrom ?? undefined, truck: d.truck, volunteerRoles: d.volunteerRoles ?? [], rsvps: d.rsvps ?? [],
  pickupSlots: d.pickupSlots ?? [], waitlistCount: d.waitlistCount ?? 0, waitlist: [], team: d.team ?? [], cohosts: d.cohosts ?? [], area: d.area ?? undefined, lastCall: d.lastCall ?? null, swapsOpen: d.swapsOpen ?? 0, seriesId: d.seriesId, createdAt: d.createdAt ?? '', updatedAt: d.updatedAt ?? '',
});

export const toPro = (id: string, d: DocumentData): ProProfile => undef({
  id, businessName: d.businessName ?? '', category: d.category ?? 'Event planner', tagline: d.tagline ?? '', bio: d.bio ?? '', area: d.area ?? '',
  priceFrom: d.priceFrom ?? 0, priceUnit: d.priceUnit ?? 'event', yearsExperience: d.yearsExperience ?? 0, photos: d.photos ?? [], instagram: d.instagram,
  website: d.website, listed: !!d.listed, rating: d.rating ?? 0, reviewCount: d.reviewCount ?? 0, bookingsDone: d.bookingsDone ?? 0,
  createdAt: d.createdAt ?? '', updatedAt: d.updatedAt ?? '',
});

const toTicket = (id: string, d: DocumentData): Ticket => undef({
  id, code: d.code, eventId: d.eventId, userId: d.userId, kind: d.kind, lines: d.lines ?? [], subtotal: d.subtotal ?? 0, fee: d.fee ?? 0,
  total: d.total ?? 0, createdAt: d.createdAt, checkedInAt: d.checkedInAt, slotId: d.slotId, slotStart: d.slotStart, refundedAt: d.refundedAt,
  swap: d.swap?.status === 'open' ? { status: 'open', at: d.swap.at } : null, groupId: d.groupId ?? null, reward: d.reward ?? 0, prepStatus: d.prepStatus,
});

/** A public profile (no email, plan or Stripe status) shaped as a User so screens can show names and avatars. */
const fromProfile = (id: string, d: DocumentData): User => ({
  id, name: d.name || 'Cookout member', email: '', avatarUri: d.avatarUri ?? undefined, bio: d.bio || undefined, role: d.isHost ? 'host' : 'guest',
  interests: [], area: d.area ?? '', notif: { messages: true, eventChanges: true, nearby: true, requests: true }, plan: 'free',
  hostType: d.hostType ?? 'individual', groupName: d.groupName ?? undefined, stripeConnected: false, blocked: [], joinedAt: d.joinedAt ?? '',
  hostRating: d.hostRating ?? undefined, hostReviewCount: d.hostReviewCount ?? 0,
  idVerified: d.idVerified === true, badges: d.badges ?? [], sellerType: d.sellerType ?? undefined, loyalty: d.loyalty ?? null,
});

export const toMe = (id: string, d: DocumentData): User => undef({
  id, name: d.name ?? '', email: d.email ?? '', avatarUri: d.avatarUri, bio: d.bio, role: d.role ?? 'guest', interests: d.interests ?? [],
  area: d.area ?? '', notif: d.notif ?? { messages: true, eventChanges: true, nearby: true, requests: true }, plan: d.plan ?? 'free',
  trialEndsAt: d.trialEndsAt, usedTrial: d.usedTrial, hostType: d.hostType ?? 'individual', groupName: d.groupName,
  stripeConnected: !!d.stripeConnected, blocked: d.blocked ?? [], suspended: d.suspended, following: d.following ?? [], joinedAt: d.joinedAt ?? '',
  hostRating: d.hostRating, hostReviewCount: d.hostReviewCount, volunteerProfile: d.volunteerProfile,
  idVerified: d.idVerified === true, badges: d.badges ?? [], sellerType: d.sellerType, showGoing: d.showGoing,
  loyalty: d.loyalty ?? null, smsReminders: d.smsReminders === true, smsChannel: d.smsChannel, phoneLast4: d.phoneLast4,
  feeCredits: d.feeCredits ?? 0, referrals: d.referrals ?? 0, referredBy: d.referredBy, followAreas: d.followAreas ?? [], lang: d.lang,
});

// ---- merging several listeners into one list ----
type Bucket<T> = Map<string, Map<string, T>>;
function merged<T extends { id: string }>(bucket: Bucket<T>): T[] {
  const all = new Map<string, T>();
  for (const m of bucket.values()) for (const [k, v] of m) all.set(k, v);
  return [...all.values()];
}

let stops: Unsubscribe[] = [];
let threadStops = new Map<string, Unsubscribe[]>();
let currentUid: string | null = null;
const wantedProfiles = new Set<string>();
let profileTimer: ReturnType<typeof setTimeout> | null = null;

/** Fetch public profiles for any user ids the screens will need to name (hosts, guests, chat partners). */
function needProfiles(ids: Iterable<string>) {
  const have = new Set(useApp.getState().users.map((u) => u.id));
  for (const id of ids) if (id && !have.has(id)) wantedProfiles.add(id);
  if (!wantedProfiles.size || profileTimer) return;
  profileTimer = setTimeout(async () => {
    profileTimer = null;
    const ids = [...wantedProfiles]; wantedProfiles.clear();
    const { db } = fb();
    for (let i = 0; i < ids.length; i += 30) {
      try {
        const snap = await getDocs(query(collection(db, 'profiles'), where(documentId(), 'in', ids.slice(i, i + 30))));
        const found = snap.docs.map((d) => fromProfile(d.id, d.data()));
        useApp.setState((s) => {
          const map = new Map(s.users.map((u) => [u.id, u]));
          for (const p of found) if (!map.has(p.id) || p.id !== s.meId) map.set(p.id, { ...map.get(p.id), ...p, ...(p.id === s.meId ? map.get(p.id) : {}) });
          return { users: [...map.values()] };
        });
      } catch { /* offline: names fill in on the next snapshot */ }
    }
  }, 60);
}

function listen(q: Query<DocumentData>, onDocs: (docs: { id: string; data: DocumentData }[]) => void) {
  stops.push(onSnapshot(q, (snap) => onDocs(snap.docs.map((d) => ({ id: d.id, data: d.data() as DocumentData }))), () => { /* permission or network error: keep last data */ }));
}

/** The private venue (exact address) of events this user hosts or was accepted to. */
async function fillSecureVenue(eventId: string) {
  try {
    const v = await getDoc(doc(fb().db, 'events', eventId, 'secure', 'venue'));
    if (!v.exists()) return;
    const venue = v.data() as CookoutEvent['venue'];
    useApp.setState((s) => ({ events: s.events.map((e) => (e.id === eventId ? { ...e, venue } : e)) }));
  } catch { /* not allowed (yet) */ }
}

export function startLiveSync(uid: string) {
  if (currentUid === uid) return;
  stopLiveSync();
  currentUid = uid;
  const { db } = fb();
  const setS = useApp.setState;

  // Me (private profile, server-managed role/plan/follows).
  stops.push(onSnapshot(doc(db, 'users', uid), (s) => {
    if (!s.exists()) return;
    const me = toMe(uid, s.data());
    setS((st) => ({ users: [...st.users.filter((u) => u.id !== uid), me], hostOnboarded: { ...st.hostOnboarded, [uid]: me.role !== 'guest' || !!st.hostOnboarded[uid] } }));
    if (me.role === 'admin') startAdmin(uid);
  }));

  // Events: public feed + my own (drafts, pending, rejected).
  const events: Bucket<CookoutEvent> = new Map();
  const myWaitlist = new Set<string>();
  const pushEvents = () => {
    const list = merged(events).map((e) => ({ ...e, waitlist: myWaitlist.has(e.id) ? [uid] : [] }));
    setS((s) => {
      // Keep an exact private address we already fetched.
      const prev = new Map(s.events.map((e) => [e.id, e]));
      return { events: list.map((e) => (e.isPrivate && prev.get(e.id)?.venue.address && prev.get(e.id)!.venue.address !== e.venue.address && !prev.get(e.id)!.venue.address.startsWith('Shared once') ? { ...e, venue: prev.get(e.id)!.venue } : e)) };
    });
    needProfiles(list.map((e) => e.hostId));
  };
  const evListen = (key: string, ...c: QueryConstraint[]) => listen(query(collection(db, 'events'), ...c), (docs) => {
    events.set(key, new Map(docs.map((d) => [d.id, toEvent(d.id, d.data)])));
    pushEvents();
  });
  evListen('public', where('status', 'in', ['approved', 'cancelled']), orderBy('start', 'desc'), limit(400));
  evListen('mine', where('hostId', '==', uid), limit(200));
  // Catering: open requests to quote on, and my own requests.
  const putCatering = (docs: { id: string; data: DocumentData }[]) => useCommunity.setState((m) => {
    const byId = new Map(m.catering.map((x) => [x.id, x]));
    docs.forEach((d) => byId.set(d.id, { id: d.id, ...(d.data as Omit<CateringRequest, 'id'>) }));
    return { catering: [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
  });
  listen(query(collection(db, 'catering'), where('status', '==', 'open'), orderBy('createdAt', 'desc'), limit(100)), putCatering);
  listen(query(collection(db, 'catering'), where('uid', '==', uid), limit(50)), putCatering);

  // Events I help run as a co-host or at the door.
  evListen('team', where('cohostIds', 'array-contains', uid), limit(100));

  // Friends, where they're going, and my own badge paperwork.
  listen(query(collection(db, 'friends'), where('members', 'array-contains', uid), limit(1000)), (docs) => {
    useMore.setState({ friends: docs.map((d) => ({ id: d.id, members: d.data.members, from: d.data.from, to: d.data.to, status: d.data.status, createdAt: d.data.createdAt ?? '' })) });
    needProfiles(docs.flatMap((d) => d.data.members as string[]));
  });
  listen(query(collection(db, 'users', uid, 'friendsGoing'), limit(500)), (docs) => {
    useMore.setState({ friendsGoing: Object.fromEntries(docs.map((d) => [d.id, (d.data.uids ?? []) as string[]])) });
    needProfiles(docs.flatMap((d) => (d.data.uids ?? []) as string[]));
  });
  listen(query(collection(db, 'groups'), where('members', 'array-contains', uid), limit(100)), (docs) => {
    useMore.setState({ groups: docs.map((d) => ({ id: d.id, eventId: d.data.eventId, name: d.data.name, ownerId: d.data.ownerId, members: d.data.members ?? [], paid: d.data.paid ?? {}, createdAt: d.data.createdAt ?? '' })) });
    needProfiles(docs.flatMap((d) => (d.data.members ?? []) as string[]));
  });
  listen(query(collection(db, 'loyalty'), where('uid', '==', uid), limit(200)), (docs) => {
    useMore.setState({ loyalty: docs.map((d) => ({ hostId: d.data.hostId, uid: d.data.uid, stamps: d.data.stamps ?? 0, every: d.data.every ?? 0 })) });
  });
  listen(query(collection(db, 'credentials'), where('uid', '==', uid), limit(10)), (docs) => {
    useMore.setState((m) => ({ credentials: [...m.credentials.filter((c) => c.uid !== uid), ...docs.map((d) => d.data as Credential)] }));
  });
  listen(query(collection(db, 'events'), where('hostId', '==', uid), where('isPrivate', '==', true)), (docs) => docs.forEach((d) => fillSecureVenue(d.id)));
  listen(query(collectionGroup(db, 'waitlist'), where('uid', '==', uid)), (docs) => {
    myWaitlist.clear();
    docs.forEach((d) => { const eid = (d.data.eventId as string) ?? ''; if (eid) myWaitlist.add(eid); });
    pushEvents();
  });

  // Tickets: mine as a guest + sold for my events as a host.
  const tickets: Bucket<Ticket> = new Map();
  const tkListen = (key: string, field: 'userId' | 'hostId') => listen(query(collection(db, 'tickets'), where(field, '==', uid), limit(1000)), (docs) => {
    tickets.set(key, new Map(docs.map((d) => [d.id, toTicket(d.id, d.data)])));
    const list = merged(tickets).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    setS({ tickets: list });
    needProfiles(list.map((t) => t.userId));
    // Tickets can point at events that ended long ago; load those so the ticket screen can show them.
    const known = new Set(useApp.getState().events.map((e) => e.id));
    list.filter((t) => !known.has(t.eventId)).slice(0, 30).forEach(async (t) => {
      try {
        const e = await getDoc(doc(db, 'events', t.eventId));
        if (e.exists()) { events.set(`t:${e.id}`, new Map([[e.id, toEvent(e.id, e.data())]])); pushEvents(); }
      } catch { /* not readable */ }
    });
  });
  tkListen('guest', 'userId');
  tkListen('host', 'hostId');

  // Join requests for private events (mine and for events I host).
  const reqs: Bucket<JoinRequest> = new Map();
  const rqListen = (key: string, field: 'userId' | 'hostId') => listen(query(collection(db, 'requests'), where(field, '==', uid), limit(500)), (docs) => {
    reqs.set(key, new Map(docs.map((d) => [d.id, undef({ id: d.id, eventId: d.data.eventId, userId: d.data.userId, note: d.data.note ?? '', status: d.data.status, createdAt: d.data.createdAt }) as JoinRequest])));
    const list = merged(reqs);
    setS({ requests: list });
    needProfiles(list.map((r) => r.userId));
    list.filter((r) => r.userId === uid && r.status === 'accepted').forEach((r) => fillSecureVenue(r.eventId));
  });
  rqListen('mine', 'userId');
  rqListen('host', 'hostId');

  // Volunteer applications: mine, and the ones for events I host.
  const vapps: Bucket<VolunteerApp> = new Map();
  const vaListen = (key: string, field: 'userId' | 'hostId') => listen(query(collection(db, 'volunteerApps'), where(field, '==', uid), limit(1000)), (docs) => {
    vapps.set(key, new Map(docs.map((d) => [d.id, undef({ id: d.id, eventId: d.data.eventId, hostId: d.data.hostId, roleId: d.data.roleId, userId: d.data.userId, status: d.data.status, form: d.data.form, createdAt: d.data.createdAt ?? '', decidedAt: d.data.decidedAt }) as VolunteerApp])));
    const list = merged(vapps);
    setS({ volunteerApps: list });
    needProfiles(list.map((a) => a.userId));
  });
  vaListen('mine', 'userId');
  vaListen('host', 'hostId');

  // Professionals: every listed business, plus my own (even unlisted).
  const pros: Bucket<ProProfile> = new Map();
  const pushPros = () => { const list = merged(pros); setS({ pros: list }); needProfiles(list.map((p) => p.id)); };
  listen(query(collection(db, 'pros'), where('listed', '==', true), limit(500)), (docs) => { pros.set('listed', new Map(docs.map((d) => [d.id, toPro(d.id, d.data)]))); pushPros(); });
  stops.push(onSnapshot(doc(db, 'pros', uid), (s) => { pros.set('me', s.exists() ? new Map([[uid, toPro(uid, s.data())]]) : new Map()); pushPros(); }, () => undefined));
  listen(query(collection(db, 'proReviews'), orderBy('createdAt', 'desc'), limit(500)), (docs) => {
    setS({ proReviews: docs.map((d) => undef({ id: d.id, proId: d.data.proId, hostId: d.data.hostId, rating: d.data.rating, text: d.data.text, eventTitle: d.data.eventTitle ?? '', createdAt: d.data.createdAt ?? '' }) as ProReview) });
    needProfiles(docs.map((d) => d.data.hostId as string));
  });

  // Bookings: ones I sent as a host and ones I received as a pro.
  const books: Bucket<Booking> = new Map();
  const bkListen = (key: string, field: 'hostId' | 'proId') => listen(query(collection(db, 'bookings'), where(field, '==', uid), limit(500)), (docs) => {
    books.set(key, new Map(docs.map((d) => [d.id, undef({ id: d.id, eventId: d.data.eventId, hostId: d.data.hostId, proId: d.data.proId, note: d.data.note ?? '', budget: d.data.budget, status: d.data.status, createdAt: d.data.createdAt ?? '', decidedAt: d.data.decidedAt, review: d.data.review }) as Booking])));
    const list = merged(books);
    setS({ bookings: list });
    needProfiles(list.flatMap((b) => [b.hostId, b.proId]));
    // A pro needs the events they're asked to work, even private ones they can't list.
    const known = new Set(useApp.getState().events.map((e) => e.id));
    list.filter((b) => !known.has(b.eventId)).slice(0, 30).forEach(async (b) => {
      try {
        const e = await getDoc(doc(db, 'events', b.eventId));
        if (e.exists()) { events.set(`b:${e.id}`, new Map([[e.id, toEvent(e.id, e.data())]])); pushEvents(); }
      } catch { /* not readable */ }
    });
  });
  bkListen('host', 'hostId');
  bkListen('pro', 'proId');

  // Reviews: approved (public) + my own (any status).
  const reviews: Bucket<Review> = new Map();
  const toReview = (id: string, d: DocumentData) => undef({ id, eventId: d.eventId, hostId: d.hostId, userId: d.userId, rating: d.rating, text: d.text, status: d.status, createdAt: d.createdAt }) as Review;
  const rvListen = (key: string, ...c: QueryConstraint[]) => listen(query(collection(db, 'reviews'), ...c), (docs) => {
    reviews.set(key, new Map(docs.map((d) => [d.id, toReview(d.id, d.data)])));
    const list = merged(reviews);
    setS({ reviews: list });
    needProfiles(list.map((r) => r.userId));
  });
  rvListen('approved', where('status', '==', 'approved'), orderBy('createdAt', 'desc'), limit(500));
  rvListen('mine', where('userId', '==', uid), limit(200));

  // Notifications (own inbox).
  listen(query(collection(db, 'notifications'), where('userId', '==', uid), orderBy('at', 'desc'), limit(100)), (docs) => {
    setS({ notifications: docs.map((d) => undef({ id: d.id, userId: uid, type: d.data.type, title: d.data.title, body: d.data.body, at: d.data.at, read: !!d.data.read, href: d.data.href }) as AppNotification) });
  });

  // Saved events.
  listen(query(collection(db, 'users', uid, 'saved'), limit(500)), (docs) => {
    setS((s) => ({ saved: { ...s.saved, [uid]: docs.map((d) => d.id) } }));
  });

  // Conversations: thread list + messages of each thread.
  listen(query(collection(db, 'threads'), where('members', 'array-contains', uid), limit(200)), (docs) => {
    const ids = new Set(docs.map((d) => d.id));
    for (const [id, st] of threadStops) if (!ids.has(id)) { st.forEach((f) => f()); threadStops.delete(id); }
    setS((s) => {
      const prev = new Map(s.threads.map((t) => [t.id, t]));
      return { threads: docs.map((d) => ({ id: d.id, members: d.data.members as [string, string], readBy: d.data.readBy ?? {}, messages: prev.get(d.id)?.messages ?? [] })) };
    });
    needProfiles(docs.flatMap((d) => d.data.members as string[]));
    for (const d of docs) if (!threadStops.has(d.id)) watchThread(d.id, uid);
  });
}

/** Messages of one thread. Two queries because hidden messages (from someone the reader blocked) are only
 *  readable by their sender — a query must match the rules exactly. */
function watchThread(threadId: string, uid: string) {
  const { db } = fb();
  const parts = new Map<string, Message[]>();
  const push = () => {
    const all = new Map<string, Message>();
    for (const l of parts.values()) for (const m of l) all.set(m.id, m);
    const messages = [...all.values()].sort((a, b) => +new Date(a.at) - +new Date(b.at));
    useApp.setState((s) => ({ threads: s.threads.map((t) => (t.id === threadId ? { ...t, messages } : t)) }));
  };
  const one = (key: string, ...c: QueryConstraint[]) => onSnapshot(query(collection(db, 'threads', threadId, 'messages'), ...c, orderBy('at', 'desc'), limit(200)), (snap) => {
    parts.set(key, snap.docs.map((d) => ({ id: d.id, from: d.get('from'), text: d.get('text'), at: d.get('at') })));
    push();
  }, () => {});
  threadStops.set(threadId, [one('visible', where('hidden', '==', false)), one('mine', where('from', '==', uid))]);
}

let adminOn = false;
function startAdmin(uid: string) {
  if (adminOn || currentUid !== uid) return;
  adminOn = true;
  const { db } = fb();
  const setS = useApp.setState;
  // Review queue, every account, reports and reviews waiting for moderation.
  listen(query(collection(db, 'events'), where('status', 'in', ['pending', 'changes', 'rejected']), orderBy('updatedAt', 'desc'), limit(200)), (docs) => {
    setS((s) => {
      const map = new Map(s.events.map((e) => [e.id, e]));
      for (const d of docs) map.set(d.id, toEvent(d.id, d.data));
      return { events: [...map.values()] };
    });
    needProfiles(docs.map((d) => d.data.hostId as string));
  });
  listen(query(collection(db, 'users'), orderBy('joinedAt', 'desc'), limit(500)), (docs) => {
    setS((s) => {
      const map = new Map(s.users.map((u) => [u.id, u]));
      for (const d of docs) if (d.id !== uid) map.set(d.id, toMe(d.id, d.data));
      return { users: [...map.values()] };
    });
  });
  listen(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(200)), (docs) => {
    setS({ reports: docs.map((d) => undef({ id: d.id, reporterId: d.data.reporterId, targetType: d.data.targetType, targetId: d.data.targetId, reason: d.data.reason, details: d.data.details, status: d.data.status, createdAt: d.data.createdAt }) as Report) });
  });
  listen(query(collection(db, 'credentials'), where('status', '==', 'pending'), limit(200)), (docs) => {
    useMore.setState((m) => ({ credentials: [...m.credentials.filter((c) => c.status !== 'pending' || c.uid === uid), ...docs.map((d) => d.data as Credential).filter((c) => c.uid !== uid)] }));
    needProfiles(docs.map((d) => d.data.uid as string));
  });
  listen(query(collection(db, 'reviews'), where('status', '==', 'pending'), limit(200)), (docs) => {
    setS((s) => {
      const map = new Map(s.reviews.map((r) => [r.id, r]));
      for (const d of docs) map.set(d.id, undef({ id: d.id, eventId: d.data.eventId, hostId: d.data.hostId, userId: d.data.userId, rating: d.data.rating, text: d.data.text, status: d.data.status, createdAt: d.data.createdAt }) as Review);
      return { reviews: [...map.values()] };
    });
  });
}

export function stopLiveSync() {
  stops.forEach((f) => f());
  for (const st of threadStops.values()) st.forEach((f) => f());
  stops = [];
  threadStops = new Map();
  currentUid = null;
  adminOn = false;
  wantedProfiles.clear();
}

/** Same id the server uses (functions/src/callable/social.ts), so a chat can open before the server answers. */
export const threadIdFor = (a: string, b: string) => [a, b].sort().join('__');

export type { Thread };
