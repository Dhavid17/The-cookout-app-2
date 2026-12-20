/**
 * App state. Every action here maps 1:1 to a backend call (Firebase Auth / Firestore / Cloud Functions + Stripe).
 * In this build the data lives on-device (persisted) so the whole product can be run and reviewed end to end
 * without credentials. Swap the bodies of these actions for `src/services/api.ts` calls when the backend is wired.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDays } from 'date-fns';
import { createWithEqualityFn } from 'zustand/traditional';
import { shallow } from 'zustand/shallow';
import { createJSONStorage, persist } from 'zustand/middleware';
import { SERVICE_FEE, lastCallPct, ticketCode, uid } from '@/lib/format';
import * as seed from '@/data/seed';
import { boostWindow } from '@/lib/boost';
import { LIVE } from '@/services/config';
import { remote, run } from '@/services/remote';
import { cancelAllReminders, cancelEventReminders, disablePushForAccount, localAlert, scheduleEventReminders } from '@/services/notifications';
import type {
  AppNotification, Booking, CookoutEvent, JoinRequest, NotifType, Plan, ProProfile, ProReview, Report, Review, SupportTicket, Thread, Ticket, TruckLocation, User,
  VolunteerApp, VolunteerProfile, VolunteerRole,
} from '@/data/types';

export type ProInput = Omit<ProProfile, 'id' | 'rating' | 'reviewCount' | 'bookingsDone' | 'createdAt' | 'updatedAt'>;

type Result = { ok: true } | { ok: false; error: string };
type ThemePref = 'system' | 'light' | 'dark';

export type ProfileInput = { name: string; area: string; interests: string[]; avatarUri?: string; notif: User['notif'] };
export type HostAnswers = { who: User['hostType']; groupName?: string; what: CookoutEvent['category']; pay: 'free' | 'plates' | 'tickets' | 'donations'; when: string };

type State = {
  // session & onboarding
  meId: string | null;
  seenIntro: boolean;
  profileDone: Record<string, boolean>;
  tourDone: Record<string, boolean>;
  hostOnboarded: Record<string, boolean>;
  themePref: ThemePref;
  saved: Record<string, string[]>;
  // data
  users: User[];
  events: CookoutEvent[];
  tickets: Ticket[];
  requests: JoinRequest[];
  reviews: Review[];
  threads: Thread[];
  notifications: AppNotification[];
  reports: Report[];
  support: SupportTicket[];
  volunteerApps: VolunteerApp[];
  pros: ProProfile[];
  proReviews: ProReview[];
  bookings: Booking[];
  toast: { text: string; kind: 'ok' | 'error'; at: number } | null;
};

type Actions = {
  completeIntro: () => void;
  showToast: (text: string, kind?: 'ok' | 'error') => void;
  signIn: (email: string, password: string) => Result;
  signUp: (name: string, email: string, password: string) => Result;
  /** Demo builds only: create and "email" a 6-digit code (shown as a notification, since there's no mail server). */
  sendDemoCode: () => string | null;
  verifyDemoCode: (code: string) => Result;
  signInWithProvider: (provider: 'google' | 'apple', account?: { name: string; email: string }) => Result;
  resetPassword: (email: string) => Result;
  signOut: () => void;
  completeProfile: (p: ProfileInput) => void;
  setTourDone: (key: string, done: boolean) => void;
  setTheme: (t: ThemePref) => void;
  updateMe: (patch: Partial<User>) => void;
  deleteAccount: () => void;

  toggleSave: (eventId: string) => void;
  purchase: (eventId: string, lines: { itemId: string; qty: number }[], donation?: number, slotId?: string, opts?: { useReward?: boolean; groupId?: string }) => Ticket | null;
  toggleFollow: (hostId: string) => void;
  toggleWaitlist: (eventId: string) => void;
  restock: (eventId: string, itemId: string, add: number) => void;
  toggleRsvp: (eventId: string) => void;
  requestJoin: (eventId: string, note: string) => void;
  respondRequest: (id: string, accept: boolean) => void;
  checkIn: (eventId: string, code: string) => Promise<{ status: 'ok' | 'already' | 'wrong-event' | 'not-found' | 'refunded' | 'error'; ticket?: Ticket; name?: string }>;

  addReview: (eventId: string, rating: number, text: string) => void;
  moderateReview: (id: string, approve: boolean) => void;

  openThread: (otherId: string) => string;
  sendMessage: (threadId: string, text: string) => void;
  markThreadRead: (threadId: string) => void;
  markNotifRead: (id?: string) => void;

  toggleBlock: (userId: string) => void;
  report: (r: Omit<Report, 'id' | 'status' | 'createdAt' | 'reporterId'>) => void;
  resolveReport: (id: string, status: Report['status']) => void;
  submitSupport: (subject: string, body: string) => void;

  becomeHost: (a: HostAnswers) => Promise<string | null>;
  startTrial: () => void;
  setPlan: (plan: Plan) => void;
  checkTrial: () => void;
  connectStripe: () => void;
  saveEvent: (e: Partial<CookoutEvent> & { id?: string }, submit: boolean, onProgress?: (label: string, pct: number) => void) => Promise<string | null>;
  cancelEvent: (id: string) => void;
  promote: (eventId: string, days: number) => void;
  setTruck: (eventId: string, loc: TruckLocation | null) => void;
  addVolunteerRole: (eventId: string, r: Omit<VolunteerRole, 'id' | 'takenBy'>) => void;
  removeVolunteerRole: (eventId: string, roleId: string) => void;
  applyVolunteer: (eventId: string, roleId: string, form: VolunteerProfile) => Promise<boolean>;
  respondVolunteer: (appId: string, accept: boolean) => void;
  withdrawVolunteer: (eventId: string) => void;

  saveProProfile: (p: ProInput) => Promise<boolean>;
  requestBooking: (eventId: string, proId: string, note: string, budget?: number) => Promise<boolean>;
  respondBooking: (bookingId: string, accept: boolean) => void;
  cancelBooking: (bookingId: string) => void;
  reviewBooking: (bookingId: string, rating: number, text: string) => void;

  reviewEvent: (id: string, decision: 'approve' | 'changes' | 'reject', note?: string) => void;
  setSuspended: (userId: string, suspended: boolean) => void;
  setRole: (userId: string, role: User['role']) => void;
  resetDemo: () => void;
  adoptLiveUser: (u: User) => void;
};

const emptyData = () => ({
  users: [] as User[], events: [] as CookoutEvent[], tickets: [] as Ticket[], requests: [] as JoinRequest[], reviews: [] as Review[],
  threads: [] as Thread[], notifications: [] as AppNotification[], reports: [] as Report[], support: [] as SupportTicket[],
  volunteerApps: [] as VolunteerApp[], pros: [] as ProProfile[], proReviews: [] as ProReview[], bookings: [] as Booking[],
});

/** Live builds start empty and fill from Firestore; demo builds start with the sample neighborhood. */
const initialData = () => (LIVE ? emptyData() : {
  users: seed.seedUsers,
  events: seed.seedEvents,
  tickets: seed.seedTickets,
  requests: seed.seedRequests,
  reviews: seed.seedReviews,
  threads: seed.seedThreads,
  notifications: seed.seedNotifications,
  reports: seed.seedReports,
  support: [] as SupportTicket[],
  volunteerApps: seed.seedVolunteerApps,
  pros: seed.seedPros,
  proReviews: seed.seedProReviews,
  bookings: seed.seedBookings,
});

