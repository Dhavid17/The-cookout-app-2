import React from 'react';
import { ScrollView } from 'react-native';
import Animated, { FadeInDown, FadeOutLeft, LinearTransition } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Button, Empty, Header, Screen } from '@/components/ui';
import { EventRow, SaveBtn } from '@/components/EventBits';
import { useApp } from '@/store/app';

export default function Saved() {
  const ids = useApp((s) => s.saved[s.meId ?? ''] ?? []);
  const events = useApp((s) => s.events);
  const list = ids.map((id) => events.find((e) => e.id === id)).filter((e): e is NonNullable<typeof e> => !!e);
  return (
    <Screen>
      <Header title="Saved" sub={`${list.length} event${list.length === 1 ? '' : 's'}`} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        {list.length === 0 ? (
          <Empty icon="bookmark-outline" title="Nothing saved yet" body="Tap the bookmark on any flyer to keep it here for later." action={<Button small title="Browse Discover" onPress={() => router.push('/discover')} />} />
        ) : list.map((e, i) => (
          <Animated.View key={e.id} entering={FadeInDown.delay(i * 50)} exiting={FadeOutLeft} layout={LinearTransition}>
            <EventRow e={e} right={<SaveBtn eventId={e.id} tone="surface" />} />
          </Animated.View>
        ))}
      </ScrollView>
    </Screen>
  );
}
