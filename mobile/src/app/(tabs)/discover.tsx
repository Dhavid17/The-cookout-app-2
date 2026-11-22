import React, { useEffect, useMemo, useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, FadeIn, FadeInDown, interpolate, LinearTransition, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Chip, Empty, IconBtn, PressableScale, Row, Segmented, Txt, Pill } from '@/components/ui';
import { Coverflow3D, LiveDot } from '@/components/motion';
import { Flyer, FlyerArt } from '@/components/Flyer';
import { EventRow, SaveBtn } from '@/components/EventBits';
import { useTour, useTourTarget } from '@/components/Tour';
import { isFeatured, isLive, useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';
import { dayLabel, isThisWeekend, lowestPrice, platesLeft, timeRange } from '@/lib/format';
import type { CookoutEvent } from '@/data/types';

type Filter = 'weekend' | 'free' | 'trucks' | 'fundraisers';
const FILTERS: { key: Filter; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'weekend', label: 'This weekend', icon: 'calendar-outline' },
  { key: 'free', label: 'Free', icon: 'pricetag-outline' },
  { key: 'trucks', label: 'Food trucks', icon: 'bus-outline' },
  { key: 'fundraisers', label: 'Fundraisers', icon: 'heart-outline' },
];

const interestToCategory: Record<string, string[]> = {
  Food: ['Food'], Music: ['Music'], Sports: ['Sports'], Fundraisers: ['Fundraiser'], 'Food trucks': ['Food Truck'], Church: ['Church', 'Fundraiser'], Family: ['Community', 'Sports'], Dancing: ['Music'], Games: ['Sports'], Outdoors: ['Sports', 'Community'],
};

