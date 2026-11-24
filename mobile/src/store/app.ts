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
import { SERVICE_FEE, ticketCode, uid } from '@/lib/format';
import * as seed from '@/data/seed';
import { LIVE } from '@/services/config';
import { cancelAllReminders, cancelEventReminders, disablePushForAccount, localAlert, scheduleEventReminders } from '@/services/notifications';
import type {
  AppNotification, CookoutEvent, JoinRequest, NotifType, Plan, Report, Review, SupportTicket, Thread, Ticket, TruckLocation, User, VolunteerRole,
} from '@/data/types';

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
};

type Actions = {
  completeIntro: () => void;
  signIn: (email: string, password: string) => Result;
  signUp: (name: string, email: string, password: string) => Result;
  signInWithProvider: (provider: 'google' | 'apple') => Result;
  resetPassword: (email: string) => Result;
  signOut: () => void;
  completeProfile: (p: ProfileInput) => void;
  setTourDone: (key: string, done: boolean) => void;
  setTheme: (t: ThemePref) => void;
  updateMe: (patch: Partial<User>) => void;
  deleteAccount: () => void;

  toggleSave: (eventId: string) => void;
  purchase: (eventId: string, lines: { itemId: string; qty: number }[], donation?: number, slotId?: string) => Ticket | null;
  toggleFollow: (hostId: string) => void;
  toggleWaitlist: (eventId: string) => void;
  restock: (eventId: string, itemId: string, add: number) => void;
  toggleRsvp: (eventId: string) => void;
  requestJoin: (eventId: string, note: string) => void;
  respondRequest: (id: string, accept: boolean) => void;
  checkIn: (eventId: string, code: string) => { status: 'ok' | 'already' | 'wrong-event' | 'not-found'; ticket?: Ticket };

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

  becomeHost: (a: HostAnswers) => string;
  startTrial: () => void;
  setPlan: (plan: Plan) => void;
  checkTrial: () => void;
  connectStripe: () => void;
  saveEvent: (e: Partial<CookoutEvent> & { id?: string }, submit: boolean) => string;
  cancelEvent: (id: string) => void;
  promote: (eventId: string, days: number) => void;
  setTruck: (eventId: string, loc: TruckLocation | null) => void;
  addVolunteerRole: (eventId: string, r: Omit<VolunteerRole, 'id' | 'takenBy'>) => void;
  toggleVolunteer: (eventId: string, roleId: string) => void;

  reviewEvent: (id: string, decision: 'approve' | 'changes' | 'reject', note?: string) => void;
  setSuspended: (userId: string, suspended: boolean) => void;
  setRole: (userId: string, role: User['role']) => void;
  resetDemo: () => void;
  adoptLiveUser: (u: User) => void;
};

const initialData = () => ({
  users: seed.seedUsers,
  events: seed.seedEvents,
  tickets: seed.seedTickets,
  requests: seed.seedRequests,
  reviews: seed.seedReviews,
  threads: seed.seedThreads,
  notifications: seed.seedNotifications,
  reports: seed.seedReports,
  support: [] as SupportTicket[],
});

const nowIso = () => new Date().toISOString();

