/** Neighborhoods: the ones you follow, and the busiest ones right now. */
import React from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Card, Divider, Header, ListRow, Screen, Txt } from '@/components/ui';
import { useApp, useMe } from '@/store/app';
import { areaOf } from '@/lib/areas';
import { useT } from '@/lib/i18n';

export default function Areas() {
  const t = useT();
  const me = useMe();
  const events = useApp((s) => s.events);
  const users = useApp((s) => s.users);
  if (!me) return null;
  const counts = new Map<string, number>();
  for (const e of events) {
    if (e.status !== 'approved' || e.isPrivate || new Date(e.end).getTime() < Date.now()) continue;
    const a = areaOf(e, users.find((u) => u.id === e.hostId));
    if (a) counts.set(a, (counts.get(a) ?? 0) + 1);
  }
  const busy = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  const mine = me.followAreas ?? [];
  const row = (a: string, n?: number) => <ListRow key={a} icon="map-outline" title={a} sub={n !== undefined ? `${n} coming up` : undefined} onPress={() => router.push(`/area/${encodeURIComponent(a)}`)} />;
  return (
    <Screen>
      <Header title={t('Neighborhoods')} sub="Follow the places you go" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 14 }}>
        {mine.length > 0 && <><Txt v="label" muted>Following</Txt><Card style={{ paddingVertical: 4 }}>{mine.map((a, i) => <React.Fragment key={a}>{i > 0 && <Divider />}{row(a, counts.get(a) ?? 0)}</React.Fragment>)}</Card></>}
        <Txt v="label" muted>Busy right now</Txt>
        <Card style={{ paddingVertical: 4 }}>{busy.map(([a, n], i) => <React.Fragment key={a}>{i > 0 && <Divider />}{row(a, n)}</React.Fragment>)}</Card>
      </ScrollView>
    </Screen>
  );
}
