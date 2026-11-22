import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Button, Empty, Screen, Segmented, Txt } from './ui';
import { TicketStub } from './TicketStub';
import { useApp } from '@/store/app';

/** My Tickets — every plate, ticket and RSVP with a QR code. Also reachable from Me for hosts/admins. */
export function TicketsList() {
  const [tab, setTab] = useState<'up' | 'past'>('up');
  const tickets = useApp((s) => s.tickets.filter((t) => t.userId === s.meId));
  const events = useApp((s) => s.events);
  const rows = tickets
    .map((t) => ({ t, e: events.find((e) => e.id === t.eventId)! }))
    .filter((r) => r.e && (tab === 'up' ? new Date(r.e.end).getTime() > Date.now() : new Date(r.e.end).getTime() <= Date.now()))
    .sort((a, b) => (tab === 'up' ? 1 : -1) * (+new Date(a.e.start) - +new Date(b.e.start)));
  return (
    <>
      <View style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
        <Segmented value={tab} onChange={setTab} options={[{ value: 'up', label: 'Upcoming' }, { value: 'past', label: 'Past' }]} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 14, paddingBottom: 130 }}>
        {rows.length === 0 ? (
          <Empty icon="ticket-outline" title={tab === 'up' ? 'No plates yet' : 'Nothing here yet'} body={tab === 'up' ? 'When you buy a plate or RSVP, your ticket and QR code show up here.' : 'Events you’ve been to will show up here so you can leave a review.'} action={tab === 'up' ? <Button small title="Find a cookout" onPress={() => router.push('/discover')} /> : undefined} />
        ) : rows.map(({ t, e }, i) => (
          <Animated.View key={t.id} entering={FadeInDown.delay(i * 60).springify().damping(18)}>
            <TicketStub t={t} e={e} onPress={() => router.push(`/ticket/${t.id}`)} />
          </Animated.View>
        ))}
      </ScrollView>
    </>
  );
}