export default function Discover() {
  const { c } = useTheme();
  const me = useMe()!;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tour?: string }>();
  const events = useApp((s) => s.events);
  const users = useApp((s) => s.users);
  const unreadNotifs = useApp((s) => s.notifications.filter((n) => n.userId === s.meId && !n.read).length);
  const [view, setView] = useState<'flyer' | 'board'>('flyer');
  const [filters, setFilters] = useState<Filter[]>([]);
  const [idx, setIdx] = useState(0);
  const { startTour } = useTour();
  const toggleRef = useTourTarget('view-toggle');
  const filterRef = useTourTarget('filters');

  useEffect(() => {
    startTour('discover', [
      { key: 'view-toggle', title: 'Two ways to browse', body: 'Flyers lets you swipe big posters. Board lists everything by day — great for planning the weekend.' },
      { key: 'filters', title: 'One-tap filters', body: 'Narrow things down to this weekend, free events, food trucks or fundraisers.' },
      { key: 'tab-center', title: me.role === 'guest' ? 'Your tickets live here' : me.role === 'host' ? 'Your hosting hub' : 'Admin console', body: me.role === 'guest' ? 'Every plate and RSVP with the QR code you show at the door.' : me.role === 'host' ? 'Create flyers, track sales and scan guests in.' : 'Review new events, reviews and reports.' },
      { key: 'tabbar', title: 'Everything else', body: 'Search, your inbox and your profile & settings. You can replay this tour from Settings.' },
    ], params.tour === '1');
  }, [params.tour, startTour, me.role]);

  const blockedHosts = me.blocked;
  const live = useMemo(() => events.filter((e) => isLive(e) && !blockedHosts.includes(e.hostId)), [events, blockedHosts]);
  const featured = live.filter(isFeatured);
  const trucksLive = live.filter((e) => e.truck?.live);

  const list = useMemo(() => {
    const cats = me.interests.flatMap((i) => interestToCategory[i] ?? []);
    return live
      .filter((e) => (!filters.includes('weekend') || isThisWeekend(e.start)) && (!filters.includes('free') || lowestPrice(e) === 0)
        && (!filters.includes('trucks') || e.category === 'Food Truck') && (!filters.includes('fundraisers') || e.category === 'Fundraiser' || e.donations))
      .sort((a, b) => {
        const sa = cats.includes(a.category) ? 0 : 1;
        const sb = cats.includes(b.category) ? 0 : 1;
        // Within the next 3 days, interest matches rise to the top; otherwise chronological.
        const near = (e: CookoutEvent) => new Date(e.start).getTime() - Date.now() < 3 * 86400000;
        if (near(a) && near(b) && sa !== sb) return sa - sb;
        return new Date(a.start).getTime() - new Date(b.start).getTime();
      });
  }, [live, filters, me.interests]);

  const byDay = useMemo(() => {
    const m = new Map<string, CookoutEvent[]>();
    list.forEach((e) => { const k = dayLabel(e.start); m.set(k, [...(m.get(k) ?? []), e]); });
    return [...m.entries()];
  }, [list]);

  // Parallax header
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({ onScroll: (e) => { y.value = e.contentOffset.y; } });
  const art = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(y.value, [-200, 0, 300], [-60, 0, 150], Extrapolation.CLAMP) }, { scale: interpolate(y.value, [-200, 0], [1.3, 1], Extrapolation.CLAMP) }] }));
  const title = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [0, 140], [1, 0], Extrapolation.CLAMP), transform: [{ translateY: interpolate(y.value, [0, 200], [0, 60], Extrapolation.CLAMP) }] }));
  const bar = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [120, 180], [0, 1], Extrapolation.CLAMP) }));

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const flyerW = Math.min(width * 0.74, 340);
  const flyerH = flyerW * 1.32;
  const current = list[Math.min(idx, list.length - 1)];
  const headH = 250 + insets.top;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        {/* Parallax header */}
        <View style={{ height: headH, overflow: 'hidden', backgroundColor: palette.charcoal }}>
          <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: headH + 160 }, art]}>
            <FlyerArt motif="sun" bg={palette.charcoal} ink={palette.paper} accent={palette.ember} w={width} h={headH + 160} />
          </Animated.View>
          <Row style={{ position: 'absolute', top: insets.top + 10, left: 20, right: 20, justifyContent: 'space-between' }}>
            <Row gap={8}>
              <Ionicons name="location" size={16} color={palette.mustard} />
              <Txt v="bodyStrong" color={palette.paper}>{me.area || 'Near you'}</Txt>
            </Row>
            <Row gap={10}>
              <IconBtn name="bookmark-outline" tone="glass" label="Saved events" onPress={() => router.push('/saved')} size={42} />
              <IconBtn name="notifications-outline" tone="glass" label="Notifications" onPress={() => router.push('/notifications')} size={42} badge={unreadNotifs} />
            </Row>
          </Row>
          <Animated.View style={[{ position: 'absolute', left: 20, right: 20, bottom: 30, gap: 6 }, title]}>
            <Txt v="label" color={palette.mustard}>{greet}, {me.name.split(' ')[0]}</Txt>
            <Txt v="display" color={palette.paper}>What’s cooking{'\n'}this week?</Txt>
          </Animated.View>
        </View>

        <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -22, paddingTop: 20, gap: 18 }}>
          {trucksLive.length > 0 && (
            <Animated.View entering={FadeInDown.delay(100)} style={{ paddingHorizontal: 20 }}>
              <PressableScale onPress={() => router.push('/trucks')} style={{ backgroundColor: c.ink, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: palette.ember, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="bus" size={22} color={palette.cream} />
                </View>
                <View style={{ flex: 1 }}>
                  <Row gap={8}><LiveDot size={8} /><Txt v="label" color={palette.mustard}>Live now</Txt></Row>
                  <Txt v="h3" color={c.bg}>{trucksLive.length} food truck{trucksLive.length > 1 ? 's' : ''} serving near you</Txt>
                </View>
                <Ionicons name="map-outline" size={20} color={c.bg} />
              </PressableScale>
            </Animated.View>
          )}

          {featured.length > 0 && (
            <View style={{ gap: 10 }}>
              <Row style={{ paddingHorizontal: 20 }} gap={6}><Ionicons name="sparkles" size={14} color={c.accent} /><Txt v="label" color={c.accent}>Featured</Txt></Row>
              <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
                {featured.map((e) => (
                  <PressableScale key={e.id} onPress={() => router.push(`/event/${e.id}`)}><Flyer event={e} width={150} height={190} compact /></PressableScale>
                ))}
              </Animated.ScrollView>
            </View>
          )}

          <View style={{ paddingHorizontal: 20, gap: 12 }}>
            <View ref={toggleRef} collapsable={false}>
              <Segmented value={view} onChange={setView} options={[{ value: 'flyer', label: 'Flyers', icon: 'albums-outline' }, { value: 'board', label: 'Board', icon: 'list-outline' }]} />
            </View>
          </View>
          <View ref={filterRef} collapsable={false}>
            <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              {FILTERS.map((f) => (
                <Chip key={f.key} label={f.label} icon={f.icon} active={filters.includes(f.key)} onPress={() => { setIdx(0); setFilters(filters.includes(f.key) ? filters.filter((x) => x !== f.key) : [...filters, f.key]); }} />
              ))}
            </Animated.ScrollView>
          </View>

          {list.length === 0 ? (
            <Empty icon="flame-outline" title="Nothing on the grill" body="No events match those filters yet. Try clearing one, or check back — new flyers go up every day." action={<Chip label="Clear filters" icon="close" onPress={() => setFilters([])} />} />
          ) : view === 'flyer' ? (
            <Animated.View key={filters.join()} entering={FadeIn.duration(300)} style={{ gap: 6 }}>
              <Coverflow3D
                data={list}
                keyOf={(e) => e.id}
                itemWidth={flyerW}
                height={flyerH}
                onIndexChange={setIdx}
                renderItem={(e) => (
                  <PressableScale onPress={() => router.push(`/event/${e.id}`)} scaleTo={0.97} haptic>
                    <Flyer event={e} width={flyerW} height={flyerH} hostName={users.find((u) => u.id === e.hostId)?.name} />
                  </PressableScale>
                )}
              />
              {current && (
                <Animated.View key={current.id} entering={FadeInDown.springify().damping(18)} layout={LinearTransition} style={{ marginHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Txt v="h3" numberOfLines={1}>{current.title}</Txt>
                    <Txt v="small" muted>{dayLabel(current.start)} · {timeRange(current.start, current.end)}</Txt>
                    {current.items.length > 0 && <Txt v="small" color={c.accent}>{platesLeft(current)} plates & tickets left</Txt>}
                  </View>
                  <SaveBtn eventId={current.id} tone="surface" />
                  <IconBtn name="arrow-forward" tone="ink" label="Open event" onPress={() => router.push(`/event/${current.id}`)} />
                </Animated.View>
              )}
              <Txt v="small" muted center style={{ marginTop: 6 }}>{Math.min(idx + 1, list.length)} of {list.length} · swipe for more</Txt>
            </Animated.View>
          ) : (
            <Animated.View key={'b' + filters.join()} entering={FadeIn.duration(300)} style={{ paddingHorizontal: 20, gap: 18 }}>
              {byDay.map(([day, evs], i) => (
                <Animated.View key={day} entering={FadeInDown.delay(i * 70)} style={{ gap: 2 }}>
                  <Row style={{ justifyContent: 'space-between', borderBottomWidth: 2, borderColor: c.ink, paddingBottom: 6, marginBottom: 4 }}>
                    <Txt v="h1">{day}</Txt>
                    <Pill tone="soft" label={`${evs.length} event${evs.length > 1 ? 's' : ''}`} />
                  </Row>
                  {evs.map((e) => <EventRow key={e.id} e={e} />)}
                </Animated.View>
              ))}
            </Animated.View>
          )}
        </View>
      </Animated.ScrollView>

      {/* Compact sticky bar that fades in on scroll */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + 8, paddingBottom: 10, paddingHorizontal: 20, backgroundColor: c.bg, borderBottomWidth: 1, borderColor: c.line }, bar, Platform.OS === 'web' && { zIndex: 5 }]}>
        <Txt v="h2">Discover</Txt>
      </Animated.View>
    </View>
  );
}
