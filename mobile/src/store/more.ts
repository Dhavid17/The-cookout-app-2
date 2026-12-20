/**
 * Friends, the host's team (co-hosts), trust badges, the offline door list and wallet passes.
 * Kept apart from the main store so the main store's saved data and its upgrade path stay as they are.
 * Live builds call Cloud Functions (services/api2.ts) and the listeners in live.ts fill this store;
 * demo builds do the same work on the phone.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import { createWithEqualityFn } from 'zustand/traditional';
import { createJSONStorage, persist } from 'zustand/middleware';
import { uid } from '@/lib/format';
import { LIVE } from '@/services/config';
import { api2, type DoorTicket } from '@/services/api2';
import { friendlyError } from '@/services/remote';
import { useApp } from './app';
import type { Badge, Cohost, CohostRole, Credential, Friendship, NotifType, SellerType } from '@/data/types';

export type { DoorTicket };
export type ScanStatus = 'ok' | 'already' | 'wrong-event' | 'not-found' | 'refunded' | 'error';
export type ScanResult = { status: ScanStatus; name?: string; lines?: { name: string; qty: number }[]; kind?: string; offline?: boolean };

const nowIso = () => new Date().toISOString();
export const pairId = (a: string, b: string) => [a, b].sort().join('__');
const meId = () => useApp.getState().meId;
const toast = (t: string, kind: 'ok' | 'error' = 'ok') => useApp.getState().showToast(t, kind);
const isOffline = (e: unknown) => /unavailable|deadline|network|internal/i.test(String((e as { code?: string }).code ?? (e as Error).message ?? ''));

/** Demo builds: drop a notification in someone's inbox, as the server would. */
function demoNotify(userId: string, type: NotifType, title: string, body: string, href?: string) {
  if (LIVE) return;
  useApp.setState((s) => ({ notifications: [{ id: uid('n_'), userId, type, title, body, at: nowIso(), read: false, href }, ...s.notifications] }));
}

const seedFriends = (): Friendship[] => (LIVE ? [] : [
  { id: pairId('u_guest', 'u_tasha'), members: ['u_guest', 'u_tasha'].sort(), from: 'u_tasha', to: 'u_guest', status: 'accepted', createdAt: '2026-11-02T18:00:00.000Z' },
  { id: pairId('u_guest', 'u_marcus'), members: ['u_guest', 'u_marcus'].sort(), from: 'u_guest', to: 'u_marcus', status: 'accepted', createdAt: '2026-11-10T18:00:00.000Z' },
  { id: pairId('u_guest', 'u_bree'), members: ['u_bree', 'u_guest'], from: 'u_bree', to: 'u_guest', status: 'pending', createdAt: '2026-12-01T18:00:00.000Z' },
]);

type MoreState = {
  friends: Friendship[];
  /** Live builds: eventId → friend uids going (from users/{me}/friendsGoing). Demo builds work it out from tickets. */
  friendsGoing: Record<string, string[]>;
  credentials: Credential[];
  doorCache: Record<string, { at: string; tickets: DoorTicket[] }>;
  /** Scans made with no signal, waiting to be sent. */
  doorQueue: Record<string, { code: string; at: string }[]>;
};

type MoreActions = {
  addFriend: (by: { uid?: string; email?: string }) => Promise<'pending' | 'accepted' | null>;
  respondFriend: (otherId: string, accept: boolean) => Promise<void>;
  removeFriend: (otherId: string) => Promise<void>;
  inviteFriends: (eventId: string, uids: string[]) => Promise<number>;
  setShowGoing: (v: boolean) => void;
  setSellerType: (t: SellerType) => void;
  startIdCheck: () => Promise<void>;
  submitCredential: (c: { kind: Badge; docUri: string; number?: string; issuer?: string; expires?: string }) => Promise<boolean>;
  reviewCredential: (userId: string, kind: Badge, approve: boolean, note?: string) => Promise<void>;
  addCohost: (eventId: string, email: string, role: CohostRole) => Promise<boolean>;
  removeCohost: (eventId: string, userId: string) => Promise<void>;
  loadDoor: (eventId: string) => Promise<boolean>;
  scan: (eventId: string, code: string) => Promise<ScanResult>;
  syncDoor: (eventId: string) => Promise<number>;
  addToWallet: (ticketId: string) => Promise<void>;
};