/** Shallow equality by default so selectors may return derived arrays/objects without re-render loops. */
export const useApp = createWithEqualityFn<State & Actions>()(
  persist(
    (set, get) => {
      const me = () => get().users.find((u) => u.id === get().meId) ?? null;

      /** Respect each user's notification switches (Settings → Notifications). */
      const notify = (userId: string, type: NotifType, title: string, body: string, href?: string) => {
        const u = get().users.find((x) => x.id === userId);
        if (!u) return;
        const map: Partial<Record<NotifType, keyof User['notif']>> = { message: 'messages', eventChange: 'eventChanges', reminder: 'eventChanges', waitlist: 'eventChanges', nearby: 'nearby', follow: 'nearby', request: 'requests' };
        const key = map[type];
        if (key && !u.notif[key]) return;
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

        completeIntro: () => set({ seenIntro: true }),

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
            stripeConnected: false, blocked: [], joinedAt: nowIso(),
          };
          set((s) => ({ users: [...s.users, u], meId: u.id }));
          return { ok: true };
        },

        signInWithProvider: (provider) => {
          if (LIVE) return { ok: false, error: 'Google/Apple sign-in needs OAuth client IDs configured.' };
          // Real flow: expo-auth-session (Google) / expo-apple-authentication → Firebase credential.
          const email = provider === 'apple' ? 'apple-user@privaterelay.appleid.com' : 'google-user@gmail.com';
          const existing = get().users.find((x) => x.email === email);
          if (existing) { set({ meId: existing.id }); return { ok: true }; }
          return get().signUp(provider === 'apple' ? 'Apple user' : 'Google user', email, uid());
        },

        resetPassword: (email) => {
          if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: 'Enter a valid email address.' };
          return { ok: true }; // Firebase: sendPasswordResetEmail(auth, email)
        },

        signOut: () => { disablePushForAccount(); cancelAllReminders(); set({ meId: null }); },

        completeProfile: (p) => {
          const id = get().meId; if (!id) return;
          set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, ...p } : u)), profileDone: { ...s.profileDone, [id]: true } }));
          notify(id, 'system', 'Welcome to The Cookout', 'Your feed is tuned to what you like. Save events to find them later.');
        },

        setTourDone: (key, done) => set((s) => ({ tourDone: { ...s.tourDone, [`${s.meId}:${key}`]: done } })),
        setTheme: (themePref) => set({ themePref }),
        updateMe: (patch) => set((s) => ({ users: s.users.map((u) => (u.id === s.meId ? { ...u, ...patch } : u)) })),

        deleteAccount: () => {
          const id = get().meId; if (!id) return;
          cancelAllReminders();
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
          set((s) => {
            const list = s.saved[id] ?? [];
            return { saved: { ...s.saved, [id]: list.includes(eventId) ? list.filter((x) => x !== eventId) : [eventId, ...list] } };
          });
        },

        purchase: (eventId, lines, donation = 0, slotId) => {
          const u = me(); const ev = get().events.find((e) => e.id === eventId);
          if (!u || !ev) return null;
          const slot = slotId ? ev.pickupSlots?.find((x) => x.id === slotId) : undefined;
          if (slotId && (!slot || slot.taken >= slot.capacity)) return null; // slot filled while the guest was choosing
          const items = lines.filter((l) => l.qty > 0).map((l) => {
            const it = ev.items.find((i) => i.id === l.itemId)!;
            return { itemId: it.id, name: it.name, qty: Math.min(l.qty, it.qty - it.sold), unitPrice: it.price };
          }).filter((l) => l.qty > 0);
          if (!items.length && !donation) return null;
          const count = items.reduce((a, l) => a + l.qty, 0);
          const subtotal = items.reduce((a, l) => a + l.qty * l.unitPrice, 0) + donation;
          const fee = count * SERVICE_FEE;
          const t: Ticket = { id: uid('t_'), code: ticketCode(), eventId, userId: u.id, kind: 'paid', lines: items, subtotal, fee, total: subtotal + fee, createdAt: nowIso(), slotId: slot?.id, slotStart: slot?.start };
          set((s) => ({ tickets: [t, ...s.tickets] }));
          patchEvent(eventId, (e) => ({
            ...e,
            items: e.items.map((i) => { const l = items.find((x) => x.itemId === i.id); return l ? { ...i, sold: i.sold + l.qty } : i; }),
            pickupSlots: e.pickupSlots?.map((x) => (x.id === slot?.id ? { ...x, taken: x.taken + 1 } : x)),
            waitlist: e.waitlist?.filter((x) => x !== u.id),
          }));
          remind(eventId);
          notify(ev.hostId, 'order', 'New order', `${u.name} bought ${count} ${count === 1 ? 'item' : 'items'} for ${ev.title}.`, `/hosting/manage/${ev.id}`);
          return t;
        },

        toggleFollow: (hostId) => {
          const u = me(); if (!u || hostId === u.id) return;
          const list = u.following ?? [];
          const on = !list.includes(hostId);
          get().updateMe({ following: on ? [...list, hostId] : list.filter((x) => x !== hostId) });
          if (on) notify(hostId, 'follow', 'New follower', `${u.name} follows you now and will hear about your next cookout.`, `/hosts/${hostId}`);
        },

        toggleWaitlist: (eventId) => {
          const u = me(); if (!u) return;
          patchEvent(eventId, (e) => {
            const list = e.waitlist ?? [];
            return { ...e, waitlist: list.includes(u.id) ? list.filter((x) => x !== u.id) : [...list, u.id] };
          });
        },

        restock: (eventId, itemId, add) => {
          const ev = get().events.find((e) => e.id === eventId); if (!ev || add <= 0) return;
          const it = ev.items.find((i) => i.id === itemId); if (!it) return;
          patchEvent(eventId, (e) => ({ ...e, items: e.items.map((i) => (i.id === itemId ? { ...i, qty: i.qty + Math.floor(add) } : i)), waitlist: [] }));
          (ev.waitlist ?? []).forEach((w) => notify(w, 'waitlist', 'Back in stock', `${ev.title}: ${it.name} is available again. Grab yours before it goes.`, `/event/${ev.id}`));
        },

        toggleRsvp: (eventId) => {
          const u = me(); const ev = get().events.find((e) => e.id === eventId); if (!u || !ev) return;
          const going = ev.rsvps.includes(u.id);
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
          if (get().requests.some((r) => r.eventId === eventId && r.userId === u.id && r.status === 'pending')) return;
          set((s) => ({ requests: [{ id: uid('jr_'), eventId, userId: u.id, note, status: 'pending', createdAt: nowIso() }, ...s.requests] }));
          notify(ev.hostId, 'request', 'New request to join', `${u.name} asked to come to ${ev.title}.`, `/hosting/manage/${ev.id}`);
        },

        respondRequest: (id, accept) => {
          const r = get().requests.find((x) => x.id === id); if (!r) return;
          const ev = get().events.find((e) => e.id === r.eventId);
          set((s) => ({ requests: s.requests.map((x) => (x.id === id ? { ...x, status: accept ? 'accepted' : 'declined' } : x)) }));
          notify(r.userId, 'request', accept ? 'You’re in!' : 'Request declined', accept ? `${ev?.title}: the host said yes. Grab your seat now.` : `${ev?.title}: the host couldn’t fit you this time.`, `/event/${r.eventId}`);
        },

        checkIn: (eventId, code) => {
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
          set((s) => ({ reviews: [{ id: uid('r_'), eventId, hostId: ev.hostId, userId: u.id, rating, text, status: 'pending', createdAt: nowIso() }, ...s.reviews] }));
          admins().forEach((a) => notify(a.id, 'admin', 'Review to check', `${u.name} reviewed ${ev.title}.`, '/admin/moderation'));
        },

        moderateReview: (id, approve) => {
          const r = get().reviews.find((x) => x.id === id); if (!r) return;
          set((s) => ({ reviews: s.reviews.map((x) => (x.id === id ? { ...x, status: approve ? 'approved' : 'rejected' } : x)) }));
          if (approve) notify(r.hostId, 'review', 'New review', `You got a ${r.rating}-star review.`, `/hosts/${r.hostId}`);
        },

        openThread: (otherId) => {
          const id = get().meId!;
          const t = get().threads.find((x) => x.members.includes(id) && x.members.includes(otherId));
          if (t) return t.id;
          const nt: Thread = { id: uid('th_'), members: [id, otherId], messages: [], readBy: {} };
          set((s) => ({ threads: [nt, ...s.threads] }));
          return nt.id;
        },

        sendMessage: (threadId, text) => {
          const u = me(); if (!u || !text.trim()) return;
          const th = get().threads.find((t) => t.id === threadId); if (!th) return;
          const other = th.members.find((m) => m !== u.id)!;
          const blockedByOther = get().users.find((x) => x.id === other)?.blocked.includes(u.id);
          set((s) => ({
            threads: s.threads.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, { id: uid('m_'), from: u.id, text: text.trim(), at: nowIso() }], readBy: { ...t.readBy, [u.id]: nowIso() } } : t)),
          }));
          if (!blockedByOther) notify(other, 'message', u.name, text.trim().slice(0, 90), `/chat/${threadId}`);
        },

        markThreadRead: (threadId) => set((s) => ({ threads: s.threads.map((t) => (t.id === threadId ? { ...t, readBy: { ...t.readBy, [s.meId!]: nowIso() } } : t)) })),

        markNotifRead: (id) => set((s) => ({ notifications: s.notifications.map((n) => (n.userId === s.meId && (!id || n.id === id) ? { ...n, read: true } : n)) })),

        toggleBlock: (userId) => {
          const u = me(); if (!u) return;
          get().updateMe({ blocked: u.blocked.includes(userId) ? u.blocked.filter((x) => x !== userId) : [...u.blocked, userId] });
        },

        report: (r) => {
          const id = get().meId!;
          set((s) => ({ reports: [{ ...r, id: uid('rp_'), reporterId: id, status: 'open', createdAt: nowIso() }, ...s.reports] }));
          admins().forEach((a) => notify(a.id, 'admin', 'New report', `${r.reason} — ${r.targetType}`, '/admin/reports'));
        },

        resolveReport: (id, status) => set((s) => ({ reports: s.reports.map((r) => (r.id === id ? { ...r, status } : r)) })),

        submitSupport: (subject, body) => {
          const id = get().meId ?? 'anon';
          set((s) => ({ support: [{ id: uid('sp_'), userId: id, subject, body, createdAt: nowIso() }, ...s.support] }));
        },

        becomeHost: (a) => {
          const u = me()!;
          get().updateMe({ role: u.role === 'admin' ? 'admin' : 'host', hostType: a.who, groupName: a.groupName });
          set((s) => ({ hostOnboarded: { ...s.hostOnboarded, [u.id]: true } }));
          const titles: Record<string, string> = { Food: 'Backyard Plate Sale', Music: 'Block Party', Sports: 'Field Day', Fundraiser: 'Fundraiser Fish Fry', 'Food Truck': 'Truck Pop-Up', Community: 'Neighborhood Cookout', Church: 'Church Fellowship Dinner' };
          return get().saveEvent({
            title: titles[a.what] ?? 'My Cookout',
            category: a.what,
            isFree: a.pay === 'free',
            donations: a.pay === 'donations',
            items: a.pay === 'plates' ? [{ id: 'i1', name: 'Plate', kind: 'plate', price: 15, qty: 50, sold: 0 }] : a.pay === 'tickets' ? [{ id: 'i1', name: 'General admission', kind: 'ticket', price: 10, qty: 100, sold: 0 }] : [],
            start: a.when,
          }, false);
        },

        startTrial: () => {
          const u = me(); if (!u || u.usedTrial) return;
          const ends = addDays(new Date(), 30);
          get().updateMe({ plan: 'platinum', trialEndsAt: ends.toISOString(), usedTrial: true });
          notify(u.id, 'system', 'Platinum is on — free for 30 days', 'No card needed. We’ll remind you 3 days before it goes back to Free.', '/hosting/plans');
        },

        setPlan: (plan) => get().updateMe({ plan, trialEndsAt: undefined }),

        checkTrial: () => {
          const u = me(); if (!u?.trialEndsAt) return;
          const end = new Date(u.trialEndsAt).getTime();
          const left = end - Date.now();
          if (left <= 0) {
            get().updateMe({ plan: 'free', trialEndsAt: undefined });
            notify(u.id, 'system', 'Your free month ended', 'You’re back on Free. Upgrade any time to keep selling plates.', '/hosting/plans');
          } else if (left < 3 * 86400000 && !get().notifications.some((n) => n.userId === u.id && n.title.startsWith('3 days left'))) {
            notify(u.id, 'system', '3 days left of Platinum', 'Your free month ends soon and you’ll go back to Free automatically.', '/hosting/plans');
          }
        },

        connectStripe: () => get().updateMe({ stripeConnected: true }), // Stripe Connect onboarding link opens in a browser in production

        saveEvent: (draft, submit) => {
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
        },

        cancelEvent: (id) => {
          const ev = get().events.find((e) => e.id === id); if (!ev) return;
          patchEvent(id, (e) => ({ ...e, status: 'cancelled', updatedAt: nowIso() }));
          const holders = new Set(get().tickets.filter((t) => t.eventId === id).map((t) => t.userId));
          cancelEventReminders(id);
          holders.forEach((h) => notify(h, 'eventChange', 'Event cancelled', `${ev.title} was cancelled. Paid plates are refunded to your card.`, `/event/${id}`));
        },

        promote: (eventId, days) => patchEvent(eventId, (e) => ({ ...e, featuredUntil: addDays(new Date(), days).toISOString() })),
        setTruck: (eventId, loc) => patchEvent(eventId, (e) => ({ ...e, truck: loc ?? (e.truck ? { ...e.truck, live: false } : undefined) })),

        addVolunteerRole: (eventId, r) => patchEvent(eventId, (e) => ({ ...e, volunteerRoles: [...e.volunteerRoles, { ...r, id: uid('v_'), takenBy: [] }] })),

        toggleVolunteer: (eventId, roleId) => {
          const u = me(); const ev = get().events.find((e) => e.id === eventId); if (!u || !ev) return;
          const role = ev.volunteerRoles.find((r) => r.id === roleId); if (!role) return;
          const has = role.takenBy.includes(u.id);
          if (!has && role.takenBy.length >= role.slots) return;
          patchEvent(eventId, (e) => ({ ...e, volunteerRoles: e.volunteerRoles.map((r) => (r.id === roleId ? { ...r, takenBy: has ? r.takenBy.filter((x) => x !== u.id) : [...r.takenBy, u.id] } : r)) }));
          if (!has) notify(ev.hostId, 'request', 'New volunteer', `${u.name} offered to help with ${role.title}.`, `/hosting/manage/${ev.id}`);
        },

        reviewEvent: (id, decision, note) => {
          const ev = get().events.find((e) => e.id === id); if (!ev) return;
          const status = decision === 'approve' ? 'approved' : decision === 'changes' ? 'changes' : 'rejected';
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

        setSuspended: (userId, suspended) => set((s) => ({ users: s.users.map((u) => (u.id === userId ? { ...u, suspended } : u)) })),
        setRole: (userId, role) => set((s) => ({ users: s.users.map((u) => (u.id === userId ? { ...u, role } : u)) })),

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
      version: 3,
      // v3 added follows, pickup slots, diet tags and waitlists: refresh the on-device demo data, keep the session.
      migrate: (persisted) => ({ ...(persisted as State), ...initialData() }) as State & Actions,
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

export const PLAN_FEATURES: Record<Plan, { label: string; perks: string[] }> = {
  free: { label: 'Free', perks: ['Up to 5 events', 'Free RSVPs', 'Messages with guests'] },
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
