import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Chip, Empty, Field, Row, Screen, Txt } from '@/components/ui';
import { EventRow } from '@/components/EventBits';
import { isLive, useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { isThisWeekend, lowestPrice, miles } from '@/lib/format';
import { currentPosition } from '@/services/location';
import { DEFAULT_CENTER } from '@/data/seed';
import { DIET_LABEL, DIET_TAGS, type DietTag } from '@/data/types';
import { hostStats, rankEvents } from '@/lib/ranking';

type F = 'now' | 'following' | 'weekend' | 'free' | 'under15' | 'near';
const FILTERS: { key: F; label: string }[] = [
  { key: 'now', label: 'Happening now' }, { key: 'following', label: 'Hosts I follow' }, { key: 'weekend', label: 'This weekend' }, { key: 'free', label: 'Free' }, { key: 'under15', label: 'Under $15' }, { key: 'near', label: 'Within 5 miles' },
];
const SUGGEST = ['Oxtails', 'Fish fry', 'Brisket', 'Tacos', 'Block party', 'Cascade Ave', 'Mt. Zion'];

export default function Search() {
  const { c } = useTheme();
  const me = useMe()!;
  const events = useApp((s) => s.events);
  const users = useApp((s) => s.users);
  const reviews = useApp((s) => s.reviews);
  const [q, setQ] = useState('');
  const [f, setF] = useState<F[]>([]);
  const [diet, setDiet] = useState<DietTag[]>([]);
  const [pos, setPos] = useState(DEFAULT_CENTER);
  useEffect(() => { if (f.includes('near')) currentPosition().then((p) => setPos({ lat: p.lat, lng: p.lng })); }, [f]);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    const found = events.filter((e) => {
      if (!isLive(e) || me.blocked.includes(e.hostId)) return false;
      if (f.includes('now') && new Date(e.start).getTime() > Date.now()) return false;
      if (f.includes('following') && !me.following?.includes(e.hostId)) return false;
      if (diet.length && !e.items.some((i) => diet.every((d) => i.tags?.includes(d)))) return false;
      if (f.includes('weekend') && !isThisWeekend(e.start)) return false;
      if (f.includes('free') && lowestPrice(e) !== 0) return false;
      if (f.includes('under15') && lowestPrice(e) >= 15) return false;
      if (f.includes('near') && miles(pos, e.venue) > 5) return false;
      if (!t) return f.length > 0 || diet.length > 0;
      const host = users.find((u) => u.id === e.hostId);
      const hay = [e.title, e.tagline, e.category, e.description, e.venue.name, e.venue.address, host?.name, host?.groupName, ...e.items.map((i) => `${i.name} ${i.description ?? ''}`)].join(' ').toLowerCase();
      return t.split(/\s+/).every((w) => hay.includes(w));
    });
    return rankEvents(found, hostStats(users, reviews));
  }, [q, f, diet, events, users, reviews, me.blocked, me.following, pos]);

  const active = q.trim().length > 0 || f.length > 0 || diet.length > 0;

  return (
    <Screen>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 14 }}>
        <Row gap={12}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name={Platform.OS === 'ios' ? 'chevron-back' : 'arrow-back'} size={26} color={c.ink} />
          </Pressable>
          <Txt v="display">Search</Txt>
        </Row>
        <Field
          value={q} onChangeText={setQ} placeholder="Dish, place, street or host" returnKeyType="search" autoCorrect={false} autoFocus
          right={q ? <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear search"><Ionicons name="close-circle" size={20} color={c.muted} /></Pressable> : <Ionicons name="search" size={20} color={c.muted} />}
        />
      </View>
      <View style={{ paddingVertical: 12 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {FILTERS.map((x) => <Chip key={x.key} label={x.label} active={f.includes(x.key)} onPress={() => setF(f.includes(x.key) ? f.filter((k) => k !== x.key) : [...f, x.key])} />)}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingTop: 8 }}>
          {DIET_TAGS.filter((d) => d !== 'spicy').map((d) => (
            <Chip key={d} icon="leaf-outline" label={DIET_LABEL[d]} active={diet.includes(d)} onPress={() => setDiet(diet.includes(d) ? diet.filter((k) => k !== d) : [...diet, d])} />
          ))}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 130 }} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        {!active ? (
          <Animated.View entering={FadeInDown} style={{ gap: 12, paddingTop: 8 }}>
            <Txt v="label" muted>Try searching for</Txt>
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              {SUGGEST.map((s) => <Chip key={s} label={s} icon="search" onPress={() => setQ(s)} />)}
            </Row>
          </Animated.View>
        ) : results.length === 0 ? (
          <Empty icon="search-outline" title="No matches" body="Try a different dish or street, or remove a filter." />
        ) : (
          <>
            <Txt v="label" muted style={{ marginBottom: 4 }}>{results.length} result{results.length > 1 ? 's' : ''}</Txt>
            {results.map((e, i) => (
              <Animated.View key={e.id} entering={FadeInDown.delay(i * 40)}>
                <EventRow e={e} right={f.includes('near') ? <Txt v="small" muted>{miles(pos, e.venue).toFixed(1)} mi</Txt> : undefined} />
              </Animated.View>
            ))}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