const patchEvent = (id: string, f: (e: import('@/data/types').CookoutEvent) => import('@/data/types').CookoutEvent) =>
  useApp.setState((s) => ({ events: s.events.map((e) => (e.id === id ? f(e) : e)) }));

function demoDoorList(eventId: string): DoorTicket[] {
  const { tickets, users } = useApp.getState();
  return tickets.filter((t) => t.eventId === eventId && !t.refundedAt).map((t) => ({
    code: t.code, name: users.find((u) => u.id === t.userId)?.name ?? 'Guest', kind: t.kind,
    lines: t.lines.map((l) => ({ name: l.name, qty: l.qty })), checkedInAt: t.checkedInAt ?? null,
  }));
}

export const useMore = createWithEqualityFn<MoreState & MoreActions>()(
  persist(
    (set, get) => ({
      friends: seedFriends(),
      friendsGoing: {},
      credentials: [],
      doorCache: {},
      doorQueue: {},

      addFriend: async (by) => {
        const me = meId(); if (!me) return null;
        if (LIVE) {
          try { const r = await api2.addFriend(by); toast(r.status === 'accepted' ? 'You’re now friends' : 'Friend request sent'); return r.status; } catch (e) { toast(friendlyError(e), 'error'); return null; }
        }
        const other = by.uid ?? useApp.getState().users.find((u) => u.email.toLowerCase() === (by.email ?? '').trim().toLowerCase())?.id;
        if (!other) { toast('No Cookout account uses that email.', 'error'); return null; }
        if (other === me) { toast('That’s you.', 'error'); return null; }
        const id = pairId(me, other);
        const f = get().friends.find((x) => x.id === id);
        if (f?.status === 'accepted') return 'accepted';
        if (f?.status === 'pending' && f.from === other) { await get().respondFriend(other, true); return 'accepted'; }
        set((s) => ({ friends: [...s.friends.filter((x) => x.id !== id), { id, members: [me, other].sort(), from: me, to: other, status: 'pending', createdAt: nowIso() }] }));
        const name = useApp.getState().users.find((u) => u.id === me)?.name ?? 'Someone';
        demoNotify(other, 'follow', 'Friend request', `${name} wants to be friends on Cookout.`, '/friends');
        toast('Friend request sent');
        return 'pending';
      },

      respondFriend: async (other, accept) => {
        const me = meId(); if (!me) return;
        const id = pairId(me, other);
        set((s) => ({ friends: accept ? s.friends.map((x) => (x.id === id ? { ...x, status: 'accepted' } : x)) : s.friends.filter((x) => x.id !== id) }));
        if (LIVE) { try { await api2.respondFriend({ uid: other, accept }); } catch (e) { toast(friendlyError(e), 'error'); } return; }
        if (accept) demoNotify(other, 'follow', 'Friend request accepted', `${useApp.getState().users.find((u) => u.id === me)?.name ?? 'Someone'} accepted your request.`, '/friends');
      },

      removeFriend: async (other) => {
        const me = meId(); if (!me) return;
        set((s) => ({ friends: s.friends.filter((x) => x.id !== pairId(me, other)) }));
        if (LIVE) await api2.removeFriend({ uid: other }).catch((e) => toast(friendlyError(e), 'error'));
      },

      inviteFriends: async (eventId, uids) => {
        if (!uids.length) return 0;
        if (LIVE) {
          try { const r = await api2.inviteFriend({ eventId, uids }); toast(`Invite sent to ${r.sent} ${r.sent === 1 ? 'friend' : 'friends'}`); return r.sent; } catch (e) { toast(friendlyError(e), 'error'); return 0; }
        }
        const { users, events, meId: me } = useApp.getState();
        const ev = events.find((e) => e.id === eventId);
        const name = users.find((u) => u.id === me)?.name ?? 'A friend';
        uids.forEach((u) => demoNotify(u, 'request', `${name} invited you`, `Come to ${ev?.title ?? 'a cookout'}.`, `/event/${eventId}`));
        toast(`Invite sent to ${uids.length} ${uids.length === 1 ? 'friend' : 'friends'}`);
        return uids.length;
      },

      setShowGoing: (v) => { useApp.getState().updateMe({ showGoing: v }); },
      setSellerType: (t) => { useApp.getState().updateMe({ sellerType: t }); },

      startIdCheck: async () => {
        if (LIVE) {
          try {
            const r = await api2.startIdCheck({});
            if (r.already) { toast('You’re already verified'); return; }
            if (r.url) await Linking.openURL(r.url);
          } catch (e) { toast(friendlyError(e), 'error'); }
          return;
        }
        // Demo: the real check happens on Stripe's page; here it passes after a moment.
        toast('Checking your ID…');
        await new Promise((r) => setTimeout(r, 900));
        useApp.getState().updateMe({ idVerified: true });
        const me = meId();
        if (me) demoNotify(me, 'system', 'ID verified', 'Your ID check passed. Guests now see the Verified badge on your events.', '/trust');
        toast('ID verified');
      },

      submitCredential: async (c) => {
        const me = meId(); if (!me) return false;
        let docUri = c.docUri;
        if (LIVE) {
          try {
            const { uploadMedia, isRemote } = await import('@/services/upload');
            if (!isRemote(docUri)) docUri = await uploadMedia(docUri, 'credentials');
            await api2.submitCredential({ ...c, docUri });
          } catch (e) { toast(friendlyError(e), 'error'); return false; }
        }
        set((s) => ({ credentials: [...s.credentials.filter((x) => !(x.uid === me && x.kind === c.kind)), { ...c, docUri, uid: me, status: 'pending', submittedAt: nowIso() }] }));
        if (!LIVE) useApp.getState().users.filter((u) => u.role === 'admin').forEach((a) => demoNotify(a.id, 'admin', 'Credential to review', `${useApp.getState().users.find((u) => u.id === me)?.name} sent a document.`, '/admin/moderation'));
        toast('Sent for review. We’ll let you know.');
        return true;
      },

      reviewCredential: async (userId, kind, approve, note) => {
        if (LIVE) {
          try { await api2.adminReviewCredential({ uid: userId, kind, decision: approve ? 'approve' : 'reject', note }); } catch (e) { toast(friendlyError(e), 'error'); return; }
        }
        set((s) => ({ credentials: s.credentials.map((x) => (x.uid === userId && x.kind === kind ? { ...x, status: approve ? 'approved' : 'rejected', note } : x)) }));
        if (!LIVE) {
          useApp.setState((s) => ({ users: s.users.map((u) => (u.id === userId ? { ...u, badges: approve ? [...new Set([...(u.badges ?? []), kind])] : (u.badges ?? []).filter((b) => b !== kind) } : u)) }));
          demoNotify(userId, 'system', approve ? 'Badge added' : 'Document not accepted', approve ? `Your ${BADGE_LABEL[kind].toLowerCase()} was approved.` : `Your ${BADGE_LABEL[kind].toLowerCase()} wasn’t accepted${note ? `: ${note}` : '.'}`, '/trust');
        }
        toast(approve ? 'Approved' : 'Rejected');
      },

      addCohost: async (eventId, email, role) => {
        if (LIVE) {
          try {
            const r = await api2.addCohost({ eventId, email: email.trim(), role });
            patchEvent(eventId, (e) => ({ ...e, cohosts: [...(e.cohosts ?? []).filter((x) => x.uid !== r.uid), { uid: r.uid, role: r.role, name: r.name }] }));
            toast(`${r.name} added`);
            return true;
          } catch (e) { toast(friendlyError(e), 'error'); return false; }
        }
        const { users, events, meId: me } = useApp.getState();
        const ev = events.find((e) => e.id === eventId);
        const who = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
        if (!ev || ev.hostId !== me) { toast('Only the host can add co-hosts.', 'error'); return false; }
        if (!who) { toast('No Cookout account uses that email. Ask them to sign up first.', 'error'); return false; }
        if (who.id === me) { toast('You’re already the host.', 'error'); return false; }
        const list: Cohost[] = [...(ev.cohosts ?? []).filter((x) => x.uid !== who.id), { uid: who.id, role, name: who.name }];
        if (list.length > 10) { toast('Up to 10 co-hosts per event.', 'error'); return false; }
        patchEvent(eventId, (e) => ({ ...e, cohosts: list }));
        demoNotify(who.id, 'request', 'You’re on the team', `You were added to ${ev.title} as ${role === 'manager' ? 'a co-host' : 'door help'}.`, `/hosting/scan/${eventId}`);
        toast(`${who.name} added`);
        return true;
      },

      removeCohost: async (eventId, userId) => {
        patchEvent(eventId, (e) => ({ ...e, cohosts: (e.cohosts ?? []).filter((x) => x.uid !== userId) }));
        if (LIVE) await api2.removeCohost({ eventId, uid: userId }).catch((e) => toast(friendlyError(e), 'error'));
      },

      loadDoor: async (eventId) => {
        try {
          const list = LIVE ? await api2.doorList({ eventId }) : { at: nowIso(), tickets: demoDoorList(eventId) };
          // Keep check-ins made offline that the server hasn't heard about yet.
          const queued = new Set((get().doorQueue[eventId] ?? []).map((q) => q.code));
          const tickets = list.tickets.map((t) => (queued.has(t.code) && !t.checkedInAt ? { ...t, checkedInAt: get().doorQueue[eventId]!.find((q) => q.code === t.code)!.at } : t));
          set((s) => ({ doorCache: { ...s.doorCache, [eventId]: { at: list.at, tickets } } }));
          return true;
        } catch { return false; }
      },

      scan: async (eventId, raw) => {
        const code = raw.trim().toUpperCase();
        const fromCache = (): ScanResult => {
          const cache = get().doorCache[eventId];
          const t = cache?.tickets.find((x) => x.code === code);
          if (!cache) return { status: 'error' };
          if (!t) return { status: 'not-found', offline: true };
          if (t.checkedInAt) return { status: 'already', name: t.name, lines: t.lines, kind: t.kind, offline: true };
          const at = nowIso();
          set((s) => ({
            doorCache: { ...s.doorCache, [eventId]: { ...cache, tickets: cache.tickets.map((x) => (x.code === code ? { ...x, checkedInAt: at } : x)) } },
            doorQueue: { ...s.doorQueue, [eventId]: [...(s.doorQueue[eventId] ?? []), { code, at }] },
          }));
          return { status: 'ok', name: t.name, lines: t.lines, kind: t.kind, offline: true };
        };
        if (!LIVE) {
          const r = await useApp.getState().checkIn(eventId, code);
          const t = r.ticket;
          if (r.status === 'ok' || r.status === 'already') {
            set((s) => {
              const cache = s.doorCache[eventId];
              return cache ? { doorCache: { ...s.doorCache, [eventId]: { ...cache, tickets: cache.tickets.map((x) => (x.code === code ? { ...x, checkedInAt: x.checkedInAt ?? nowIso() } : x)) } } } : {};
            });
          }
          return { status: r.status, name: r.name ?? (t ? useApp.getState().users.find((u) => u.id === t.userId)?.name : undefined), lines: t?.lines.map((l) => ({ name: l.name, qty: l.qty })), kind: t?.kind };
        }
        try {
          const { api } = await import('@/services/api');
          const r = await api.checkIn({ eventId, code });
          const cached = get().doorCache[eventId]?.tickets.find((x) => x.code === code);
          if (r.status === 'ok' && cached) set((s) => ({ doorCache: { ...s.doorCache, [eventId]: { ...s.doorCache[eventId]!, tickets: s.doorCache[eventId]!.tickets.map((x) => (x.code === code ? { ...x, checkedInAt: nowIso() } : x)) } } }));
          if ((get().doorQueue[eventId] ?? []).length) void get().syncDoor(eventId);
          return { status: r.status, name: r.name ?? cached?.name, lines: cached?.lines, kind: cached?.kind };
        } catch (e) {
          if (isOffline(e)) return fromCache();
          toast(friendlyError(e), 'error');
          return { status: 'error' };
        }
      },

      syncDoor: async (eventId) => {
        const queue = get().doorQueue[eventId] ?? [];
        if (!queue.length) return 0;
        if (!LIVE) { set((s) => ({ doorQueue: { ...s.doorQueue, [eventId]: [] } })); return queue.length; }
        try {
          await api2.checkInBatch({ eventId, scans: queue.slice(0, 500) });
          set((s) => ({ doorQueue: { ...s.doorQueue, [eventId]: (s.doorQueue[eventId] ?? []).slice(queue.length) } }));
          return queue.length;
        } catch { return 0; }
      },

      addToWallet: async (ticketId) => {
        const platform = Platform.OS === 'ios' ? 'apple' : 'google';
        const name = platform === 'apple' ? 'Apple Wallet' : 'Google Wallet';
        if (!LIVE) { toast(`${name} passes switch on once the app is connected to its backend.`); return; }
        try {
          const r = await api2.walletPass({ ticketId, platform });
          await Linking.openURL(r.url);
        } catch (e) {
          const code = String((e as { code?: string }).code ?? '');
          toast(code.includes('unavailable') ? `${name} isn’t switched on yet. Your QR code works at the door.` : friendlyError(e), 'error');
        }
      },
    }),
    {
      name: 'cookout-more',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ friends: s.friends, credentials: s.credentials, doorCache: s.doorCache, doorQueue: s.doorQueue }),
    },
  ),
);

