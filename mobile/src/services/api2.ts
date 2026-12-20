/** Typed wrappers for the trust, team, friends and wallet Cloud Functions. */
import { httpsCallable } from 'firebase/functions';
import { fb } from './firebase';
import type { Badge, CohostRole } from '@/data/types';

const call = <I, O = { ok: true }>(name: string) => async (input: I): Promise<O> => (await httpsCallable<I, O>(fb().functions, name)(input)).data;

export type DoorTicket = { code: string; name: string; kind: string; lines: { name: string; qty: number }[]; checkedInAt: string | null };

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
  walletPass: call<{ ticketId: string; platform: 'google' | 'apple' }, { url: string }>('walletPass'),
};
