/** Catering: ask local cooks to quote on a party, or (for hosts and pros) quote on open requests. */
import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Empty, Header, Pill, Row, Screen, Segmented, Txt } from '@/components/ui';
import { useApp, useMe } from '@/store/app';
import { useCommunity } from '@/store/community';
import { money } from '@/lib/format';
import type { CateringRequest } from '@/data/types';

export function CateringCard({ r, mine }: { r: CateringRequest; mine?: boolean }) {
  return (
    <Pressable onPress={() => router.push(`/catering/${r.id}`)} accessibilityRole="button" accessibilityLabel={`${r.occasion}, ${r.headcount} people, ${r.area}`}>
    <Card style={{ gap: 6 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="h3" style={{ flex: 1 }} numberOfLines={1}>{r.occasion}</Txt>
        <Pill tone={r.status === 'open' ? 'green' : r.status === 'booked' ? 'accent' : 'soft'} label={r.status === 'open' ? (mine ? `${r.quotes} quote${r.quotes === 1 ? '' : 's'}` : 'Open') : r.status === 'booked' ? 'Booked' : 'Closed'} />
      </Row>
      <Txt v="small" muted>{r.headcount} people · {r.date} · {r.area}{r.budget ? ` · budget ${money(r.budget)}` : ''}</Txt>
      {!!r.notes && <Txt v="small" numberOfLines={2}>{r.notes}</Txt>}
    </Card>
    </Pressable>
  );
}

export default function Catering() {
  const me = useMe();
  const all = useCommunity((s) => s.catering);
  const isPro = useApp((s) => s.pros.some((p) => p.id === s.meId));
  const cooks = me?.role === 'host' || me?.role === 'admin' || isPro;
  const [tab, setTab] = useState<'mine' | 'open'>(cooks ? 'open' : 'mine');
  if (!me) return null;
  const mine = all.filter((r) => r.uid === me.id);
  const open = all.filter((r) => r.status === 'open' && r.uid !== me.id);
  return (
    <Screen>
      <Header title="Catering" sub="Food for a party, a reunion or the office" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 12 }}>
        <Button title="Ask for quotes" icon="add" onPress={() => router.push('/catering/new')} />
        {cooks && <Segmented<'mine' | 'open'> value={tab} onChange={setTab} options={[{ value: 'open', label: `Open requests · ${open.length}` }, { value: 'mine', label: 'My requests' }]} />}
        <View style={{ gap: 10 }}>
          {(tab === 'open' ? open : mine).length === 0
            ? <Empty icon="restaurant-outline" title={tab === 'open' ? 'No open requests' : 'No requests yet'} body={tab === 'open' ? 'When someone near you needs catering, it shows up here and you get a heads-up.' : 'Tell local cooks what you need. They send quotes and you pick one.'} />
            : (tab === 'open' ? open : mine).map((r) => <CateringCard key={r.id} r={r} mine={tab === 'mine'} />)}
        </View>
      </ScrollView>
    </Screen>
  );
}
