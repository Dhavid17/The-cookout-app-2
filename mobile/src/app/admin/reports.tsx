import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Button, Card, Empty, Header, Pill, Row, Screen, Segmented, Txt, tap } from '@/components/ui';
import { useApp } from '@/store/app';
import { relTime, ago } from '@/lib/format';
import type { Report } from '@/data/types';

export default function Reports() {
  const [tab, setTab] = useState<'open' | 'closed'>('open');
  const reports = useApp((s) => s.reports.filter((r) => (tab === 'open' ? r.status === 'open' : r.status !== 'open')));
  const s = useApp();
  const describe = (r: Report) => {
    if (r.targetType === 'user') { const u = s.users.find((x) => x.id === r.targetId); return { title: u?.name ?? 'Deleted user', sub: u?.suspended ? 'Suspended' : u?.email }; }
    if (r.targetType === 'event') { const e = s.events.find((x) => x.id === r.targetId); return { title: e?.title ?? 'Deleted event', sub: e ? `Status: ${e.status}` : '' }; }
    const rv = s.reviews.find((x) => x.id === r.targetId); return { title: `Review: “${rv?.text.slice(0, 60) ?? 'deleted'}”`, sub: rv ? `Status: ${rv.status}` : '' };
  };
  return (
    <Screen>
      <Header title="Reports" />
      <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}><Segmented value={tab} onChange={setTab} options={[{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }]} /></View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 60 }}>
        {reports.length === 0 ? <Empty icon="shield-checkmark-outline" title={tab === 'open' ? 'No open reports' : 'Nothing closed yet'} body="Reports from users land here." /> : reports.map((r) => {
          const d = describe(r);
          const reporter = s.users.find((u) => u.id === r.reporterId);
          const targetUserId = r.targetType === 'user' ? r.targetId : r.targetType === 'event' ? s.events.find((e) => e.id === r.targetId)?.hostId : s.reviews.find((x) => x.id === r.targetId)?.userId;
          const targetUser = s.users.find((u) => u.id === targetUserId);
          return (
            <Animated.View key={r.id} entering={FadeInDown} layout={LinearTransition}>
              <Card style={{ gap: 10 }}>
                <Row style={{ justifyContent: 'space-between' }}><Pill tone="accent" label={r.reason} /><Txt v="small" muted>{ago(r.createdAt)}</Txt></Row>
                <Txt v="h3">{d.title}</Txt>
                {!!d.sub && <Txt v="small" muted>{d.sub}</Txt>}
                {!!r.details && <Txt>“{r.details}”</Txt>}
                <Txt v="small" muted>Reported by {reporter?.name ?? 'a user'} · {r.targetType}</Txt>
                {r.status === 'open' ? (
                  <View style={{ gap: 8 }}>
                    <Row gap={8} style={{ flexWrap: 'wrap' }}>
                      {r.targetType === 'review' && <Button small kind="secondary" title="Remove review" onPress={() => { s.moderateReview(r.targetId, false); s.resolveReport(r.id, 'resolved'); tap('success'); }} />}
                      {r.targetType === 'event' && <Button small kind="secondary" title="Cancel event" onPress={() => { s.cancelEvent(r.targetId); s.resolveReport(r.id, 'resolved'); tap('success'); }} />}
                      {r.targetType === 'event' && <Button small kind="ghost" title="View" onPress={() => router.push(`/event/${r.targetId}`)} />}
                      {targetUser && !targetUser.suspended && <Button small kind="danger" title={`Suspend ${targetUser.name.split(' ')[0]}`} onPress={() => { s.setSuspended(targetUser.id, true); s.resolveReport(r.id, 'resolved'); tap('warning'); }} />}
                    </Row>
                    <Row gap={8}>
                      <Button style={{ flex: 1 }} small title="Mark resolved" onPress={() => s.resolveReport(r.id, 'resolved')} />
                      <Button style={{ flex: 1 }} small kind="ghost" title="Dismiss" onPress={() => s.resolveReport(r.id, 'dismissed')} />
                    </Row>
                  </View>
                ) : <Pill tone={r.status === 'resolved' ? 'green' : 'soft'} label={r.status === 'resolved' ? 'Resolved' : 'Dismissed'} />}
              </Card>
            </Animated.View>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
