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
import { purchaseHooks, useApp } from './app';
import { demoReferralReward, useCommunity } from './community';
import { showOrderStatus } from '@/services/notifications';
import type { Badge, Cohost, CohostRole, Credential, Friendship, Group, LoyaltyCard, NotifType, SellerType, Ticket } from '@/data/types';
import type { Insights } from '@/services/api2';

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
  groups: Group[];
  loyalty: LoyaltyCard[];
  /** Demo builds: page views per event and where they came from. */
  views: Record<string, { views: number; sources: Record<string, number> }>;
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
  offerSwap: (ticketId: string) => Promise<boolean>;
  cancelSwap: (ticketId: string) => Promise<void>;
  /** Demo builds only: buy the first open swap (live builds pay through Stripe, then the webhook moves the ticket). */
  buySwapDemo: (eventId: string) => Ticket | null;
  setLastCall: (eventId: string, pct: number) => Promise<void>;
  setLoyalty: (every: number) => Promise<void>;
  repeatEvent: (eventId: string, weeks: number) => Promise<string[]>;
  createGroup: (eventId: string, name: string) => Promise<string | null>;
  joinGroup: (groupId: string) => Promise<string | null>;
  leaveGroup: (groupId: string) => Promise<void>;
  logView: (eventId: string, ref?: string) => void;
  insights: (eventId: string) => Promise<Insights | null>;
  startPhoneVerify: (phone: string, channel?: 'sms' | 'whatsapp') => Promise<boolean>;
  confirmPhone: (phone: string, code: string, channel?: 'sms' | 'whatsapp') => Promise<boolean>;
  setSmsReminders: (on: boolean) => Promise<void>;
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
      groups: [],
      loyalty: LIVE ? [] : [{ hostId: 'u_smoke', uid: 'u_guest', stamps: 4, every: 5 }],
      views: {},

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

      offerSwap: async (ticketId) => {
        const t = useApp.getState().tickets.find((x) => x.id === ticketId);
        if (!t) return false;
        if (LIVE) { try { await api2.offerSwap({ ticketId }); } catch (e) { toast(friendlyError(e), 'error'); return false; } }
        else {
          const ev = useApp.getState().events.find((e) => e.id === t.eventId);
          if (!ev || t.kind !== 'paid' || t.refundedAt || t.checkedInAt) { toast('Only unused paid tickets can be swapped.', 'error'); return false; }
          if (new Date(ev.start).getTime() - Date.now() < 3600000) { toast('Swaps close an hour before the start.', 'error'); return false; }
          (ev.waitlist ?? []).forEach((u) => demoNotify(u, 'waitlist', 'A plate just opened up', `Someone can’t make ${ev.title}. Get it at face value before it goes.`, `/event/${ev.id}`));
          patchEvent(ev.id, (e) => ({ ...e, swapsOpen: (e.swapsOpen ?? 0) + 1 }));
        }
        useApp.setState((s) => ({ tickets: s.tickets.map((x) => (x.id === ticketId ? { ...x, swap: { status: 'open', at: nowIso() } } : x)) }));
        toast('Listed. You’re refunded when someone takes it.');
        return true;
      },

      cancelSwap: async (ticketId) => {
        const t = useApp.getState().tickets.find((x) => x.id === ticketId);
        if (!t?.swap) return;
        if (LIVE) { try { await api2.cancelSwap({ ticketId }); } catch (e) { toast(friendlyError(e), 'error'); return; } }
        else patchEvent(t.eventId, (e) => ({ ...e, swapsOpen: Math.max(0, (e.swapsOpen ?? 0) - 1) }));
        useApp.setState((s) => ({ tickets: s.tickets.map((x) => (x.id === ticketId ? { ...x, swap: null } : x)) }));
        toast('You’re keeping it');
      },

      buySwapDemo: (eventId) => {
        const me = meId(); if (!me || LIVE) return null;
        const t = useApp.getState().tickets.find((x) => x.eventId === eventId && x.swap?.status === 'open' && x.userId !== me && !x.refundedAt);
        if (!t) { toast('All swaps were just taken. Join the waitlist for the next one.', 'error'); return null; }
        const code = `CK-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        const moved: Ticket = { ...t, userId: me, code, swap: null, createdAt: nowIso() };
        useApp.setState((s) => ({ tickets: s.tickets.map((x) => (x.id === t.id ? moved : x)) }));
        patchEvent(eventId, (e) => ({ ...e, swapsOpen: Math.max(0, (e.swapsOpen ?? 0) - 1) }));
        demoNotify(t.userId, 'order', 'Your plate found a new home', `We refunded you $${t.total.toFixed(2)}. It can take 5 to 10 days to show.`, '/tickets');
        return moved;
      },

      setLastCall: async (eventId, pct) => {
        if (LIVE) { try { await api2.setLastCall({ eventId, pct }); } catch (e) { toast(friendlyError(e), 'error'); return; } }
        else if (pct > 0) {
          const { events, users } = useApp.getState();
          const ev = events.find((e) => e.id === eventId);
          if (ev && !ev.lastCall) {
            const left = ev.items.reduce((a, i) => a + Math.max(0, i.qty - i.sold), 0);
            users.filter((u) => u.following?.includes(ev.hostId)).forEach((u) => demoNotify(u.id, 'nearby', `Last call: ${pct}% off`, `${left} left at ${ev.title}. Grab one before they’re gone.`, `/event/${ev.id}`));
          }
        }
        patchEvent(eventId, (e) => ({ ...e, lastCall: pct > 0 ? { pct, from: e.lastCall?.from ?? nowIso() } : null }));
        toast(pct > 0 ? `Last call on: ${pct}% off` : 'Last call off');
      },

      setLoyalty: async (every) => {
        if (LIVE) { try { await api2.setLoyalty({ every }); } catch (e) { toast(friendlyError(e), 'error'); return; } }
        const me = meId();
        useApp.setState((s) => ({ users: s.users.map((u) => (u.id === me ? { ...u, loyalty: every ? { every } : null } : u)) }));
        toast(every ? `Loyalty card on: buy ${every}, get one free` : 'Loyalty card off');
      },

      repeatEvent: async (eventId, weeks) => {
        if (LIVE) { try { return (await api2.repeatEvent({ eventId, weeks })).ids; } catch (e) { toast(friendlyError(e), 'error'); return []; } }
        const { events, users, meId: me } = useApp.getState();
        const ev = events.find((e) => e.id === eventId);
        const host = users.find((u) => u.id === me);
        if (!ev || ev.hostId !== me) return [];
        if ((host?.plan ?? 'free') === 'free') {
          const made = events.filter((e) => e.hostId === me && e.status !== 'rejected').length;
          if (made + weeks > 3) { toast('Free hosts can make 3 events. Upgrade to repeat this one.', 'error'); return []; }
        }
        const len = +new Date(ev.end) - +new Date(ev.start);
        const seriesId = ev.seriesId ?? ev.id;
        const copies = Array.from({ length: weeks }, (_, i) => {
          const shift = (i + 1) * 7 * 86400000;
          const st = +new Date(ev.start) + shift;
          return {
            ...ev, id: uid('e_'), seriesId, start: new Date(st).toISOString(), end: new Date(st + len).toISOString(),
            items: ev.items.map((it) => ({ ...it, sold: 0, soldOutAt: undefined })),
            pickupSlots: ev.pickupSlots?.map((p) => ({ ...p, id: uid('s_'), taken: 0, start: new Date(+new Date(p.start) + shift).toISOString() })),
            rsvps: [], waitlist: [], waitlistCount: 0, featuredUntil: undefined, featuredFrom: undefined, lastCall: null, swapsOpen: 0, truck: undefined, createdAt: nowIso(), updatedAt: nowIso(),
          };
        });
        useApp.setState((s) => ({ events: [...s.events.map((e) => (e.id === eventId ? { ...e, seriesId } : e)), ...copies] }));
        toast(`Added ${weeks} more ${weeks === 1 ? 'week' : 'weeks'}`);
        return copies.map((c) => c.id);
      },

      createGroup: async (eventId, name) => {
        const me = meId(); if (!me) return null;
        let id = uid('g').replace(/[^A-Za-z0-9]/g, '').slice(0, 10);
        if (LIVE) { try { id = (await api2.createGroup({ eventId, name })).id; } catch (e) { toast(friendlyError(e), 'error'); return null; } }
        set((s) => ({ groups: [...s.groups.filter((g) => g.id !== id), { id, eventId, name, ownerId: me, members: [me], paid: {}, createdAt: nowIso() }] }));
        return id;
      },

      joinGroup: async (groupId) => {
        const me = meId(); if (!me) return null;
        if (LIVE) { try { return (await api2.joinGroup({ groupId })).eventId; } catch (e) { toast(friendlyError(e), 'error'); return null; } }
        const g = get().groups.find((x) => x.id === groupId);
        if (!g) { toast('That group link doesn’t work any more.', 'error'); return null; }
        if (!g.members.includes(me)) {
          set((s) => ({ groups: s.groups.map((x) => (x.id === groupId ? { ...x, members: [...x.members, me] } : x)) }));
          demoNotify(g.ownerId, 'request', `${useApp.getState().users.find((u) => u.id === me)?.name ?? 'Someone'} joined your group`, g.name, `/group/${groupId}`);
        }
        return g.eventId;
      },

      leaveGroup: async (groupId) => {
        const me = meId(); if (!me) return;
        set((s) => ({ groups: s.groups.map((x) => (x.id === groupId ? { ...x, members: x.members.filter((m) => m !== me) } : x)).filter((x) => x.members.length) }));
        if (LIVE) await api2.leaveGroup({ groupId }).catch(() => undefined);
      },

      logView: (eventId, ref = 'app') => {
        const me = meId(); const ev = useApp.getState().events.find((e) => e.id === eventId);
        if (!me || !ev || ev.hostId === me) return;
        if (LIVE) { void api2.logView({ eventId, ref }).catch(() => undefined); return; }
        set((s) => {
          const v = s.views[eventId] ?? { views: 0, sources: {} };
          return { views: { ...s.views, [eventId]: { views: v.views + 1, sources: { ...v.sources, [ref]: (v.sources[ref] ?? 0) + 1 } } } };
        });
      },

      insights: async (eventId) => {
        if (LIVE) { try { return await api2.hostInsights({ eventId }); } catch (e) { toast(friendlyError(e), 'error'); return null; } }
        const { tickets, events } = useApp.getState();
        const ev = events.find((e) => e.id === eventId);
        if (!ev) return null;
        const mine = tickets.filter((t) => t.eventId === eventId && !t.refundedAt);
        const buyers = [...new Set(mine.map((t) => t.userId))];
        const hostEvents = new Set(events.filter((e) => e.hostId === ev.hostId && e.id !== eventId && +new Date(e.start) < +new Date(ev.start)).map((e) => e.id));
        const repeat = buyers.filter((u) => tickets.some((t) => t.userId === u && hostEvents.has(t.eventId))).length;
        // Sample numbers for the demo so the screen has something to show.
        const v = get().views[eventId] ?? { views: 0, sources: {} };
        const base = { share: 38, discover: 61, map: 17, host: 9, search: 12 };
        const sources = Object.fromEntries(Object.entries(base).map(([k, n]) => [k, n + (v.sources[k] ?? 0)]));
        for (const [k, n] of Object.entries(v.sources)) if (!(k in sources)) sources[k] = n;
        const views = Object.values(sources).reduce((a, n) => a + n, 0);
        return {
          views, sources, buyers: Math.max(buyers.length, Math.round(ev.items.reduce((a, i) => a + i.sold, 0) / 1.6)), repeat: Math.max(repeat, ev.hostId === 'u_dee' ? 14 : 0),
          // The sample events have plates sold before the app's sample tickets existed; count those too.
          plates: Math.max(mine.reduce((a, t) => a + t.lines.reduce((b, l) => b + l.qty, 0), 0), ev.items.reduce((a, i) => a + i.sold, 0)),
          revenue: Math.max(mine.reduce((a, t) => a + t.subtotal, 0), ev.items.reduce((a, i) => a + i.sold * i.price, 0)), checkedIn: mine.filter((t) => t.checkedInAt).length,
        };
      },

      startPhoneVerify: async (phone, channel = 'sms') => {
        if (!/^\+[1-9]\d{7,14}$/.test(phone)) { toast('Use the full number with country code, like +15551234567', 'error'); return false; }
        if (!LIVE) { toast('Demo: your code is 123456'); return true; }
        try { await api2.startPhoneVerify({ phone, channel }); toast('Code sent'); return true; } catch (e) { toast(friendlyError(e), 'error'); return false; }
      },

      confirmPhone: async (phone, code, channel = 'sms') => {
        if (LIVE) { try { await api2.confirmPhone({ phone, code, channel }); } catch (e) { toast(friendlyError(e), 'error'); return false; } }
        else if (code !== '123456') { toast('That code didn’t match.', 'error'); return false; }
        const me = meId();
        useApp.setState((s) => ({ users: s.users.map((u) => (u.id === me ? { ...u, smsReminders: true, smsChannel: channel, phoneLast4: phone.slice(-4) } : u)) }));
        toast('Texts are on');
        return true;
      },

      setSmsReminders: async (on) => {
        if (LIVE) { try { await api2.setSmsReminders({ on }); } catch (e) { toast(friendlyError(e), 'error'); return; } }
        const me = meId();
        useApp.setState((s) => ({ users: s.users.map((u) => (u.id === me ? { ...u, smsReminders: on } : u)) }));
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
      partialize: (s) => ({ friends: s.friends, credentials: s.credentials, doorCache: s.doorCache, doorQueue: s.doorQueue, groups: s.groups, loyalty: s.loyalty, views: s.views }),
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
  // Order status on the lock screen, and invite links opened before signing in.
  const prep: Record<string, string | undefined> = {};
  useApp.subscribe((st) => {
    for (const t of st.tickets) {
      if (t.userId !== st.meId || prep[t.id] === t.prepStatus) continue;
      const first = !(t.id in prep);
      prep[t.id] = t.prepStatus;
      if (first && t.prepStatus !== 'preparing' && t.prepStatus !== 'ready') continue;
      if (!t.prepStatus) continue;
      const e = st.events.find((x) => x.id === t.eventId);
      void showOrderStatus({ ticketId: t.id, title: e?.title ?? 'Your order', status: t.prepStatus, place: e?.venue.name });
    }
    if (st.meId && useCommunity.getState().pendingRef) void useCommunity.getState().claimReferral(useCommunity.getState().pendingRef!);
  });
  // Demo builds: stamp loyalty cards and mark group members paid, as the payment webhook does live.
  if (!LIVE) purchaseHooks.push((t, ev) => {
    demoReferralReward(t.userId);
    const host = useApp.getState().users.find((u) => u.id === ev.hostId);
    const plates = t.lines.reduce((a, l) => a + l.qty, 0);
    if (host?.loyalty?.every) {
      const every = host.loyalty.every;
      useMore.setState((m) => {
        const card = m.loyalty.find((c) => c.hostId === host.id && c.uid === t.userId);
        const before = card?.stamps ?? 0;
        const stamps = Math.max(0, before - (t.reward ? every : 0)) + plates - (t.reward ? 1 : 0);
        if (stamps >= every && !t.reward) demoNotify(t.userId, 'order', 'Free plate unlocked', 'Your loyalty card is full. Your next plate from this host is on the house.', `/hosts/${host.id}`);
        return { loyalty: [...m.loyalty.filter((c) => !(c.hostId === host.id && c.uid === t.userId)), { hostId: host.id, uid: t.userId, stamps, every }] };
      });
    }
    if (t.groupId) {
      const g = useMore.getState().groups.find((x) => x.id === t.groupId);
      useMore.setState((m) => ({ groups: m.groups.map((x) => (x.id === t.groupId ? { ...x, paid: { ...x.paid, [t.userId]: (x.paid[t.userId] ?? 0) + plates } } : x)) }));
      if (g && g.ownerId !== t.userId) demoNotify(g.ownerId, 'order', `${useApp.getState().users.find((u) => u.id === t.userId)?.name ?? 'Someone'} paid`, `${plates} for your group “${g.name}”.`, `/group/${g.id}`);
    }
  });
  let lastMe = useApp.getState().meId;
  useApp.subscribe((s) => {
    if (s.meId === lastMe) return;
    const was = lastMe;
    lastMe = s.meId;
    if (!was) return; // first load of a saved session: keep the offline door list
    useMore.setState(LIVE ? { friends: [], friendsGoing: {}, credentials: [], doorCache: {} } : { friendsGoing: {}, doorCache: {} });
  });
}

/** The signed-in guest's loyalty card with a host, if the host runs one. */
export function useLoyalty(hostId?: string) {
  const me = useApp((s) => s.meId);
  const host = useApp((s) => s.users.find((u) => u.id === hostId));
  const card = useMore((s) => s.loyalty.find((c) => c.hostId === hostId && c.uid === me));
  const every = host?.loyalty?.every;
  if (!every || !me || me === hostId) return null;
  const stamps = card?.stamps ?? 0;
  return { every, stamps: Math.min(stamps, every), ready: stamps >= every };
}