/** Demo builds: the current email code lives only in memory, never in storage. */
let demoCode: { uid: string; code: string; expiresAt: number; attempts: number } | null = null;

const nowIso = () => new Date().toISOString();

/** Shallow equality by default so selectors may return derived arrays/objects without re-render loops. */
/**
 * When the app updates, the sample neighborhood is refreshed, but anything made on this phone is kept: accounts
 * created here (and what they host, their tickets, pro page, bookings and volunteer forms), plus the session.
 * Before this, an update wiped a freshly made account while still remembering it as signed in.
 */
function keepMyStuff(old: Partial<State>, fresh: ReturnType<typeof initialData>) {
  const seedIds = new Set(fresh.users.map((u) => u.id));
  const mine = (old.users ?? []).filter((u) => u && !seedIds.has(u.id));
  const ids = new Set(mine.map((u) => u.id));
  const keep = <T,>(list: T[] | undefined, own: (x: T) => boolean, freshList: T[], key: (x: T) => string) => {
    const kept = (list ?? []).filter((x) => { try { return own(x); } catch { return false; } });
    const seen = new Set(kept.map(key));
    return [...kept, ...freshList.filter((x) => !seen.has(key(x)))];
  };
  const events = keep(old.events, (e) => ids.has(e.hostId), fresh.events, (e) => e.id);
  const eventIds = new Set(events.map((e) => e.id));
  const meId = old.meId && (seedIds.has(old.meId) || ids.has(old.meId)) ? old.meId : null;
  return {
    ...old,
    ...fresh,
    meId,
    users: [...fresh.users, ...mine],
    events,
    tickets: keep(old.tickets, (t) => ids.has(t.userId) && eventIds.has(t.eventId), fresh.tickets, (t) => t.id),
    pros: keep(old.pros, (p) => ids.has(p.id), fresh.pros, (p) => p.id),
    bookings: keep(old.bookings, (b) => (ids.has(b.hostId) || ids.has(b.proId)) && eventIds.has(b.eventId), fresh.bookings, (b) => b.id),
    volunteerApps: keep(old.volunteerApps, (a) => ids.has(a.userId) && eventIds.has(a.eventId), fresh.volunteerApps, (a) => a.id),
    notifications: keep(old.notifications, (n) => ids.has(n.userId), fresh.notifications, (n) => n.id).slice(0, 300),
  };
}

let gaveUp = false;
const gaveUpListeners = new Set<() => void>();
function hydrationGaveUp() { gaveUp = true; gaveUpListeners.forEach((f) => f()); }
/** True once saved data loaded, or loading failed and we started fresh instead. */
export const hydrationSettled = () => gaveUp || useApp.persist.hasHydrated();
export const onHydrationSettled = (f: () => void) => {
  gaveUpListeners.add(f);
  const off = useApp.persist.onFinishHydration(f);
  return () => { gaveUpListeners.delete(f); off(); };
};

/** Demo builds: other stores (loyalty cards, group orders) hear about each purchase here. */
export const purchaseHooks: ((t: Ticket, e: CookoutEvent) => void)[] = [];

