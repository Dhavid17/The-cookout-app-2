/** A neighborhood page: what's coming up there, and a follow button for new-event alerts. */
import React from 'react';
import { ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, Empty, Header, Screen, Txt } from '@/components/ui';
import { EventRow } from '@/components/EventBits';
import { useApp, useMe } from '@/store/app';
import { useCommunity } from '@/store/community';
import { areaOf, sameArea } from '@/lib/areas';

export default function AreaPage() {
  const { name: raw } = useLocalSearchParams<{ name: string }>();
  const name = decodeURIComponent(String(raw ?? ''));
  const me = useMe();
  const events = useApp((s) => s.events);
  const users = useApp((s) => s.users);
  if (!me || !name) return null;
  const now = Date.now();
  const list = events
    .filter((e) => e.status === 'approved' && !e.isPrivate && new Date(e.end).getTime() > now && sameArea(areaOf(e, users.find((u) => u.id === e.hostId)), name))
    .sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const following = (me.followAreas ?? []).some((a) => sameArea(a, name));
  return (
    <Screen>
      <Header title={name} sub={`${list.length} coming up`} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 12 }}>
        <Button kind={following ? 'secondary' : 'primary'} icon={following ? 'checkmark' : 'notifications-outline'} title={following ? `Following ${name}` : `Follow ${name}`} onPress={() => useCommunity.getState().toggleAreaFollow(name)} />
        <Txt v="small" muted>{following ? 'You’ll get a heads-up when something new is posted here.' : 'Get a heads-up when someone posts a new event here.'}</Txt>
        {list.length === 0 ? <Empty icon="map-outline" title="Quiet right now" body="Nothing coming up here yet. Follow to hear about the next one." /> : list.map((e) => <EventRow key={e.id} e={e} />)}
      </ScrollView>
    </Screen>
  );
}
