/**
 * Photo albums and comments, the listing writer, bring-a-friend rewards, catering requests,
 * neighborhood follows and pickup order status. Live builds call Cloud Functions; demo builds work on the phone.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createWithEqualityFn } from 'zustand/traditional';
import { createJSONStorage, persist } from 'zustand/middleware';
import { uid } from '@/lib/format';
import { templateListing } from '@/lib/listing';
import { LIVE } from '@/services/config';
import { api2 } from '@/services/api2';
import { friendlyError } from '@/services/remote';
import { useApp } from './app';
import type { CateringQuote, CateringRequest, EventComment, EventPhoto, NotifType } from '@/data/types';

const nowIso = () => new Date().toISOString();
const meId = () => useApp.getState().meId;
const toast = (t: string, kind: 'ok' | 'error' = 'ok') => useApp.getState().showToast(t, kind);
function demoNotify(userId: string, type: NotifType, title: string, body: string, href?: string) {
  if (LIVE) return;
  useApp.setState((s) => ({ notifications: [{ id: uid('n_'), userId, type, title, body, at: nowIso(), read: false, href }, ...s.notifications] }));
}
const canRun = (eventId: string, who: string) => {
  const e = useApp.getState().events.find((x) => x.id === eventId);
  return !!e && (e.hostId === who || !!e.cohosts?.some((c) => c.uid === who));
};

const seedComments = (): EventComment[] => (LIVE ? [] : [
  { id: 'c1', eventId: 'e_oxtail', uid: 'u_tasha', text: 'Do the plates come with cornbread or is that extra?', at: '2026-12-18T15:10:00.000Z' },
  { id: 'c2', eventId: 'e_oxtail', uid: 'u_dee', text: 'Cornbread comes with every plate, baby.', at: '2026-12-18T15:40:00.000Z' },
]);
const seedPhotos = (): EventPhoto[] => [];
const seedCatering = (): CateringRequest[] => (LIVE ? [] : [
  { id: 'cat_1', uid: 'u_tasha', date: new Date(Date.now() + 18 * 86400000).toISOString().slice(0, 10), headcount: 40, budget: 900, area: 'Decatur', occasion: 'Family reunion', notes: 'Soul food buffet, one vegetarian option please.', diet: ['vegetarian'], status: 'open', quotes: 1, createdAt: '2026-12-15T12:00:00.000Z' },
]);
const seedQuotes = (): CateringQuote[] => (LIVE ? [] : [
  { requestId: 'cat_1', uid: 'u_smoke', requesterId: 'u_tasha', price: 850, message: 'Brisket, mac, greens and cornbread for 40, plus a veggie tray. Setup and serving included.', at: '2026-12-16T09:00:00.000Z', status: 'sent' },
]);

type State = {
  /** Someone's invite link was opened before signing in; claimed after sign-in. */
  pendingRef: string | null;
  photos: EventPhoto[];
  comments: EventComment[];
  catering: CateringRequest[];
  quotes: CateringQuote[];
};
type Actions = {
  writeListing: (i: { title?: string; category: string; notes?: string; items: { name: string; price: number }[]; venue?: string; tone: 'warm' | 'hype' | 'classy' }) => Promise<{ title: string; tagline: string; description: string } | null>;
  addPhoto: (eventId: string, uri: string, caption?: string) => Promise<boolean>;
  addComment: (eventId: string, text: string) => Promise<boolean>;
  removePost: (eventId: string, kind: 'photos' | 'comments', postId: string) => Promise<void>;
  claimReferral: (by: string) => Promise<void>;
  postCatering: (r: Omit<CateringRequest, 'id' | 'uid' | 'status' | 'quotes' | 'createdAt'>) => Promise<string | null>;
  quoteCatering: (requestId: string, price: number, message: string) => Promise<boolean>;
  decideCatering: (requestId: string, accept?: string) => Promise<void>;
  toggleAreaFollow: (area: string) => void;
  setOrderStatus: (ticketId: string, status: 'preparing' | 'ready' | 'collected') => Promise<void>;
};

