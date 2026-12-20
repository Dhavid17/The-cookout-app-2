/** Typed wrappers for the trust, team, friends and wallet Cloud Functions. */
import { httpsCallable } from 'firebase/functions';
import { fb } from './firebase';
import type { Badge, CohostRole } from '@/data/types';

const call = <I, O = { ok: true }>(name: string) => async (input: I): Promise<O> => (await httpsCallable<I, O>(fb().functions, name)(input)).data;

export type DoorTicket = { code: string; name: string; kind: string; lines: { name: string; qty: number }[]; checkedInAt: string | null };

export type Insights = { views: number; sources: Record<string, number>; buyers: number; repeat: number; plates: number; revenue: number; checkedIn: number };

export const api2 = {
  addCohost: call<{ eventId: string; email: string; role: CohostRole }, { uid: string; name: string; role: CohostRole }>('addCohost'),
  removeCohost: call<{ eventId: string; uid: string }>('removeCohost'),
  doorList: call<{ eventId: string }, { at: string; tickets: DoorTicket[] }>('doorList'),
  checkInBatch: call<{ eventId: string; scans: { code: string; at: string }[] }, { results: { code: string; status: string }[] }>('checkInBatch'),
  startIdCheck: call<Record<string, never>, { url?: string; already?: boolean }>('startIdCheck'),
  submitCredential: call<{ kind: Badge; docUri: string; number?: string; issuer?: string; expires?: string }>('submitCredential'),
  adminReviewCredential: call<{ uid: string; kind: Badge; decision: 'approve' | 'reject'; note?: string }>('adminReviewCredential'),
  addFriend: call<{ uid?: string; email?: string }, { status: 'pending' | 'accepted'; uid: string }>('addFriend'),
  respondFriend: call<{ uid: string; accept: boolean }>('respondFriend'),
  removeFriend: call<{ uid: string }>('removeFriend'),
  inviteFriend: call<{ eventId: string; uids: string[] }, { sent: number }>('inviteFriend'),
  offerSwap: call<{ ticketId: string }>('offerSwap'),
  cancelSwap: call<{ ticketId: string }>('cancelSwap'),
  createSwapCheckout: call<{ checkoutId: string; eventId: string }, { paymentIntent: string; totalCents: number }>('createSwapCheckout'),
  setLastCall: call<{ eventId: string; pct: number }>('setLastCall'),
  setLoyalty: call<{ every: number }>('setLoyalty'),
  repeatEvent: call<{ eventId: string; weeks: number }, { ids: string[] }>('repeatEvent'),
  createGroup: call<{ eventId: string; name: string }, { id: string }>('createGroup'),
  joinGroup: call<{ groupId: string }, { eventId: string }>('joinGroup'),
  leaveGroup: call<{ groupId: string }>('leaveGroup'),
  logView: call<{ eventId: string; ref: string }>('logView'),
  hostInsights: call<{ eventId: string }, Insights>('hostInsights'),
  startPhoneVerify: call<{ phone: string; channel: 'sms' | 'whatsapp' }>('startPhoneVerify'),
  confirmPhone: call<{ phone: string; code: string; channel: 'sms' | 'whatsapp' }>('confirmPhone'),
  setSmsReminders: call<{ on: boolean; channel?: 'sms' | 'whatsapp' }>('setSmsReminders'),
  writeListing: call<{ title?: string; category: string; notes?: string; items: { name: string; price: number }[]; venue?: string; tone: 'warm' | 'hype' | 'classy' }, { title: string; tagline: string; description: string; source: 'ai' | 'template' }>('writeListing'),
  addPhoto: call<{ eventId: string; uri: string; caption?: string }, { id: string }>('addPhoto'),
  addComment: call<{ eventId: string; text: string }, { id: string }>('addComment'),
  removePost: call<{ eventId: string; kind: 'photos' | 'comments'; postId: string }>('removePost'),
  claimReferral: call<{ by: string }>('claimReferral'),
  postCatering: call<{ date: string; headcount: number; budget: number; area: string; occasion: string; notes?: string; diet: string[] }, { id: string }>('postCatering'),
  quoteCatering: call<{ requestId: string; price: number; message: string }>('quoteCatering'),
  decideCatering: call<{ requestId: string; accept?: string }>('decideCatering'),
  setOrderStatus: call<{ ticketId: string; status: 'preparing' | 'ready' | 'collected' }>('setOrderStatus'),
  walletPass: call<{ ticketId: string; platform: 'google' | 'apple' }, { url: string }>('walletPass'),
};