export const BADGE_LABEL: Record<Badge, string> = {
  cottage: 'Cottage food registered',
  handler: 'Food handler card',
  truck: 'Truck permit',
  kitchen: 'Licensed kitchen',
};

export const SELLER_TYPES: { value: SellerType; label: string; sub: string; needs: Badge[] }[] = [
  { value: 'cottage', label: 'Home cook', sub: 'Plates from my home kitchen. Most states call this cottage food or a home kitchen operation.', needs: ['cottage', 'handler'] },
  { value: 'licensed', label: 'Licensed kitchen', sub: 'A restaurant, commissary or commercial kitchen I rent.', needs: ['kitchen', 'handler'] },
  { value: 'truck', label: 'Food truck', sub: 'A mobile food unit with a health permit.', needs: ['truck', 'handler'] },
  { value: 'caterer', label: 'Caterer', sub: 'I cook for events from a licensed space.', needs: ['kitchen', 'handler'] },
  { value: 'none', label: 'Not selling food', sub: 'Free events, potlucks, music or sports.', needs: [] },
];

/** Accepted friends' ids for the signed-in user. */
export const useFriendIds = () => {
  const me = useApp((s) => s.meId);
  const friends = useMore((s) => s.friends);
  return friends.filter((f) => f.status === 'accepted' && me && f.members.includes(me)).map((f) => f.members.find((m) => m !== me)!);
};

