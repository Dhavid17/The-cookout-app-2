/**
 * Find a pro: DJs, planners, caterers, photographers… Best-reviewed first. Hosts can open this from an event
 * (`?event=<id>`) so booking goes straight to that event.
 */
import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Chip, Empty, Field, Header, Screen, Txt } from '@/components/ui';
import { ProCard, PRO_ICON } from '@/components/Pros';
import { useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { hostScore } from '@/lib/ranking';
import { PRO_CATEGORIES, type ProCategory } from '@/data/types';

export default function FindPros() {
  const { event, cat } = useLocalSearchParams<{ event?: string; cat?: string }>();
  const me = useMe()!;
  const { c } = useTheme();
  const pros = useApp((s) => s.pros);
  const ev = useApp((s) => s.events.find((e) => e.id === event));
  const mine = pros.find((p) => p.id === me.id);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<ProCategory | null>(PRO_CATEGORIES.includes(cat as ProCategory) ? (cat as ProCategory) : null);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return pros
      .filter((p) => p.listed && p.id !== me.id && !me.blocked.includes(p.id))
      .filter((p) => !category || p.category === category)
      .filter((p) => !t || [p.businessName, p.category, p.tagline, p.bio, p.area].join(' ').toLowerCase().includes(t))
      // Same fair score as hosts: a new pro starts in the middle, and many good reviews beat one perfect one.
      .sort((a, b) => hostScore(b.rating, b.reviewCount) - hostScore(a.rating, a.reviewCount) || b.bookingsDone - a.bookingsDone);
  }, [pros, q, category, me.id, me.blocked]);

  return (
    <Screen>
      <Header title="Find a pro" sub={ev ? `For ${ev.title}` : 'DJs, planners, caterers & more'} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Field placeholder="Search by name, service or area" value={q} onChangeText={setQ} right={<Ionicons name="search" size={18} color={c.muted} />} returnKeyType="search" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -20 }}>
          <View style={{ width: 12 }} />
          <Chip label="All" active={!category} onPress={() => setCategory(null)} />
          {PRO_CATEGORIES.map((k) => <Chip key={k} label={k} icon={PRO_ICON[k]} active={category === k} onPress={() => setCategory(category === k ? null : k)} />)}
          <View style={{ width: 12 }} />
        </ScrollView>
        {list.length === 0 ? (
          <Empty icon="briefcase-outline" title="No pros here yet" body={category ? `No ${category.toLowerCase()} listed nearby yet. Try another service.` : 'Try a different search.'} />
        ) : list.map((p) => <ProCard key={p.id} pro={p} onPress={() => router.push(`/pros/${p.id}${event ? `?event=${event}` : ''}`)} />)}

        <View style={{ marginTop: 10, padding: 18, borderRadius: 22, borderWidth: 1, borderColor: c.line, gap: 8 }}>
          <Txt v="h3">{mine ? 'Your business page' : 'Do you offer a service?'}</Txt>
          <Txt muted>{mine ? (mine.listed ? 'Hosts can find and book you.' : 'Your page is hidden. List it so hosts can book you.') : 'DJs, planners, caterers, photographers and more: list your business and get booked by hosts on Cookout.'}</Txt>
          <Button small kind="ink" title={mine ? 'Edit my page' : 'List my business'} onPress={() => router.push('/pros/edit')} style={{ alignSelf: 'flex-start' }} />
        </View>
      </ScrollView>
    </Screen>
  );
}
