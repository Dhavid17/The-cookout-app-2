/**
 * Live-mode versions of the store actions. Each one asks the server (a Cloud Function, or a Firestore write
 * the security rules allow on the user's own documents) and lets the real-time listeners in `live.ts`
 * bring the result back into the store. Nothing here trusts the device for prices, roles or other people's data.
 */
import { Linking } from 'react-native';
import { arrayRemove, arrayUnion, deleteDoc, doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { api } from './api';
import { fb } from './firebase';
import { threadIdFor, toEvent } from './live';
import { uploadMedia, isRemote } from './upload';
import { useApp } from '@/store/app';
import type { CookoutEvent, ProProfile, Report, TruckLocation, User, VolunteerProfile, VolunteerRole } from '@/data/types';

const me = () => {
  const s = useApp.getState();
  if (!s.meId) throw new Error('Please sign in again.');
  return s.meId;
};

/** Turn a Firebase/Functions error into one plain sentence for the user. */
export function friendlyError(e: unknown) {
  const err = e as { code?: string; message?: string };
  const code = (err.code ?? '').replace('functions/', '');
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'No connection. Check your internet and try again.';
  if (code === 'unauthenticated') return 'Please sign in again.';
  if (code === 'resource-exhausted' && /too many|slow down/i.test(err.message ?? '')) return 'You’re going a bit fast. Try again in a minute.';
  // Our functions send short, user-facing messages for expected problems; anything else stays generic.
  if (['invalid-argument', 'failed-precondition', 'permission-denied', 'not-found', 'already-exists', 'resource-exhausted'].includes(code) && err.message) return err.message;
  return 'Something went wrong. Please try again.';
}

/** Run a server call; show a toast if it fails. Returns undefined on failure. */
export async function run<T>(p: Promise<T> | (() => Promise<T>), okText?: string): Promise<T | undefined> {
  try {
    const r = await (typeof p === 'function' ? p() : p);
    if (okText) useApp.getState().showToast(okText);
    return r;
  } catch (e) {
    useApp.getState().showToast(friendlyError(e), 'error');
    return undefined;
  }
}

const uid8 = () => {
  // RFC 4122 v4 id for Stripe idempotency (one checkout attempt = one id).
  const b = new Uint8Array(16);
  globalThis.crypto?.getRandomValues?.(b) ?? b.forEach((_, i) => { b[i] = Math.floor(Math.random() * 256); });
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
export const newCheckoutId = uid8;

const opening = new Map<string, Promise<unknown>>();

export const remote = {
  // ---- own profile (fields the rules let the owner edit) ----
  async updateMe(patch: Partial<User>) {
    const allowed: (keyof User)[] = ['name', 'avatarUri', 'bio', 'area', 'interests', 'notif', 'blocked', 'groupName', 'sellerType', 'showGoing', 'followAreas', 'lang'];
    const clean: Record<string, unknown> = {};
    for (const k of allowed) if (k in patch) clean[k] = patch[k] ?? null;
    if (typeof clean.avatarUri === 'string' && !isRemote(clean.avatarUri)) clean.avatarUri = await uploadMedia(clean.avatarUri, 'avatars');
    if (Object.keys(clean).length) await updateDoc(doc(fb().db, 'users', me()), { ...clean, updatedAt: new Date().toISOString() });
  },
  toggleBlock: (userId: string, block: boolean) => updateDoc(doc(fb().db, 'users', me()), { blocked: block ? arrayUnion(userId) : arrayRemove(userId) }),

  // ---- saved, follows, waitlist ----
  toggleSave: (eventId: string, on: boolean) => {
    const ref = doc(fb().db, 'users', me(), 'saved', eventId);
    return on ? setDoc(ref, { createdAt: serverTimestamp() }) : deleteDoc(ref);
  },
  toggleFollow: (hostId: string) => api.toggleFollow({ hostId }),
  toggleWaitlist: (eventId: string) => api.toggleWaitlist({ eventId }),
  restock: (eventId: string, itemId: string, add: number) => api.restockItem({ eventId, itemId, add }),

  // ---- attending ----
  toggleRsvp: (eventId: string) => api.toggleRsvp({ eventId }),
  requestJoin: (eventId: string, note: string) => api.requestJoin({ eventId, note }),
  respondRequest: (requestId: string, accept: boolean) => api.respondRequest({ requestId, accept }),
  checkIn: (eventId: string, code: string) => api.checkIn({ eventId, code }),
  applyVolunteer: (eventId: string, roleId: string, form: VolunteerProfile) => {
    // Optional fields go only when filled; the server rejects unknown or empty-but-invalid values.
    const f: Record<string, unknown> = { ...form };
    for (const k of ['state', 'gender', 'experienceNote'] as const) if (!f[k]) delete f[k];
    return api.applyVolunteer({ eventId, roleId, form: f as VolunteerProfile });
  },
  respondVolunteer: (appId: string, accept: boolean) => api.respondVolunteer({ appId, accept }),
  withdrawVolunteer: (eventId: string) => api.withdrawVolunteer({ eventId }),
  addReview: (eventId: string, rating: number, text: string) => api.addReview({ eventId, rating, text }),

  // ---- messages & notifications ----
  openThread(otherId: string) {
    const id = threadIdFor(me(), otherId);
    if (!useApp.getState().threads.some((t) => t.id === id)) {
      // Show the empty chat straight away; the server creates the thread and the listener takes over.
      useApp.setState((s) => ({ threads: [{ id, members: [me(), otherId].sort() as [string, string], messages: [], readBy: {} }, ...s.threads] }));
      opening.set(id, run(api.openThread({ otherId })).finally(() => opening.delete(id)));
    }
    return id;
  },
  async sendMessage(threadId: string, text: string) {
    await opening.get(threadId); // first message in a brand-new chat waits for the thread to exist
    return api.sendMessage({ threadId, text });
  },
  markThreadRead: (threadId: string) => updateDoc(doc(fb().db, 'threads', threadId), { [`readBy.${me()}`]: new Date().toISOString() }),
  async markNotifRead(ids: string[]) {
    const batch = writeBatch(fb().db);
    ids.slice(0, 450).forEach((id) => batch.update(doc(fb().db, 'notifications', id), { read: true }));
    await batch.commit();
  },

  // ---- safety ----
  report: (r: Omit<Report, 'id' | 'status' | 'createdAt' | 'reporterId'>) => api.report({ targetType: r.targetType, targetId: r.targetId, reason: r.reason, details: r.details }),
  resolveReport: (reportId: string, status: Report['status']) => api.resolveReport({ reportId, status: status === 'dismissed' ? 'dismissed' : 'resolved' }),
  submitSupport: (subject: string, body: string) => api.submitSupport({ subject, body }),

  // ---- hosting ----
  becomeHost: (hostType: User['hostType'], groupName?: string) => api.becomeHost({ hostType, groupName }),
  startTrial: () => api.startTrial({}),
  async connectStripe() {
    const { url } = await api.connectStripe({});
    if (/^https:\/\/connect\.stripe\.com\//.test(url)) await Linking.openURL(url); // only ever open Stripe's own onboarding page
  },

  /** Upload any new photo/video, then send the event to the server. Returns the event id. */
  async saveEvent(e: Partial<CookoutEvent> & { id?: string }, submit: boolean, onProgress?: (label: string, pct: number) => void) {
    let coverUri = e.coverUri;
    let videoUri = e.videoUri;
    if (coverUri && !isRemote(coverUri)) coverUri = await uploadMedia(coverUri, 'covers', (p) => onProgress?.('Uploading photo', p));
    if (videoUri && !isRemote(videoUri)) videoUri = await uploadMedia(videoUri, 'videos', (p) => onProgress?.('Uploading video', p));
    onProgress?.('Saving', 1);
    const items = (e.items ?? []).map((i) => ({
      id: i.id, name: i.name, kind: i.kind, price: Math.round(i.price * 100) / 100, qty: i.qty,
      ...(i.description ? { description: i.description } : {}), ...(i.tags?.length ? { tags: i.tags } : {}), ...(i.allergens ? { allergens: i.allergens } : {}), ...(i.allergenTags?.length ? { allergenTags: i.allergenTags } : {}),
    }));
    const r = await api.saveEvent({
      ...(e.id ? { id: e.id } : {}),
      title: e.title, ...(e.tagline ? { tagline: e.tagline } : {}), category: e.category, description: e.description,
      start: e.start, end: e.end, venue: e.venue, capacity: e.capacity, items, isFree: !!e.isFree, isPrivate: !!e.isPrivate,
      donations: !!e.donations, flyer: e.flyer, ...(coverUri ? { coverUri } : {}), ...(videoUri ? { videoUri } : {}),
      pickupSlots: (e.pickupSlots ?? []).map((s) => ({ id: s.id, start: s.start, capacity: s.capacity })),
      submit,
    });
    // Put the saved event into the store right away so the next screen has it before the listener fires.
    const merged = toEvent(r.id, { ...e, coverUri, videoUri, hostId: me(), status: submit ? 'pending' : (e.status ?? 'draft'), updatedAt: new Date().toISOString() });
    useApp.setState((s) => ({ events: s.events.some((x) => x.id === r.id) ? s.events.map((x) => (x.id === r.id ? { ...x, ...merged, items: x.items.length ? x.items : merged.items } : x)) : [merged, ...s.events] }));
    return r.id;
  },
  cancelEvent: (eventId: string) => api.cancelEvent({ eventId }),
  setTruck: (eventId: string, loc: TruckLocation | null) => {
    const e = useApp.getState().events.find((x) => x.id === eventId);
    const at = loc ?? e?.truck;
    if (!at) return Promise.resolve({ ok: true as const });
    return api.setTruckLocation({ eventId, live: !!loc?.live, mode: at.mode, lat: at.lat, lng: at.lng, ...(loc?.holdUntil ? { hold: true } : {}) });
  },
  addVolunteerRole: (eventId: string, r: Omit<VolunteerRole, 'id' | 'takenBy'>) => api.addVolunteerRole({ eventId, title: r.title, shift: r.shift, slots: r.slots }),
  removeVolunteerRole: (eventId: string, roleId: string) => api.removeVolunteerRole({ eventId, roleId }),

  // ---- professionals ----
  async saveProProfile(p: Omit<ProProfile, 'id' | 'rating' | 'reviewCount' | 'bookingsDone' | 'createdAt' | 'updatedAt'>) {
    const photos: string[] = [];
    for (const uri of p.photos.slice(0, 8)) photos.push(isRemote(uri) ? uri : await uploadMedia(uri, 'pros'));
    await api.saveProProfile({
      businessName: p.businessName, category: p.category, tagline: p.tagline, bio: p.bio, area: p.area, priceFrom: p.priceFrom, priceUnit: p.priceUnit,
      yearsExperience: p.yearsExperience, photos, listed: p.listed,
      ...(p.instagram ? { instagram: p.instagram } : {}), ...(p.website ? { website: p.website } : {}),
    });
    return photos;
  },
  requestBooking: (eventId: string, proId: string, note: string, budget?: number) => api.requestBooking({ eventId, proId, note, ...(budget ? { budget } : {}) }),
  respondBooking: (bookingId: string, accept: boolean) => api.respondBooking({ bookingId, accept }),
  cancelBooking: (bookingId: string) => api.cancelBooking({ bookingId }),
  reviewBooking: (bookingId: string, rating: number, text: string) => api.reviewBooking({ bookingId, rating, text }),

  // ---- admin ----
  reviewEvent: (eventId: string, decision: 'approve' | 'changes' | 'reject', note?: string) => api.adminReviewEvent({ eventId, decision, ...(note ? { note } : {}) }),
  moderateReview: (reviewId: string, approve: boolean) => api.moderateReview({ reviewId, approve }),
  setSuspended: (userId: string, suspended: boolean) => api.setSuspended({ userId, suspended }),
  setRole: (userId: string, role: User['role']) => api.setUserRole({ userId, role }),
};
