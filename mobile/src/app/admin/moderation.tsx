import React from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown, FadeOutRight, LinearTransition } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Avatar, Button, Card, Empty, Header, Row, Screen, Stars, Txt, tap } from '@/components/ui';
import { useApp } from '@/store/app';
import { BADGE_LABEL, useMore } from '@/store/more';
import { Image } from 'expo-image';
import { relTime, ago } from '@/lib/format';

export default function Moderation() {
  const reviews = useApp((s) => s.reviews.filter((r) => r.status === 'pending'));
  const users = useApp((s) => s.users);
  const events = useApp((s) => s.events);
  const creds = useMore((s) => s.credentials.filter((x) => x.status === 'pending'));
  return (
    <Screen>
      <Header title="To check" sub={`${reviews.length + creds.length} waiting`} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 60 }}>
        {creds.length > 0 && <Txt v="h2">Host documents · {creds.length}</Txt>}
        {creds.map((cr) => {
          const u = users.find((x) => x.id === cr.uid);
          return (
            <Card key={`${cr.uid}_${cr.kind}`} style={{ gap: 10 }}>
              <Row gap={10}>
                <Avatar name={u?.name ?? 'Host'} size={38} />
                <View style={{ flex: 1 }}><Txt v="h3">{BADGE_LABEL[cr.kind]}</Txt><Txt v="small" muted>{u?.name ?? 'Host'} · {ago(cr.submittedAt)}</Txt></View>
              </Row>
              {!!cr.docUri && <Image source={{ uri: cr.docUri }} style={{ width: '100%', height: 180, borderRadius: 12 }} contentFit="contain" accessibilityLabel="Uploaded document" />}
              <Txt v="small" muted>{[cr.number && `No. ${cr.number}`, cr.issuer, cr.expires && `Expires ${cr.expires}`].filter(Boolean).join(' · ') || 'No details given'}</Txt>
              <Row gap={10}>
                <Button style={{ flex: 1 }} small title="Approve" icon="checkmark" onPress={() => { tap('success'); void useMore.getState().reviewCredential(cr.uid, cr.kind, true); }} />
                <Button style={{ flex: 1 }} small kind="secondary" title="Reject" icon="close" onPress={() => void useMore.getState().reviewCredential(cr.uid, cr.kind, false, 'The photo was unclear or the document didn’t match. Please upload it again.')} />
              </Row>
            </Card>
          );
        })}
        {creds.length > 0 && <Txt v="h2">Reviews</Txt>}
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
