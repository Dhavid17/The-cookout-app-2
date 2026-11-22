import React from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Card, Divider, Empty, IconBtn, ListRow, Pill, PressableScale, Row, Screen, Stat, Txt } from '@/components/ui';
import { Flyer } from '@/components/Flyer';
import { useCountUp } from '@/components/motion';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { dayLabel, relTime, revenue, ago } from '@/lib/format';

export default function Console() {
  const { c } = useTheme();
  const events = useApp((s) => s.events);
  const users = useApp((s) => s.users);
  const reviews = useApp((s) => s.reviews.filter((r) => r.status === 'pending'));
  const reports = useApp((s) => s.reports.filter((r) => r.status === 'open'));
  const tickets = useApp((s) => s.tickets);
  const unread = useApp((s) => s.notifications.filter((n) => n.userId === s.meId && !n.read).length);
  const queue = events.filter((e) => e.status === 'pending').sort((a, b) => +new Date(a.updatedAt) - +new Date(b.updatedAt));
  const gmv = useCountUp(events.reduce((a, e) => a + revenue(e), 0));
  const fees = useCountUp(tickets.reduce((a, t) => a + t.fee, 0));

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 130 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View><Txt v="label" color={c.accent}>Admin</Txt><Txt v="display">Console</Txt></View>
          <IconBtn name="notifications-outline" label="Notifications" onPress={() => router.push('/notifications')} badge={unread} />
        </Row>
        <Row gap={10}>
          <Stat tone="ink" label="Plate sales" value={`$${Math.round(gmv).toLocaleString()}`} sub="All hosts" />
          <Stat tone="accent" label="Fees" value={`$${Math.round(fees).toLocaleString()}`} sub="$2.50 / ticket" />
        </Row>
        <Row gap={10}>
          <Stat label="Live events" value={String(events.filter((e) => e.status === 'approved' && +new Date(e.end) > Date.now()).length)} />
          <Stat label="Hosts" value={String(users.filter((u) => u.role === 'host').length)} />
          <Stat label="Users" value={String(users.length)} />
        </Row>

        <View style={{ gap: 10 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt v="h2">Events to review</Txt>
            <Pill tone={queue.length ? 'accent' : 'green'} label={queue.length ? `${queue.length} waiting` : 'All clear'} />
          </Row>
          {queue.length === 0 ? <Empty icon="checkmark-done-outline" title="Queue is empty" body="New and changed events land here before they go on Discover." /> : queue.map((e, i) => {
            const h = users.find((u) => u.id === e.hostId);
            return (
              <Animated.View key={e.id} entering={FadeInDown.delay(i * 60)}>
                <PressableScale onPress={() => router.push(`/admin/review/${e.id}`)} scaleTo={0.98} style={{ flexDirection: 'row', gap: 12, padding: 12, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, alignItems: 'center' }}>
                  <Flyer event={e} width={64} height={84} compact />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Txt v="h3" numberOfLines={1}>{e.title}</Txt>
                    <Txt v="small" muted>{h?.name} · {e.category}</Txt>
                    <Txt v="small" muted>{dayLabel(e.start)} · submitted {ago(e.updatedAt)}</Txt>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={c.muted} />
                </PressableScale>
              </Animated.View>
            );
          })}
        </View>

        <Card style={{ paddingVertical: 4 }}>
          <ListRow icon="star-half-outline" title="Reviews to check" sub="Approve before they show" onPress={() => router.push('/admin/moderation')} right={<Pill tone={reviews.length ? 'accent' : 'soft'} label={String(reviews.length)} />} />
          <Divider />
          <ListRow icon="flag-outline" title="Reports" sub="People and content flagged by users" onPress={() => router.push('/admin/reports')} right={<Pill tone={reports.length ? 'accent' : 'soft'} label={String(reports.length)} />} />
          <Divider />
          <ListRow icon="people-outline" title="Users" sub="Search, suspend, change roles" onPress={() => router.push('/admin/users')} />
          <Divider />
          <ListRow icon="albums-outline" title="All events" sub="Every event, any status" onPress={() => router.push('/admin/events')} />
        </Card>
      </ScrollView>
    </Screen>
  );
}