export const useCommunity = createWithEqualityFn<State & Actions>()(
  persist(
    (set, get) => ({
      pendingRef: null,
      photos: seedPhotos(),
      comments: seedComments(),
      catering: seedCatering(),
      quotes: seedQuotes(),

      writeListing: async (i) => {
        if (LIVE) {
          try { return await api2.writeListing(i); } catch (e) { toast(friendlyError(e), 'error'); return null; }
        }
        await new Promise((r) => setTimeout(r, 600));
        return templateListing(i);
      },

      addPhoto: async (eventId, uri, caption) => {
        const me = meId(); if (!me) return false;
        let final = uri;
        if (LIVE) {
          try {
            const { uploadMedia, isRemote } = await import('@/services/upload');
            if (!isRemote(final)) final = await uploadMedia(final, 'covers');
            await api2.addPhoto({ eventId, uri: final, ...(caption ? { caption } : {}) });
            return true; // the album listener shows it
          } catch (e) { toast(friendlyError(e), 'error'); return false; }
        }
        const e = useApp.getState().events.find((x) => x.id === eventId);
        const came = useApp.getState().tickets.some((t) => t.eventId === eventId && t.userId === me) || e?.rsvps.includes(me) || canRun(eventId, me);
        if (!came) { toast('Only guests who came can add to the album.', 'error'); return false; }
        set((s) => ({ photos: [{ id: uid('p_'), eventId, uid: me, uri: final, caption: caption ?? '', at: nowIso() }, ...s.photos] }));
        if (e && e.hostId !== me) demoNotify(e.hostId, 'review', 'New photo', `Someone added a photo to ${e.title}.`, `/album/${eventId}`);
        return true;
      },

      addComment: async (eventId, text) => {
        const me = meId(); const body = text.trim();
        if (!me || !body) return false;
        if (LIVE) { try { await api2.addComment({ eventId, text: body }); return true; } catch (e) { toast(friendlyError(e), 'error'); return false; } }
        set((s) => ({ comments: [...s.comments, { id: uid('c_'), eventId, uid: me, text: body.slice(0, 400), at: nowIso() }] }));
        const e = useApp.getState().events.find((x) => x.id === eventId);
        if (e && e.hostId !== me) demoNotify(e.hostId, 'message', 'New question or comment', body.slice(0, 120), `/event/${eventId}`);
        return true;
      },

      removePost: async (eventId, kind, postId) => {
        set((s) => (kind === 'photos' ? { photos: s.photos.filter((p) => p.id !== postId) } : { comments: s.comments.filter((p) => p.id !== postId) }));
        if (LIVE) await api2.removePost({ eventId, kind, postId }).catch((e) => toast(friendlyError(e), 'error'));
      },

      claimReferral: async (by) => {
        const me = meId();
        if (!me) { set({ pendingRef: by }); return; }
        set({ pendingRef: null });
        if (by === me) return;
        if (LIVE) { await api2.claimReferral({ by }).catch(() => undefined); return; }
        const u = useApp.getState().users.find((x) => x.id === me);
        if (!u || u.referredBy) return;
        if (Date.now() - new Date(u.joinedAt).getTime() > 7 * 86400000) { toast('Invite links work for new accounts only.', 'error'); return; }
        useApp.setState((s) => ({ users: s.users.map((x) => (x.id === me ? { ...x, referredBy: by } : x)) }));
      },

      postCatering: async (r) => {
        const me = meId(); if (!me) return null;
        let id = uid('cat_');
        if (LIVE) { try { id = (await api2.postCatering(r)).id; } catch (e) { toast(friendlyError(e), 'error'); return null; } }
        set((s) => ({ catering: [{ ...r, id, uid: me, status: 'open', quotes: 0, createdAt: nowIso() }, ...s.catering] }));
        if (!LIVE) {
          const key = r.area.split(',')[0].trim().toLowerCase();
          useApp.getState().users.filter((u) => u.id !== me && (u.role === 'host') && u.area.toLowerCase().includes(key)).forEach((u) => demoNotify(u.id, 'request', 'New catering request', `${r.occasion} for ${r.headcount} in ${r.area}.`, `/catering/${id}`));
        }
        toast('Posted. Quotes will come to your inbox.');
        return id;
      },

      quoteCatering: async (requestId, price, message) => {
        const me = meId(); if (!me) return false;
        const r = get().catering.find((x) => x.id === requestId);
        if (LIVE) { try { await api2.quoteCatering({ requestId, price, message }); } catch (e) { toast(friendlyError(e), 'error'); return false; } }
        else if (!r || r.status !== 'open' || r.uid === me) { toast('This request is closed.', 'error'); return false; }
        const isNew = !get().quotes.some((q) => q.requestId === requestId && q.uid === me);
        set((s) => ({
          quotes: [...s.quotes.filter((q) => !(q.requestId === requestId && q.uid === me)), { requestId, uid: me, requesterId: r?.uid ?? '', price, message, at: nowIso(), status: 'sent' }],
          catering: s.catering.map((x) => (x.id === requestId && isNew ? { ...x, quotes: x.quotes + 1 } : x)),
        }));
        if (r) demoNotify(r.uid, 'request', 'New quote', `$${price} for your ${r.occasion}.`, `/catering/${requestId}`);
        toast('Quote sent');
        return true;
      },

      decideCatering: async (requestId, accept) => {
        if (LIVE) { try { await api2.decideCatering({ requestId, ...(accept ? { accept } : {}) }); } catch (e) { toast(friendlyError(e), 'error'); return; } }
        const r = get().catering.find((x) => x.id === requestId);
        set((s) => ({
          catering: s.catering.map((x) => (x.id === requestId ? { ...x, status: accept ? 'booked' : 'closed', acceptedUid: accept } : x)),
          quotes: s.quotes.map((q) => (q.requestId === requestId && q.uid === accept ? { ...q, status: 'accepted' } : q)),
        }));
        if (accept && r) demoNotify(accept, 'request', 'Quote accepted', `You’re booked for ${r.occasion} on ${r.date}. Message them to sort the details.`, `/catering/${requestId}`);
        toast(accept ? 'Booked. Message them to sort the details.' : 'Request closed');
      },

      toggleAreaFollow: (area) => {
        const me = useApp.getState().users.find((u) => u.id === meId());
        if (!me) return;
        const list = me.followAreas ?? [];
        const on = !list.includes(area);
        useApp.getState().updateMe({ followAreas: on ? [...list, area].slice(0, 20) : list.filter((a) => a !== area) });
        toast(on ? `Following ${area}` : `Unfollowed ${area}`);
      },

      setOrderStatus: async (ticketId, status) => {
        const t = useApp.getState().tickets.find((x) => x.id === ticketId);
        if (LIVE) { try { await api2.setOrderStatus({ ticketId, status }); } catch (e) { toast(friendlyError(e), 'error'); return; } }
        useApp.setState((s) => ({ tickets: s.tickets.map((x) => (x.id === ticketId ? { ...x, prepStatus: status, ...(status === 'collected' && !x.checkedInAt ? { checkedInAt: nowIso() } : {}) } : x)) }));
        if (!LIVE && t && status !== 'collected') {
          const e = useApp.getState().events.find((x) => x.id === t.eventId);
          demoNotify(t.userId, 'order', status === 'ready' ? 'Your order is ready' : 'They’re making your order', status === 'ready' ? `Come get it at ${e?.venue.name ?? 'the pickup spot'}. Show your QR code.` : `${e?.title ?? 'Your order'} is being prepared.`, `/ticket/${ticketId}`);
        }
      },
    }),
    {
      name: 'cookout-community',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => (LIVE ? { pendingRef: s.pendingRef } : { pendingRef: s.pendingRef, photos: s.photos, comments: s.comments, catering: s.catering, quotes: s.quotes }) as Partial<State>,
    },
  ),
);

/** Demo builds: a referred friend's first paid order gives both people one free service fee. */
export function demoReferralReward(userId: string) {
  if (LIVE) return;
  const u = useApp.getState().users.find((x) => x.id === userId);
  if (!u?.referredBy || u.referralRewarded) return;
  const by = u.referredBy;
  useApp.setState((s) => ({ users: s.users.map((x) => (x.id === userId ? { ...x, referralRewarded: true, feeCredits: (x.feeCredits ?? 0) + 1 } : x.id === by ? { ...x, feeCredits: (x.feeCredits ?? 0) + 1, referrals: (x.referrals ?? 0) + 1 } : x)) }));
  demoNotify(by, 'system', 'Your friend came through', 'Your next service fee is on us. Thanks for bringing them.', '/invite');
  demoNotify(userId, 'system', 'Welcome gift', 'Your next service fee is on us.', '/invite');
}
