import React from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown, FadeOutRight, LinearTransition } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Avatar, Button, Card, Empty, Header, Row, Screen, Stars, Txt, tap } from '@/components/ui';
import { useApp } from '@/store/app';
import { relTime, ago } from '@/lib/format';

export default function Moderation() {
  const reviews = useApp((s) => s.reviews.filter((r) => r.status === 'pending'));
  const users = useApp((s) => s.users);
  const events = useApp((s) => s.events);
  return (
    <Screen>
      <Header title="Reviews to check" sub={`${reviews.length} waiting`} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 60 }}>
        {reviews.length === 0 ? <Empty icon="checkmark-done-outline" title="All reviews checked" body="New reviews show up here before guests can see them." /> : reviews.map((r) => {
          const u = users.find((x) => x.id === r.userId);
          const e = events.find((x) => x.id === r.eventId);
          const h = users.find((x) => x.id === r.hostId);
          const flags = [/https?:|www\.|link in bio/i.test(r.text) && 'Contains a link', r.text === r.text.toUpperCase() && r.text.length > 10 && 'ALL CAPS', /!{3,}/.test(r.text) && 'Lots of !!!'].filter(Boolean) as string[];
          return (
            <Animated.View key={r.id} entering={FadeInDown} exiting={FadeOutRight} layout={LinearTransition}>
              <Card style={{ gap: 10 }}>
                <Row gap={10}>
                  <Avatar name={u?.name ?? 'Guest'} size={38} />
                  <View style={{ flex: 1 }}><Txt v="h3">{u?.name}</Txt><Txt v="small" muted>on {e?.title} · {h?.name} · {ago(r.createdAt)}</Txt></View>
                  <Stars value={r.rating} size={13} />
                </Row>
                <Txt>{r.text}</Txt>
                {flags.length > 0 && <Txt v="small" color="#C2321B">⚑ {flags.join(' · ')}</Txt>}
                <Row gap={10}>
                  <Button style={{ flex: 1 }} small title="Approve" icon="checkmark" onPress={() => { tap('success'); useApp.getState().moderateReview(r.id, true); }} />
                  <Button style={{ flex: 1 }} small kind="secondary" title="Remove" icon="close" onPress={() => useApp.getState().moderateReview(r.id, false)} />
                </Row>
                <Button small kind="ghost" title="View event" onPress={() => router.push(`/event/${r.eventId}`)} />
              </Card>
            </Animated.View>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