/** Friends with a plate, ticket or RSVP for this event (respecting "show where I'm going"). */
export function useFriendsGoing(eventId?: string) {
  const ids = useFriendIds();
  const live = useMore((s) => (eventId ? s.friendsGoing[eventId] : undefined));
  const users = useApp((s) => s.users);
  const tickets = useApp((s) => s.tickets);
  const priv = useApp((s) => s.events.find((e) => e.id === eventId)?.isPrivate);
  if (!eventId || priv) return [];
  const going = LIVE ? new Set(live ?? []) : new Set(tickets.filter((t) => t.eventId === eventId && !t.refundedAt).map((t) => t.userId));
  return ids.filter((id) => going.has(id) && users.find((u) => u.id === id)?.showGoing !== false).map((id) => users.find((u) => u.id === id)).filter(Boolean) as import('@/data/types').User[];
}

// Signing out (or switching account) drops anything tied to the previous account.
// Called once from the root layout (not at import time, so the stores can import each other).
let watching = false;
export function watchAccount() {
  if (watching) return;
  watching = true;
  let lastMe = useApp.getState().meId;
  useApp.subscribe((s) => {
    if (s.meId === lastMe) return;
    const was = lastMe;
    lastMe = s.meId;
    if (!was) return; // first load of a saved session: keep the offline door list
    useMore.setState(LIVE ? { friends: [], friendsGoing: {}, credentials: [], doorCache: {} } : { friendsGoing: {}, doorCache: {} });
  });
}
