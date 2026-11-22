import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Chip, Header, Screen } from '@/components/ui';
import { EventRow } from '@/components/EventBits';
import { statusPill } from '@/components/HostDashboard';
import { useApp } from '@/store/app';
import type { EventStatus } from '@/data/types';

const ST: (EventStatus | 'all')[] = ['all', 'pending', 'approved', 'changes', 'rejected', 'draft', 'cancelled'];

export default function AllEvents() {
  const [st, setSt] = useState<EventStatus | 'all'>('all');
  const events = useApp((s) => s.events.filter((e) => st === 'all' || e.status === st));
  return (
    <Screen>
      <Header title="All events" sub={`${events.length} shown`} />
      <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: 8 }}>{ST.map((s) => <Chip key={s} label={s[0].toUpperCase() + s.slice(1)} active={st === s} onPress={() => setSt(s)} />)}</ScrollView></View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }}>
        {events.map((e) => <EventRow key={e.id} e={e} right={statusPill(e.status)} onPress={() => router.push(e.status === 'pending' ? `/admin/review/${e.id}` : `/event/${e.id}`)} />)}
      </ScrollView>
    </Screen>
  );
}
