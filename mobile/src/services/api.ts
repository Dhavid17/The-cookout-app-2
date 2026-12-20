/** Typed wrappers for every Cloud Function. All permission checks happen on the server. */
import { httpsCallable } from 'firebase/functions';
import { fb } from './firebase';
import type { VolunteerProfile } from '@/data/types';

const call = <I, O = { ok: true }>(name: string) => async (input: I): Promise<O> => (await httpsCallable<I, O>(fb().functions, name)(input)).data;

export const api = {
  saveEvent: call<Record<string, unknown>, { id: string }>('saveEvent'),
  cancelEvent: call<{ eventId: string }, { ok: true; refunded: number }>('cancelEvent'),
  adminReviewEvent: call<{ eventId: string; decision: 'approve' | 'changes' | 'reject'; note?: string }>('adminReviewEvent'),
  setTruckLocation: call<{ eventId: string; live: boolean; mode: 'gps' | 'pin'; lat: number; lng: number; hold?: boolean }>('setTruckLocation'),
  addVolunteerRole: call<{ eventId: string; title: string; shift: string; slots: number }>('addVolunteerRole'),
  removeVolunteerRole: call<{ eventId: string; roleId: string }>('removeVolunteerRole'),
  applyVolunteer: call<{ eventId: string; roleId: string; form: VolunteerProfile }>('applyVolunteer'),
  respondVolunteer: call<{ appId: string; accept: boolean }>('respondVolunteer'),
  withdrawVolunteer: call<{ eventId: string }>('withdrawVolunteer'),
  saveProProfile: call<Record<string, unknown>>('saveProProfile'),
  requestBooking: call<{ eventId: string; proId: string; note: string; budget?: number }>('requestBooking'),
  respondBooking: call<{ bookingId: string; accept: boolean }>('respondBooking'),
  cancelBooking: call<{ bookingId: string }>('cancelBooking'),
  reviewBooking: call<{ bookingId: string; rating: number; text: string }>('reviewBooking'),
  createCheckout: call<{ checkoutId: string; eventId: string; lines: { itemId: string; qty: number }[]; donation?: number; slotId?: string; useReward?: boolean; groupId?: string }, { paymentIntent: string; ephemeralKey: string; customer: string; totalCents: number }>('createCheckout'),
  createBoostCheckout: call<{ checkoutId: string; eventId: string; days: 3 | 7 | 14 }, { paymentIntent: string; ephemeralKey: string; customer: string }>('createBoostCheckout'),
  sendEmailCode: call<Record<string, never>, { sent?: boolean; alreadyVerified?: boolean }>('sendEmailCode'),
  verifyEmailCode: call<{ code: string }, { verified: true }>('verifyEmailCode'),
  toggleWaitlist: call<{ eventId: string }, { joined: boolean }>('toggleWaitlist'),
  restockItem: call<{ eventId: string; itemId: string; add: number }>('restockItem'),
  toggleFollow: call<{ hostId: string }, { following: boolean }>('toggleFollow'),
  toggleRsvp: call<{ eventId: string }, { going: boolean }>('toggleRsvp'),
  requestJoin: call<{ eventId: string; note: string }>('requestJoin'),
  respondRequest: call<{ requestId: string; accept: boolean }>('respondRequest'),
  checkIn: call<{ eventId: string; code: string }, { status: 'ok' | 'already' | 'wrong-event' | 'not-found' | 'refunded'; name?: string }>('checkIn'),
  openThread: call<{ otherId: string }, { threadId: string }>('openThread'),
  sendMessage: call<{ threadId: string; text: string }>('sendMessage'),
  addReview: call<{ eventId: string; rating: number; text: string }>('addReview'),
  report: call<{ targetType: 'user' | 'event' | 'review' | 'message'; targetId: string; reason: string; details?: string; block?: boolean }>('report'),
  submitSupport: call<{ subject: string; body: string }>('submitSupport'),
  registerPushToken: call<{ token: string; remove?: boolean }>('registerPushToken'),
  becomeHost: call<{ hostType: 'individual' | 'group' | 'commercial'; groupName?: string }>('becomeHost'),
  startTrial: call<Record<string, never>, { trialEndsAt: string }>('startTrial'),
  connectStripe: call<Record<string, never>, { url: string }>('connectStripe'),
  deleteAccount: call<{ confirm: 'DELETE' }>('deleteAccount'),
  moderateReview: call<{ reviewId: string; approve: boolean }>('moderateReview'),
  resolveReport: call<{ reportId: string; status: 'resolved' | 'dismissed' }>('resolveReport'),
  setUserRole: call<{ userId: string; role: 'guest' | 'host' | 'admin' }>('setUserRole'),
  setSuspended: call<{ userId: string; suspended: boolean }>('setSuspended'),
};
