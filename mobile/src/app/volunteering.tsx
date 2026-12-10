/** Every shift I applied for, and where each request stands. */
import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Empty, Header, Pill, Row, Screen, Txt } from '@/components/ui';
import { useApp, useMe } from '@/store/app';
import { dayLabel } from '@/lib/format';

const STATUS = { pending: { label: 'Waiting for host', tone: 'gold' }, approved: { label: 'Confirmed', tone: 'green' }, declined: { label: 'Not this time', tone: 'soft' }, withdrawn: { label: 'Withdrawn', tone: 'soft' } } as const;

export default function MyVolunteering() {
  const me = useMe()!;
  const apps = useApp((s) => s.volunteerApps.filter((a) => a.userId === s.meId));
  const events = useApp((s) => s.events);
  const rows = apps
    .map((a) => ({ a, e: events.find((x) => x.id === a.eventId) }))
    .sort((x, y) => +new Date(y.e?.start ?? 0) - +new Date(x.e?.start ?? 0));
  const upcoming = rows.filter((r) => r.e && new Date(r.e.end).getTime() > Date.now());
  const past = rows.filter((r) => !upcoming.includes(r));

  const card = ({ a, e }: (typeof rows)[number]) => {
    const role = e?.volunteerRoles.find((r) => r.id === a.roleId);
    return (
      <Card key={a.id} style={{ gap: 8 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }} gap={10}>
          <View style={{ flex: 1 }}>
            <Txt v="h3" numberOfLines={1}>{e?.title ?? 'Event'}</Txt>
            <Txt v="small" muted>{role ? `${role.title} · ${role.shift}` : 'Shift removed'}{e ? ` · ${dayLabel(e.start)}` : ''}</Txt>
          </View>
          <Pill tone={STATUS[a.status].tone} label={STATUS[a.status].label} />
        </Row>
        {e && <Row gap={8}>
          <Button small kind="secondary" title="Event" onPress={() => router.push(`/event/${e.id}`)} />
          {(a.status === 'approved' || a.status === 'pending') && <Button small kind="secondary" icon="chatbubble-outline" title="Message host" onPress={() => router.push(`/chat/${useApp.getState().openThread(e.hostId)}`)} />}
        </Row>}
      </Card>
    );
  };

  return (
    <Screen>
      <Header title="My volunteering" sub={me.volunteerProfile ? 'Your form is saved for next time' : undefined} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 60 }}>
        {rows.length === 0 ? (
          <Empty icon="hand-right-outline" title="No shifts yet" body="Events looking for help show “Lend a hand”. Apply for a shift and the host confirms you." action={<Button small title="Browse events" onPress={() => router.replace('/discover')} />} />
        ) : <>
          {upcoming.length > 0 && <Txt v="h2">Coming up</Txt>}
          {upcoming.map(card)}
          {past.length > 0 && <Txt v="h2" style={{ marginTop: 8 }}>Past</Txt>}
          {past.map(card)}
        </>}
      </ScrollView>
    </Screen>
  );
}
