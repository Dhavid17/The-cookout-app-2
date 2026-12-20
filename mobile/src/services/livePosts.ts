/** Live builds: listeners that only run while a screen needs them (an event's comments and album, a catering request's quotes). */
import { useEffect } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { fb } from './firebase';
import { LIVE } from './config';
import { useCommunity } from '@/store/community';
import type { CateringQuote, EventComment, EventPhoto } from '@/data/types';

export function useEventPostsLive(eventId?: string) {
  useEffect(() => {
    if (!LIVE || !eventId) return;
    const { db } = fb();
    const a = onSnapshot(query(collection(db, 'events', eventId, 'comments'), orderBy('at', 'asc'), limit(200)), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, eventId, ...(d.data() as Omit<EventComment, 'id' | 'eventId'>) }));
      useCommunity.setState((s) => ({ comments: [...s.comments.filter((c) => c.eventId !== eventId), ...list] }));
    }, () => undefined);
    const b = onSnapshot(query(collection(db, 'events', eventId, 'photos'), orderBy('at', 'desc'), limit(200)), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, eventId, ...(d.data() as Omit<EventPhoto, 'id' | 'eventId'>) }));
      useCommunity.setState((s) => ({ photos: [...s.photos.filter((p) => p.eventId !== eventId), ...list] }));
    }, () => undefined);
    return () => { a(); b(); };
  }, [eventId]);
}

export function useQuotesLive(requestId: string | undefined, asRequester: boolean, me: string | null) {
  useEffect(() => {
    if (!LIVE || !requestId || !me) return;
    const { db } = fb();
    const put = (list: CateringQuote[]) => useCommunity.setState((s) => ({ quotes: [...s.quotes.filter((q) => q.requestId !== requestId || (!asRequester && q.uid !== me)), ...list] }));
    // The requester sees every quote; a host or pro sees only their own.
    const stop = asRequester
      ? onSnapshot(collection(db, 'catering', requestId, 'quotes'), (snap) => put(snap.docs.map((d) => ({ requestId, ...(d.data() as Omit<CateringQuote, 'requestId'>) }))), () => undefined)
      : onSnapshot(doc(db, 'catering', requestId, 'quotes', me), (d) => put(d.exists() ? [{ requestId, ...(d.data() as Omit<CateringQuote, 'requestId'>) }] : []), () => undefined);
    return stop;
  }, [requestId, asRequester, me]);
}
