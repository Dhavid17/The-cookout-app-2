/** Events where you're on the host's team: scan tickets, or edit if you're a co-host. */
import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Empty, Header, Pill, Row, Screen, Txt } from '@/components/ui';
import { useApp } from '@/store/app';
import { dayLabel } from '@/lib/format';

export default function Helping() {
  const meId = useApp((s) => s.meId);
  const events = useApp((s) => s.events);
  const users = useApp((s) => s.users);
  const mine = events
    .filter((e) => e.cohosts?.some((x) => x.uid === meId) && e.status !== 'cancelled' && new Date(e.end).getTime() > Date.now())
    .sort((a, b) => +new Date(a.start) - +new Date(b.start));
  return (
    <Screen>
      <Header title="Events I help with" sub="When a host adds you to their team" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 10 }}>
        {mine.length === 0 ? <Empty icon="people-outline" title="Nothing yet" body="When a host adds you as a co-host or door help, the event shows up here." /> : mine.map((e) => {
          const role = e.cohosts!.find((x) => x.uid === meId)!.role;
          const host = users.find((u) => u.id === e.hostId);
          return (
            <Card key={e.id} style={{ gap: 10 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}><Txt v="h3" numberOfLines={1}>{e.title}</Txt><Txt v="small" muted>{dayLabel(e.start)} · {host?.groupName ?? host?.name ?? 'Host'}</Txt></View>
                <Pill tone={role === 'manager' ? 'accent' : 'soft'} label={role === 'manager' ? 'Co-host' : 'Door'} />
              </Row>
              <Row gap={8}>
                <Button small style={{ flex: 1 }} kind="ink" title="Scan tickets" icon="qr-code-outline" onPress={() => router.push(`/hosting/scan/${e.id}`)} />
                {role === 'manager' && <Button small style={{ flex: 1 }} kind="secondary" title="Edit event" icon="create-outline" onPress={() => router.push(`/hosting/create?id=${e.id}`)} />}
              </Row>
            </Card>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