export const useApp = createWithEqualityFn<State & Actions>()(
  persist(
    (set, get) => {
      const me = () => get().users.find((u) => u.id === get().meId) ?? null;

      /** Respect each user's notification switches (Settings → Notifications). */
      const notify = (userId: string, type: NotifType, title: string, body: string, href?: string) => {
        const u = get().users.find((x) => x.id === userId);
        if (!u) return;
        const map: Partial<Record<NotifType, keyof User['notif']>> = { message: 'messages', eventChange: 'eventChanges', reminder: 'eventChanges', waitlist: 'eventChanges', nearby: 'nearby', follow: 'nearby', request: 'requests', volunteer: 'requests', booking: 'requests' };
        const key = map[type];
        if (key && !u.notif[key]) return;
        if (LIVE) return; // the server creates notifications and pushes them
        const n: AppNotification = { id: uid('n_'), userId, type, title, body, at: nowIso(), read: false, href };
        set((s) => ({ notifications: [n, ...s.notifications] }));
        // Demo mode: alert this phone when the notification is for the person signed in on it.
        // (Live mode: the server pushes to every device of the recipient — see functions/src/triggers.)
        if (userId === get().meId) localAlert(title, body, href);
      };

      const remind = (eventId: string) => {
        const e = get().events.find((x) => x.id === eventId);
        if (e) scheduleEventReminders({ id: e.id, title: e.title, start: e.start, end: e.end, venueName: e.venue.name });
      };

      const patchEvent = (id: string, fn: (e: CookoutEvent) => CookoutEvent) =>
        set((s) => ({ events: s.events.map((e) => (e.id === id ? fn(e) : e)) }));

      /** Demo builds (and live first drafts): save the event on this device. */
      const saveLocal = (draft: Partial<CookoutEvent> & { id?: string }, submit: boolean): string => {
        const u = me()!;
        const existing = draft.id ? get().events.find((e) => e.id === draft.id) : undefined;
        const start = draft.start ?? existing?.start ?? addDays(new Date(), 7).toISOString();
        const ev: CookoutEvent = {
          id: existing?.id ?? uid('e_'),
          hostId: existing?.hostId ?? u.id,
          title: 'Untitled cookout', category: 'Food', description: '', capacity: 100, items: [], isFree: false, isPrivate: false, donations: false,
          venue: { name: '', address: '', lat: seed.DEFAULT_CENTER.lat, lng: seed.DEFAULT_CENTER.lng },
          flyer: { palette: Math.floor(Math.random() * 7), motif: 'sun' },
          volunteerRoles: [], rsvps: [], createdAt: nowIso(),
          ...existing,
          ...draft,
          start,
          end: draft.end ?? existing?.end ?? new Date(new Date(start).getTime() + 4 * 3600000).toISOString(),
          status: submit ? 'pending' : existing?.status === 'approved' ? 'approved' : existing?.status ?? 'draft',
          adminNote: submit ? undefined : existing?.adminNote,
          updatedAt: nowIso(),
        } as CookoutEvent;
        set((s) => ({ events: existing ? s.events.map((e) => (e.id === ev.id ? ev : e)) : [ev, ...s.events] }));
        if (submit) {
          admins().forEach((a) => notify(a.id, 'admin', existing ? 'Event changed — review needed' : 'New event to review', ev.title, `/admin/review/${ev.id}`));
          if (existing?.status === 'approved') {
            const holders = new Set(get().tickets.filter((t) => t.eventId === ev.id).map((t) => t.userId));
            holders.forEach((h) => notify(h, 'eventChange', 'Event updated', `${ev.title} has new details. Check the time and place.`, `/event/${ev.id}`));
            if (holders.has(get().meId ?? '')) remind(ev.id);
          }
        }
        return ev.id;
      };

      const admins = () => get().users.filter((u) => u.role === 'admin');

      return {
        meId: null,
        seenIntro: false,
        profileDone: { u_guest: true, u_dee: true, u_zion: true, u_smoke: true, u_rec: true, u_kool: true, u_admin: true },
        tourDone: {},
        hostOnboarded: { u_dee: true, u_zion: true, u_smoke: true, u_rec: true, u_kool: true },
        themePref: 'system',
        saved: { u_guest: ['e_jazz'] },
        ...initialData(),
        toast: null,

        completeIntro: () => set({ seenIntro: true }),
        showToast: (text, kind = 'ok') => set({ toast: { text, kind, at: Date.now() } }),

        signIn: (email, password) => {
          if (LIVE) return { ok: false, error: 'Use the live sign-in.' }; // local accounts exist only in demo builds
          const u = get().users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
          if (!u || u.password !== password) return { ok: false, error: 'That email and password don’t match an account.' };
          if (u.suspended) return { ok: false, error: 'This account is suspended. Contact programming@cookoutfamily.com.' };
          set({ meId: u.id });
          get().checkTrial();
          return { ok: true };
        },

        signUp: (name, email, password) => {
          if (LIVE) return { ok: false, error: 'Use the live sign-up.' };
          if (get().users.some((x) => x.email.toLowerCase() === email.trim().toLowerCase())) return { ok: false, error: 'An account with that email already exists. Try signing in.' };
          const u: User = {
            id: uid('u_'), name: name.trim(), email: email.trim(), password, role: 'guest', interests: [], area: '',
            notif: { messages: true, eventChanges: true, nearby: true, requests: true }, plan: 'free', hostType: 'individual',
            stripeConnected: false, blocked: [], joinedAt: nowIso(), emailVerified: false,
          };
          set((s) => ({ users: [...s.users, u], meId: u.id }));
          return { ok: true };
        },

        sendDemoCode: () => {
          const u = me(); if (!u) return null;
          const code = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
          demoCode = { uid: u.id, code, expiresAt: Date.now() + 10 * 60 * 1000, attempts: 0 };
          localAlert('Your Cookout code', `${code} is your verification code. It expires in 10 minutes.`).catch(() => undefined);
          return code;
        },

        verifyDemoCode: (code) => {
          const u = me(); if (!u) return { ok: false, error: 'Please sign in again.' };
          if (!demoCode || demoCode.uid !== u.id) return { ok: false, error: 'Ask for a new code first.' };
          if (demoCode.attempts >= 5) return { ok: false, error: 'Too many wrong tries. Ask for a new code.' };
          if (Date.now() > demoCode.expiresAt) { demoCode = null; return { ok: false, error: 'That code expired. We can send you a new one.' }; }
          if (code !== demoCode.code) {
            demoCode.attempts++;
            const left = 5 - demoCode.attempts;
            return { ok: false, error: left > 0 ? `That code isn’t right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong tries. Ask for a new code.' };
          }
          demoCode = null;
          set((s) => ({ users: s.users.map((x) => (x.id === u.id ? { ...x, emailVerified: true } : x)) }));
          return { ok: true };
        },

        signInWithProvider: (provider, account) => {
          if (LIVE) return { ok: false, error: 'Use the Google button to sign in.' };
          // Demo builds: the account the person picked in the Google-style chooser. Live builds use the real Google flow.
          const email = (account?.email ?? (provider === 'apple' ? 'apple-user@privaterelay.appleid.com' : 'google-user@gmail.com')).trim().toLowerCase();
          const name = (account?.name ?? (provider === 'apple' ? 'Apple user' : 'Google user')).trim();
          if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: 'Enter a valid email address.' };
          const existing = get().users.find((x) => x.email.toLowerCase() === email);
          if (existing) {
            if (existing.suspended) return { ok: false, error: 'This account is suspended. Contact programming@cookoutfamily.com.' };
            // Google and Apple have already checked this address, so it counts as verified.
            set((s) => ({ meId: existing.id, users: s.users.map((x) => (x.id === existing.id ? { ...x, emailVerified: true } : x)) }));
            return { ok: true };
          }
          const r = get().signUp(name || 'Google user', email, uid());
          if (r.ok) set((s) => ({ users: s.users.map((x) => (x.id === s.meId ? { ...x, emailVerified: true } : x)) }));
          return r;
        },

        resetPassword: (email) => {
          if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: 'Enter a valid email address.' };
          return { ok: true }; // Firebase: sendPasswordResetEmail(auth, email)
        },

        signOut: () => { disablePushForAccount(); cancelAllReminders(); set({ meId: null, ...(LIVE ? emptyData() : {}) }); },

        completeProfile: (p) => {
          const id = get().meId; if (!id) return;
          if (LIVE) {
            set((s) => ({ profileDone: { ...s.profileDone, [id]: true } }));
            void run(remote.updateMe(p));
            return;
          }
          set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, ...p } : u)), profileDone: { ...s.profileDone, [id]: true } }));
          notify(id, 'system', 'Welcome to The Cookout', 'Your feed is tuned to what you like. Save events to find them later.');
        },

        setTourDone: (key, done) => set((s) => ({ tourDone: { ...s.tourDone, [`${s.meId}:${key}`]: done } })),
        setTheme: (themePref) => set({ themePref }),
        updateMe: (patch) => {
          set((s) => ({ users: s.users.map((u) => (u.id === s.meId ? { ...u, ...patch } : u)) }));
          if (LIVE) void run(remote.updateMe(patch));
        },

        deleteAccount: () => {
          const id = get().meId; if (!id) return;
          cancelAllReminders();
          if (LIVE) { set({ meId: null, ...emptyData() }); return; } // the deleteAccount function already removed the data
          set((s) => ({
            users: s.users.filter((u) => u.id !== id),
            tickets: s.tickets.filter((t) => t.userId !== id),
            threads: s.threads.filter((t) => !t.members.includes(id)),
            notifications: s.notifications.filter((n) => n.userId !== id),
            reviews: s.reviews.filter((r) => r.userId !== id),
            meId: null,
          }));
        },

        toggleSave: (eventId) => {
          const id = get().meId; if (!id) return;
          const on = !(get().saved[id] ?? []).includes(eventId);
          set((s) => {
            const list = s.saved[id] ?? [];
            return { saved: { ...s.saved, [id]: on ? [eventId, ...list] : list.filter((x) => x !== eventId) } };
          });
          if (LIVE) void run(remote.toggleSave(eventId, on));
        },

        purchase: (eventId, lines, donation = 0, slotId, opts = {}) => {
          if (LIVE) return null; // live orders are created by the Stripe webhook after payment (see checkout screen)
          const u = me(); const ev = get().events.find((e) => e.id === eventId);
          if (!u || !ev) return null;
          const slot = slotId ? ev.pickupSlots?.find((x) => x.id === slotId) : undefined;
          if (slotId && (!slot || slot.taken >= slot.capacity)) return null; // slot filled while the guest was choosing
          const items = lines.filter((l) => l.qty > 0).map((l) => {
            const it = ev.items.find((i) => i.id === l.itemId)!;
            return { itemId: it.id, name: it.name, qty: Math.min(l.qty, it.qty - it.sold), unitPrice: Math.round(it.price * (1 - lastCallPct(ev) / 100) * 100) / 100 };
          }).filter((l) => l.qty > 0);
          if (!items.length && !donation) return null;
          const count = items.reduce((a, l) => a + l.qty, 0);
          // Loyalty reward: the cheapest plate is on the house.
          const reward = opts.useReward && items.length ? Math.min(...items.map((l) => l.unitPrice)) : 0;
          const subtotal = items.reduce((a, l) => a + l.qty * l.unitPrice, 0) + donation - reward;
          // Bring-a-friend credit: one service fee waived.
          const credit = (u.feeCredits ?? 0) > 0 && count > 0 ? SERVICE_FEE : 0;
          const fee = count * SERVICE_FEE - credit;
          const t: Ticket = { id: uid('t_'), code: ticketCode(), eventId, userId: u.id, kind: 'paid', lines: items, subtotal, fee, total: subtotal + fee, createdAt: nowIso(), slotId: slot?.id, slotStart: slot?.start, ...(reward ? { reward } : {}), ...(opts.groupId ? { groupId: opts.groupId } : {}) };
          if (credit) set((st) => ({ users: st.users.map((x) => (x.id === u.id ? { ...x, feeCredits: (x.feeCredits ?? 1) - 1 } : x)) }));
          set((s) => ({ tickets: [t, ...s.tickets] }));
          patchEvent(eventId, (e) => ({
            ...e,
            items: e.items.map((i) => { const l = items.find((x) => x.itemId === i.id); return l ? { ...i, sold: i.sold + l.qty, ...(i.sold + l.qty >= i.qty && !i.soldOutAt ? { soldOutAt: nowIso() } : {}) } : i; }),
            pickupSlots: e.pickupSlots?.map((x) => (x.id === slot?.id ? { ...x, taken: x.taken + 1 } : x)),
            waitlist: e.waitlist?.filter((x) => x !== u.id),
          }));
          remind(eventId);
          notify(ev.hostId, 'order', 'New order', `${u.name} bought ${count} ${count === 1 ? 'item' : 'items'} for ${ev.title}.`, `/hosting/manage/${ev.id}`);
          purchaseHooks.forEach((h) => h(t, ev));
          return t;
        },

        toggleFollow: (hostId) => {
          const u = me(); if (!u || hostId === u.id) return;
          const list = u.following ?? [];
          const on = !list.includes(hostId);
          set((s) => ({ users: s.users.map((x) => (x.id === u.id ? { ...x, following: on ? [...list, hostId] : list.filter((y) => y !== hostId) } : x)) }));
          if (LIVE) { void run(remote.toggleFollow(hostId)); return; }
          if (on) notify(hostId, 'follow', 'New follower', `${u.name} follows you now and will hear about your next cookout.`, `/hosts/${hostId}`);
        },

        toggleWaitlist: (eventId) => {
          const u = me(); if (!u) return;
          if (LIVE) {
            const on = !get().events.find((e) => e.id === eventId)?.waitlist?.includes(u.id);
            patchEvent(eventId, (e) => ({ ...e, waitlist: on ? [u.id] : [] }));
            void run(remote.toggleWaitlist(eventId), on ? 'You’re on the list — we’ll tell you if more drop.' : undefined);
            return;
          }
          patchEvent(eventId, (e) => {
            const list = e.waitlist ?? [];
            return { ...e, waitlist: list.includes(u.id) ? list.filter((x) => x !== u.id) : [...list, u.id] };
          });
        },

        restock: (eventId, itemId, add) => {
          const ev = get().events.find((e) => e.id === eventId); if (!ev || add <= 0) return;
          if (LIVE) { void run(remote.restock(eventId, itemId, add), 'Added — anyone waiting has been told.'); return; }
          const it = ev.items.find((i) => i.id === itemId); if (!it) return;
          patchEvent(eventId, (e) => ({ ...e, items: e.items.map((i) => (i.id === itemId ? { ...i, qty: i.qty + Math.floor(add) } : i)), waitlist: [] }));
          (ev.waitlist ?? []).forEach((w) => notify(w, 'waitlist', 'Back in stock', `${ev.title}: ${it.name} is available again. Grab yours before it goes.`, `/event/${ev.id}`));
        },

        toggleRsvp: (eventId) => {
          const u = me(); const ev = get().events.find((e) => e.id === eventId); if (!u || !ev) return;
          const going = ev.rsvps.includes(u.id);
          if (LIVE) {
            patchEvent(eventId, (e) => ({ ...e, rsvps: going ? e.rsvps.filter((x) => x !== u.id) : [...e.rsvps, u.id] }));
            void run(remote.toggleRsvp(eventId));
            return;
          }
          patchEvent(eventId, (e) => ({ ...e, rsvps: going ? e.rsvps.filter((x) => x !== u.id) : [...e.rsvps, u.id] }));
          if (going) { set((s) => ({ tickets: s.tickets.filter((t) => !(t.eventId === eventId && t.userId === u.id && t.kind === 'rsvp')) })); cancelEventReminders(eventId); }
          else {
            const t: Ticket = { id: uid('t_'), code: ticketCode(), eventId, userId: u.id, kind: 'rsvp', lines: [], subtotal: 0, fee: 0, total: 0, createdAt: nowIso() };
            set((s) => ({ tickets: [t, ...s.tickets] }));
            remind(eventId);
            notify(ev.hostId, 'request', 'New RSVP', `${u.name} is going to ${ev.title}.`, `/hosting/manage/${ev.id}`);
          }
        },

        requestJoin: (eventId, note) => {
          const u = me(); const ev = get().events.find((e) => e.id === eventId); if (!u || !ev) return;
          if (LIVE) { void run(remote.requestJoin(eventId, note), 'Request sent to the host.'); return; }
          if (get().requests.some((r) => r.eventId === eventId && r.userId === u.id && r.status === 'pending')) return;
          set((s) => ({ requests: [{ id: uid('jr_'), eventId, userId: u.id, note, status: 'pending', createdAt: nowIso() }, ...s.requests] }));
          notify(ev.hostId, 'request', 'New request to join', `${u.name} asked to come to ${ev.title}.`, `/hosting/manage/${ev.id}`);
        },

        respondRequest: (id, accept) => {
          const r = get().requests.find((x) => x.id === id); if (!r) return;
          if (LIVE) {
            set((s) => ({ requests: s.requests.map((x) => (x.id === id ? { ...x, status: accept ? 'accepted' : 'declined' } : x)) }));
            void run(remote.respondRequest(id, accept));
            return;
          }
          const ev = get().events.find((e) => e.id === r.eventId);
          set((s) => ({ requests: s.requests.map((x) => (x.id === id ? { ...x, status: accept ? 'accepted' : 'declined' } : x)) }));
          notify(r.userId, 'request', accept ? 'You’re in!' : 'Request declined', accept ? `${ev?.title}: the host said yes. Grab your seat now.` : `${ev?.title}: the host couldn’t fit you this time.`, `/event/${r.eventId}`);
        },

        checkIn: async (eventId, code) => {
          if (LIVE) {
            const r = await run(remote.checkIn(eventId, code.trim().toUpperCase()));
            if (!r) return { status: 'error' };
            return { status: r.status, name: r.name, ticket: get().tickets.find((x) => x.code === code.trim().toUpperCase()) };
          }
          const t = get().tickets.find((x) => x.code === code.trim().toUpperCase());
          if (!t) return { status: 'not-found' };
          if (t.eventId !== eventId) return { status: 'wrong-event', ticket: t };
          if (t.checkedInAt) return { status: 'already', ticket: t };
          const updated = { ...t, checkedInAt: nowIso() };
          set((s) => ({ tickets: s.tickets.map((x) => (x.id === t.id ? updated : x)) }));
          return { status: 'ok', ticket: updated };
        },

        addReview: (eventId, rating, text) => {
          const u = me(); const ev = get().events.find((e) => e.id === eventId); if (!u || !ev) return;
          if (LIVE) { void run(remote.addReview(eventId, rating, text), 'Thanks! Your review shows once it’s checked.'); return; }
          set((s) => ({ reviews: [{ id: uid('r_'), eventId, hostId: ev.hostId, userId: u.id, rating, text, status: 'pending', createdAt: nowIso() }, ...s.reviews] }));
          admins().forEach((a) => notify(a.id, 'admin', 'Review to check', `${u.name} reviewed ${ev.title}.`, '/admin/moderation'));
        },

        moderateReview: (id, approve) => {
          const r = get().reviews.find((x) => x.id === id); if (!r) return;
          if (LIVE) { set((s) => ({ reviews: s.reviews.filter((x) => x.id !== id || approve) })); void run(remote.moderateReview(id, approve)); return; }
          set((s) => ({ reviews: s.reviews.map((x) => (x.id === id ? { ...x, status: approve ? 'approved' : 'rejected' } : x)) }));
          if (approve) notify(r.hostId, 'review', 'New review', `You got a ${r.rating}-star review.`, `/hosts/${r.hostId}`);
        },

        openThread: (otherId) => {
          if (LIVE) return remote.openThread(otherId);
          const id = get().meId!;
          const t = get().threads.find((x) => x.members.includes(id) && x.members.includes(otherId));
          if (t) return t.id;
          const nt: Thread = { id: uid('th_'), members: [id, otherId], messages: [], readBy: {} };
          set((s) => ({ threads: [nt, ...s.threads] }));
          return nt.id;
        },

        sendMessage: (threadId, text) => {
          const u = me(); if (!u || !text.trim()) return;
          if (LIVE) {
            // Show it straight away; the listener replaces it with the stored copy.
            const temp = { id: uid('tmp_'), from: u.id, text: text.trim(), at: nowIso() };
            set((s) => ({ threads: s.threads.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, temp] } : t)) }));
            void run(remote.sendMessage(threadId, text.trim()));
            return;
          }
          const th = get().threads.find((t) => t.id === threadId); if (!th) return;
          const other = th.members.find((m) => m !== u.id)!;
          const blockedByOther = get().users.find((x) => x.id === other)?.blocked.includes(u.id);
          set((s) => ({
            threads: s.threads.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, { id: uid('m_'), from: u.id, text: text.trim(), at: nowIso() }], readBy: { ...t.readBy, [u.id]: nowIso() } } : t)),
          }));
          if (!blockedByOther) notify(other, 'message', u.name, text.trim().slice(0, 90), `/chat/${threadId}`);
        },

        markThreadRead: (threadId) => {
          set((s) => ({ threads: s.threads.map((t) => (t.id === threadId ? { ...t, readBy: { ...t.readBy, [s.meId!]: nowIso() } } : t)) }));
          if (LIVE) void remote.markThreadRead(threadId).catch(() => {});
        },

        markNotifRead: (id) => {
          const ids = get().notifications.filter((n) => n.userId === get().meId && !n.read && (!id || n.id === id)).map((n) => n.id);
          if (!ids.length) return;
          set((s) => ({ notifications: s.notifications.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)) }));
          if (LIVE) void remote.markNotifRead(ids).catch(() => {});
        },

        toggleBlock: (userId) => {
          const u = me(); if (!u) return;
          const block = !u.blocked.includes(userId);
          set((s) => ({ users: s.users.map((x) => (x.id === u.id ? { ...x, blocked: block ? [...u.blocked, userId] : u.blocked.filter((y) => y !== userId) } : x)) }));
          if (LIVE) void run(remote.toggleBlock(userId, block));
        },

        report: (r) => {
          const id = get().meId!;
          if (LIVE) { void run(remote.report(r), 'Thanks — our team will look at it.'); return; }
          set((s) => ({ reports: [{ ...r, id: uid('rp_'), reporterId: id, status: 'open', createdAt: nowIso() }, ...s.reports] }));
          admins().forEach((a) => notify(a.id, 'admin', 'New report', `${r.reason} — ${r.targetType}`, '/admin/reports'));
        },

        resolveReport: (id, status) => {
          set((s) => ({ reports: s.reports.map((r) => (r.id === id ? { ...r, status } : r)) }));
          if (LIVE) void run(remote.resolveReport(id, status));
        },

        submitSupport: (subject, body) => {
          const id = get().meId ?? 'anon';
          if (LIVE) { void run(remote.submitSupport(subject, body)); return; }
          set((s) => ({ support: [{ id: uid('sp_'), userId: id, subject, body, createdAt: nowIso() }, ...s.support] }));
        },

        becomeHost: async (a) => {
          const u = me()!;
          if (LIVE) {
            const ok = await run(remote.becomeHost(a.who, a.groupName));
            if (!ok) return null;
            set((s) => ({ users: s.users.map((x) => (x.id === u.id ? { ...x, role: u.role === 'admin' ? 'admin' : 'host', hostType: a.who, groupName: a.groupName } : x)) }));
          } else {
            get().updateMe({ role: u.role === 'admin' ? 'admin' : 'host', hostType: a.who, groupName: a.groupName });
          }
          set((s) => ({ hostOnboarded: { ...s.hostOnboarded, [u.id]: true } }));
          const titles: Record<string, string> = { Food: 'Backyard Plate Sale', Music: 'Block Party', Sports: 'Field Day', Fundraiser: 'Fundraiser Fish Fry', 'Food Truck': 'Truck Pop-Up', Community: 'Neighborhood Cookout', Church: 'Church Fellowship Dinner' };
          const first = {
            ...(LIVE ? { id: `local_${Date.now().toString(36)}` } : {}),
            title: titles[a.what] ?? 'My Cookout',
            category: a.what,
            isFree: a.pay === 'free',
            donations: a.pay === 'donations',
            items: a.pay === 'plates' ? [{ id: 'i1', name: 'Plate', kind: 'plate', price: 15, qty: 50, sold: 0 }] : a.pay === 'tickets' ? [{ id: 'i1', name: 'General admission', kind: 'ticket', price: 10, qty: 100, sold: 0 }] : [],
            start: a.when,
          } as Partial<CookoutEvent>;
          // Live: the starter flyer stays on the phone until the host finishes it and saves (the server needs a venue and description).
          return saveLocal(first, false);
        },

        startTrial: () => {
          const u = me(); if (!u || u.usedTrial) return;
          if (LIVE) {
            set((s) => ({ users: s.users.map((x) => (x.id === u.id ? { ...x, plan: 'platinum', usedTrial: true, trialEndsAt: addDays(new Date(), 30).toISOString() } : x)) }));
            void run(remote.startTrial());
            return;
          }
          const ends = addDays(new Date(), 30);
          get().updateMe({ plan: 'platinum', trialEndsAt: ends.toISOString(), usedTrial: true });
          notify(u.id, 'system', 'Platinum is on — free for 30 days', 'No card needed. We’ll remind you 3 days before it goes back to Free.', '/hosting/plans');
        },

        // Live plan changes come from the billing system on the server; this only exists for demo builds.
        setPlan: (plan) => { if (!LIVE) get().updateMe({ plan, trialEndsAt: undefined }); },

        checkTrial: () => {
          const u = me(); if (!u?.trialEndsAt || LIVE) return; // live: the trialSweep job handles this
          const end = new Date(u.trialEndsAt).getTime();
          const left = end - Date.now();
          if (left <= 0) {
            get().updateMe({ plan: 'free', trialEndsAt: undefined });
            notify(u.id, 'system', 'Your free month ended', 'You’re back on Free. Upgrade any time to keep selling plates.', '/hosting/plans');
          } else if (left < 3 * 86400000 && !get().notifications.some((n) => n.userId === u.id && n.title.startsWith('3 days left'))) {
            notify(u.id, 'system', '3 days left of Platinum', 'Your free month ends soon and you’ll go back to Free automatically.', '/hosting/plans');
          }
        },

        connectStripe: () => {
          if (LIVE) { void run(remote.connectStripe()); return; } // opens Stripe's onboarding page; a webhook marks the bank connected
          get().updateMe({ stripeConnected: true });
        },

        saveEvent: async (draft, submit, onProgress) => {
          if (LIVE) {
            // A first draft made during host setup exists only on this phone until it is saved for real.
            const id = draft.id?.startsWith('local_') ? undefined : draft.id;
            const nid = (await run(() => remote.saveEvent({ ...draft, id }, submit, onProgress))) ?? null;
            if (nid && draft.id !== nid) set((s) => ({ events: s.events.filter((e) => e.id !== draft.id) }));
            return nid;
          }
          return saveLocal(draft, submit);
        },

        cancelEvent: (id) => {
          const ev = get().events.find((e) => e.id === id); if (!ev) return;
          if (LIVE) { patchEvent(id, (e) => ({ ...e, status: 'cancelled' })); void run(remote.cancelEvent(id), 'Event cancelled. Guests have been told.'); return; }
          patchEvent(id, (e) => ({ ...e, status: 'cancelled', updatedAt: nowIso() }));
          const holders = new Set(get().tickets.filter((t) => t.eventId === id).map((t) => t.userId));
          cancelEventReminders(id);
          holders.forEach((h) => notify(h, 'eventChange', 'Event cancelled', `${ev.title} was cancelled. Paid plates are refunded to your card.`, `/event/${id}`));
        },

        // Live: the Stripe webhook sets featuredUntil after the boost payment clears; this is the optimistic view.
        promote: (eventId, days) => patchEvent(eventId, (e) => {
          const w = boostWindow({
            now: Date.now(), days, eventStart: new Date(e.start).getTime(), eventEnd: new Date(e.end).getTime(),
            featuredFrom: e.featuredFrom ? new Date(e.featuredFrom).getTime() : null, featuredUntil: e.featuredUntil ? new Date(e.featuredUntil).getTime() : null,
          });
          return { ...e, featuredFrom: new Date(w.from).toISOString(), featuredUntil: new Date(w.until).toISOString() };
        }),
        setTruck: (eventId, loc) => {
          if (LIVE) void run(remote.setTruck(eventId, loc));
          patchEvent(eventId, (e) => ({ ...e, truck: loc ?? (e.truck ? { ...e.truck, live: false } : undefined) }));
        },

        addVolunteerRole: (eventId, r) => {
          if (LIVE) { void run(remote.addVolunteerRole(eventId, r)); return; }
          patchEvent(eventId, (e) => ({ ...e, volunteerRoles: [...e.volunteerRoles, { ...r, id: uid('v_'), takenBy: [] }] }));
        },

        removeVolunteerRole: (eventId, roleId) => {
          const ev = get().events.find((e) => e.id === eventId); if (!ev) return;
          const role = ev.volunteerRoles.find((r) => r.id === roleId);
          patchEvent(eventId, (e) => ({ ...e, volunteerRoles: e.volunteerRoles.filter((r) => r.id !== roleId) }));
          if (LIVE) { void run(remote.removeVolunteerRole(eventId, roleId), 'Shift removed.'); return; }
          const hit = get().volunteerApps.filter((a) => a.eventId === eventId && a.roleId === roleId && (a.status === 'pending' || a.status === 'approved'));
          set((s) => ({ volunteerApps: s.volunteerApps.map((a) => (hit.includes(a) ? { ...a, status: 'declined', decidedAt: nowIso() } : a)) }));
          hit.forEach((a) => notify(a.userId, 'volunteer', 'Volunteer shift removed', `The host took down ${role?.title ?? 'a shift'} at ${ev.title}. Thanks for offering to help.`, `/event/${eventId}`));
        },

        applyVolunteer: async (eventId, roleId, form) => {
          const u = me(); const ev = get().events.find((e) => e.id === eventId); if (!u || !ev) return false;
          const role = ev.volunteerRoles.find((r) => r.id === roleId);
          if (!role) { get().showToast('That shift is no longer open.', 'error'); return false; }
          if (role.takenBy.length >= role.slots) { get().showToast('That shift is full.', 'error'); return false; }
          const id = `${eventId}_${u.id}`;
          const prev = get().volunteerApps.find((a) => a.id === id);
          if (prev?.status === 'approved') { get().showToast('You’re already on the team. Withdraw first to switch shifts.', 'error'); return false; }
          if (prev?.status === 'declined' && prev.roleId === roleId) { get().showToast('The host already answered your request for this shift.', 'error'); return false; }
          if (LIVE) {
            const ok = await run(() => remote.applyVolunteer(eventId, roleId, form), 'Request sent to the host.');
            return ok !== undefined;
          }
          const app: VolunteerApp = { id, eventId, hostId: ev.hostId, roleId, userId: u.id, status: 'pending', form, createdAt: prev?.createdAt ?? nowIso() };
          set((s) => ({
            volunteerApps: [app, ...s.volunteerApps.filter((a) => a.id !== id)],
            users: s.users.map((x) => (x.id === u.id ? { ...x, volunteerProfile: form } : x)),
          }));
          notify(ev.hostId, 'volunteer', 'New volunteer request', `${form.name} wants to help with ${role.title} at ${ev.title}.`, `/hosting/manage/${ev.id}?tab=volunteers`);
          get().showToast('Request sent to the host.');
          return true;
        },

        respondVolunteer: (appId, accept) => {
          const a = get().volunteerApps.find((x) => x.id === appId); if (!a) return;
          const ev = get().events.find((e) => e.id === a.eventId); if (!ev) return;
          const role = ev.volunteerRoles.find((r) => r.id === a.roleId);
          if (accept && role && !role.takenBy.includes(a.userId) && role.takenBy.length >= role.slots) { get().showToast('That shift is full. Add spots or decline.', 'error'); return; }
          const roles = ev.volunteerRoles.map((r) => (r.id !== a.roleId ? r : { ...r, takenBy: accept ? [...new Set([...r.takenBy, a.userId])] : r.takenBy.filter((x) => x !== a.userId) }));
          patchEvent(ev.id, (e) => ({ ...e, volunteerRoles: roles }));
          set((s) => ({ volunteerApps: s.volunteerApps.map((x) => (x.id === appId ? { ...x, status: accept ? 'approved' : 'declined', decidedAt: nowIso() } : x)) }));
          if (LIVE) { void run(remote.respondVolunteer(appId, accept)); return; }
          if (accept) notify(a.userId, 'volunteer', 'You’re on the team 🙌', `${ev.title}: you’re confirmed for ${role?.title ?? 'your shift'}. The host may message you with details.`, `/event/${ev.id}`);
          else notify(a.userId, 'volunteer', a.status === 'approved' ? 'Volunteer shift changed' : 'Volunteer request', `${ev.title}: the host ${a.status === 'approved' ? 'took you off' : 'couldn’t fit you on'} ${role?.title ?? 'the shift'}. Thanks for offering.`, `/event/${ev.id}`);
        },

        withdrawVolunteer: (eventId) => {
          const u = me(); if (!u) return;
          const a = get().volunteerApps.find((x) => x.id === `${eventId}_${u.id}`); if (!a) return;
          const ev = get().events.find((e) => e.id === eventId);
          patchEvent(eventId, (e) => ({ ...e, volunteerRoles: e.volunteerRoles.map((r) => ({ ...r, takenBy: r.takenBy.filter((x) => x !== u.id) })) }));
          set((s) => ({ volunteerApps: s.volunteerApps.map((x) => (x.id === a.id ? { ...x, status: 'withdrawn', decidedAt: nowIso() } : x)) }));
          if (LIVE) { void run(remote.withdrawVolunteer(eventId)); return; }
          if (a.status === 'approved' && ev) notify(ev.hostId, 'volunteer', 'A volunteer dropped out', `${a.form.name} can no longer help at ${ev.title}.`, `/hosting/manage/${ev.id}?tab=volunteers`);
        },

        saveProProfile: async (p) => {
          const u = me(); if (!u) return false;
          if (LIVE) {
            const photos = await run(() => remote.saveProProfile(p), p.listed ? 'Your business page is live.' : 'Saved. Your page is hidden until you list it.');
            if (!photos) return false;
            set((s) => {
              const prev = s.pros.find((x) => x.id === u.id);
              const next: ProProfile = { rating: 0, reviewCount: 0, bookingsDone: 0, createdAt: nowIso(), ...prev, ...p, photos, id: u.id, updatedAt: nowIso() };
              return { pros: [next, ...s.pros.filter((x) => x.id !== u.id)] };
            });
            return true;
          }
          set((s) => {
            const prev = s.pros.find((x) => x.id === u.id);
            const next: ProProfile = { rating: 0, reviewCount: 0, bookingsDone: 0, createdAt: nowIso(), ...prev, ...p, instagram: p.instagram?.replace(/^@/, '') || undefined, website: p.website || undefined, id: u.id, updatedAt: nowIso() };
            return { pros: [next, ...s.pros.filter((x) => x.id !== u.id)] };
          });
          get().showToast(p.listed ? 'Your business page is live.' : 'Saved. Your page is hidden until you list it.');
          return true;
        },

        requestBooking: async (eventId, proId, note, budget) => {
          const u = me(); const ev = get().events.find((e) => e.id === eventId); const pro = get().pros.find((x) => x.id === proId);
          if (!u || !ev || !pro) return false;
          const id = `${eventId}_${proId}`;
          const prev = get().bookings.find((b) => b.id === id);
          if (prev && (prev.status === 'pending' || prev.status === 'accepted')) { get().showToast(prev.status === 'pending' ? 'You already asked them for this event.' : 'They’re already booked for this event.', 'error'); return false; }
          if (LIVE) return (await run(() => remote.requestBooking(eventId, proId, note, budget), `Request sent to ${pro.businessName}.`)) !== undefined;
          const b: Booking = { id, eventId, hostId: u.id, proId, note, budget, status: 'pending', createdAt: nowIso() };
          set((s) => ({ bookings: [b, ...s.bookings.filter((x) => x.id !== id)] }));
          notify(proId, 'booking', 'New booking request', `${u.name} wants to book you for ${ev.title}.`, '/pros/bookings');
          get().showToast(`Request sent to ${pro.businessName}.`);
          return true;
        },

        respondBooking: (bookingId, accept) => {
          const b = get().bookings.find((x) => x.id === bookingId); if (!b || b.status !== 'pending') return;
          const ev = get().events.find((e) => e.id === b.eventId); const pro = get().pros.find((p) => p.id === b.proId);
          set((s) => ({ bookings: s.bookings.map((x) => (x.id === bookingId ? { ...x, status: accept ? 'accepted' : 'declined', decidedAt: nowIso() } : x)) }));
          if (accept && pro) patchEvent(b.eventId, (e) => ({ ...e, team: [...(e.team ?? []).filter((m) => m.proId !== pro.id), { proId: pro.id, businessName: pro.businessName, category: pro.category }] }));
          if (LIVE) { void run(remote.respondBooking(bookingId, accept), accept ? 'Booked! Say hi to the host.' : undefined); return; }
          if (accept) {
            const tid = get().openThread(b.hostId);
            notify(b.hostId, 'booking', `${pro?.businessName ?? 'The pro'} said yes 🎉`, `They’re booked for ${ev?.title ?? 'your event'}. Message them to plan the details.`, `/chat/${tid}`);
          } else notify(b.hostId, 'booking', 'Booking declined', `${pro?.businessName ?? 'The pro'} can’t make ${ev?.title ?? 'your event'}. Try another pro.`, '/pros');
        },

        cancelBooking: (bookingId) => {
          const b = get().bookings.find((x) => x.id === bookingId); const u = me(); if (!b || !u) return;
          if (b.status !== 'pending' && b.status !== 'accepted') return;
          set((s) => ({ bookings: s.bookings.map((x) => (x.id === bookingId ? { ...x, status: 'cancelled', decidedAt: nowIso() } : x)) }));
          if (b.status === 'accepted') patchEvent(b.eventId, (e) => ({ ...e, team: (e.team ?? []).filter((m) => m.proId !== b.proId) }));
          if (LIVE) { void run(remote.cancelBooking(bookingId), 'Booking cancelled.'); return; }
          const byHost = b.hostId === u.id;
          const ev = get().events.find((e) => e.id === b.eventId);
          notify(byHost ? b.proId : b.hostId, 'booking', 'Booking cancelled', `${byHost ? 'The host' : 'The pro'} cancelled the booking for ${ev?.title ?? 'the event'}.`, byHost ? '/pros/bookings' : '/pros');
        },

        reviewBooking: (bookingId, rating, text) => {
          const b = get().bookings.find((x) => x.id === bookingId); if (!b || b.review) return;
          const review = { rating, text, at: nowIso() };
          set((s) => ({ bookings: s.bookings.map((x) => (x.id === bookingId ? { ...x, review } : x)) }));
          if (LIVE) { void run(remote.reviewBooking(bookingId, rating, text), 'Thanks for the review.'); return; }
          const ev = get().events.find((e) => e.id === b.eventId);
          set((s) => ({
            proReviews: [{ id: bookingId, proId: b.proId, hostId: b.hostId, rating, text, eventTitle: ev?.title ?? '', createdAt: nowIso() }, ...s.proReviews],
            pros: s.pros.map((p) => (p.id !== b.proId ? p : { ...p, rating: Math.round(((p.rating * p.reviewCount + rating) / (p.reviewCount + 1)) * 100) / 100, reviewCount: p.reviewCount + 1, bookingsDone: p.bookingsDone + 1 })),
          }));
          get().showToast('Thanks for the review.');
        },

        reviewEvent: (id, decision, note) => {
          const ev = get().events.find((e) => e.id === id); if (!ev) return;
          const status = decision === 'approve' ? 'approved' : decision === 'changes' ? 'changes' : 'rejected';
          if (LIVE) { patchEvent(id, (e) => ({ ...e, status, adminNote: note })); void run(remote.reviewEvent(id, decision, note), 'Decision sent to the host.'); return; }
          patchEvent(id, (e) => ({ ...e, status, adminNote: note, updatedAt: nowIso() }));
          const msg = decision === 'approve' ? `${ev.title} is live on Discover.` : decision === 'changes' ? `${ev.title} needs a few changes: ${note}` : `${ev.title} wasn’t approved: ${note}`;
          if (decision === 'approve' && get().tickets.some((t) => t.eventId === id && t.userId === get().meId)) remind(id);
          if (decision === 'approve' && ev.status === 'pending' && !ev.isPrivate) {
            const host = get().users.find((u) => u.id === ev.hostId);
            get().users.filter((u) => u.following?.includes(ev.hostId)).forEach((f) =>
              notify(f.id, 'follow', `New from ${host?.name ?? 'a host you follow'}`, `${ev.title} — tap to see the flyer.`, `/event/${id}`));
          }
          notify(ev.hostId, 'system', decision === 'approve' ? 'Your event is live 🎉' : decision === 'changes' ? 'Changes requested' : 'Event not approved', msg, decision === 'approve' ? `/event/${id}` : `/hosting/create?id=${id}`);
        },

        setSuspended: (userId, suspended) => {
          set((s) => ({ users: s.users.map((u) => (u.id === userId ? { ...u, suspended } : u)) }));
          if (LIVE) void run(remote.setSuspended(userId, suspended));
        },
        setRole: (userId, role) => {
          set((s) => ({ users: s.users.map((u) => (u.id === userId ? { ...u, role } : u)) }));
          if (LIVE) void run(remote.setRole(userId, role));
        },

        resetDemo: () => set({ ...initialData(), meId: null, tourDone: {}, saved: { u_guest: ['e_jazz'] } }),

        /** Live mode: put the Firebase-authenticated user (from users/{uid}) into the session. No password is kept. */
        adoptLiveUser: (u) => set((s) => ({
          users: [...s.users.filter((x) => x.id !== u.id), { ...u, password: undefined }],
          meId: u.id,
          profileDone: { ...s.profileDone, [u.id]: s.profileDone[u.id] ?? u.interests.length > 0 },
        })),
      };
    },
    {
      name: 'cookout-app-v2',
      storage: createJSONStorage(() => AsyncStorage),
      version: 5,
      // Live builds keep only preferences on the device; everything else comes fresh from the server
      // (so messages, tickets and other people's names are never left in plain on-device storage).
      partialize: (s) => (LIVE
        ? { meId: s.meId, seenIntro: s.seenIntro, profileDone: s.profileDone, tourDone: s.tourDone, hostOnboarded: s.hostOnboarded, themePref: s.themePref }
        : { ...s, toast: null }) as State & Actions,
      // v3 added follows, pickup slots, diet tags and waitlists; v4 volunteers' forms, pros and bookings; v5 trust badges and co-hosts:
      // refresh the on-device demo data, keep the session.
      migrate: (persisted) => keepMyStuff(persisted as Partial<State>, initialData()) as State & Actions,
      // If the saved copy can't be read (corrupt or too big), start clean rather than sit on a blank screen.
      onRehydrateStorage: () => (state, error) => {
        if (error) { hydrationGaveUp(); useApp.setState({ ...initialData(), meId: null }); return; }
        // Never stay "signed in" as an account that isn't on this phone any more: that sent the app round in circles.
        const s = state ?? useApp.getState();
        if (s.meId && !s.users.some((u) => u.id === s.meId)) useApp.setState({ meId: null });
      },
    },
  ),
  shallow,
);

// ---------- selectors ----------
export const useMe = () => useApp((s) => s.users.find((u) => u.id === s.meId) ?? null);
export const useUser = (id?: string) => useApp((s) => s.users.find((u) => u.id === id));
export const useEvent = (id?: string) => useApp((s) => s.events.find((e) => e.id === id));
export const isLive = (e: CookoutEvent) => e.status === 'approved' && new Date(e.end).getTime() > Date.now();
export const isFeatured = (e: CookoutEvent) => !!e.featuredUntil && new Date(e.featuredUntil).getTime() > Date.now();
/**
 * A food truck showing on the map right now: the host is sharing its spot (even if they rolled up before the listed
 * start), the event hasn't ended, and a live-GPS spot is still inside its rolling 20-minute lease.
 */
export const isTruckOut = (e: CookoutEvent, now = Date.now()) =>
  e.category === 'Food Truck' && e.status === 'approved' && new Date(e.end).getTime() > now && !!e.truck?.live &&
  (!e.truck.holdUntil || new Date(e.truck.holdUntil).getTime() > now);
/** Food trucks coming out later today (for "No trucks out yet"). */
export const isTruckLaterToday = (e: CookoutEvent, now = new Date()) => {
  const s = new Date(e.start);
  return e.category === 'Food Truck' && e.status === 'approved' && s.getTime() > now.getTime() && s.toDateString() === now.toDateString() && !isTruckOut(e, now.getTime());
};

export const PLAN_FEATURES: Record<Plan, { label: string; perks: string[] }> = {
  free: { label: 'Free', perks: ['3 events', 'Free RSVPs', 'Messages with guests'] },
  silver: { label: 'Silver', perks: ['Everything in Free', 'Unlimited events', 'Live RSVP tracking'] },
  gold: { label: 'Gold', perks: ['Everything in Silver', 'Sell plates & tickets', 'Take donations', 'Payouts to your bank'] },
  platinum: { label: 'Platinum', perks: ['Everything in Gold', 'Volunteer roles & shifts', 'Guest lists & check-in'] },
};

/** Monthly prices by host type. TODO(confirm): placeholder numbers — replace with the real price sheet / Play Console SKUs. */
export const PLAN_PRICES: Record<User['hostType'], Record<Exclude<Plan, 'free'>, number>> = {
  individual: { silver: 4.99, gold: 9.99, platinum: 14.99 },
  group: { silver: 9.99, gold: 19.99, platinum: 29.99 },
  commercial: { silver: 19.99, gold: 39.99, platinum: 59.99 },
};

export const planAllows = (plan: Plan, feature: 'unlimited' | 'liveRsvp' | 'sales' | 'donations' | 'volunteers' | 'guestList') => {
  const rank = { free: 0, silver: 1, gold: 2, platinum: 3 }[plan];
  const need = { unlimited: 1, liveRsvp: 1, sales: 2, donations: 2, volunteers: 3, guestList: 3 }[feature];
  return rank >= need;
};

export const BOOST_OPTIONS = [
  { days: 3, price: 9.99 },
  { days: 7, price: 19.99 },
  { days: 14, price: 34.99 },
];
