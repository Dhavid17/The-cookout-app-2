import React from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown, FadeOutLeft, LinearTransition } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Avatar, Button, Card, Empty, Header, PressableScale, Screen, Txt } from '@/components/ui';
import { FollowButton } from '@/components/Extras';
import { isLive, useApp, useMe } from '@/store/app';
import { dayLabel } from '@/lib/format';

export default function Following() {
  const me = useMe();
  const users = useApp((s) => s.users);
  const events = useApp((s) => s.events);
  const hosts = (me?.following ?? []).map((id) => users.find((u) => u.id === id)).filter((u): u is NonNullable<typeof u> => !!u);
  return (
    <Screen>
      <Header title="Following" sub={`${hosts.length} host${hosts.length === 1 ? '' : 's'} · you hear first when they post`} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 10 }}>
        {hosts.length === 0 ? (
          <Empty icon="heart-outline" title="Follow your favorite cooks" body="Tap Follow on any host and we’ll tell you the moment their next flyer goes up." action={<Button small title="Browse Discover" onPress={() => router.push('/discover')} />} />
        ) : hosts.map((h, i) => {
          const next = events.filter((e) => e.hostId === h.id && isLive(e) && !e.isPrivate).sort((a, b) => +new Date(a.start) - +new Date(b.start))[0];
          return (
            <Animated.View key={h.id} entering={FadeInDown.delay(i * 50)} exiting={FadeOutLeft} layout={LinearTransition}>
              <PressableScale onPress={() => router.push(`/hosts/${h.id}`)} scaleTo={0.98}>
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Avatar name={h.name} uri={h.avatarUri} size={48} />
                  <View style={{ flex: 1 }}>
                    <Txt v="h3" numberOfLines={1}>{h.groupName ?? h.name}</Txt>
                    <Txt v="small" muted numberOfLines={1}>{next ? `Next: ${next.title} · ${dayLabel(next.start)}` : 'No upcoming events yet'}</Txt>
                  </View>
                  <FollowButton hostId={h.id} />
                </Card>
              </PressableScale>
            </Animated.View>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
