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
  startPhoneVerify: call<{ phone: string }>('startPhoneVerify'),
  confirmPhone: call<{ phone: string; code: string }>('confirmPhone'),
  setSmsReminders: call<{ on: boolean }>('setSmsReminders'),
  walletPass: call<{ ticketId: string; platform: 'google' | 'apple' }, { url: string }>('walletPass'),
};
