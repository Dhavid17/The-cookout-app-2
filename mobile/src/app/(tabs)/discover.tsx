import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { format, isSameDay } from 'date-fns';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Chip, Empty, IconBtn, PressableScale, Row, Segmented, Txt, Pill } from '@/components/ui';
import { Coverflow3D } from '@/components/motion';
import { Flyer } from '@/components/Flyer';
import { EventRow, SaveBtn } from '@/components/EventBits';
import { useTour, useTourTarget } from '@/components/Tour';
import { isFeatured, isLive, isTruckLaterToday, isTruckOut, useApp, useMe } from '@/store/app';
import { Body, DuoPhoto, Headline, Kicker, OnTopCard, POSTER, RoundIcon, usePoster } from '@/components/poster';
import { knownPosition } from '@/services/location';
import { useTheme } from '@/theme/ThemeProvider';
import { dayLabel, isThisWeekend, lowestPrice, mi, miles, platesLeft, shortClock, timeRange } from '@/lib/format';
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
  const params = useLocalSearchParams<{ tour?: string; filter?: string }>();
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
      { key: 'tabbar', title: 'Everything else', body: 'Your inbox, and You for your profile & settings. Search is the magnifier on Discover. You can replay this tour from Settings.' },
    ], params.tour === '1');
  }, [params.tour, startTour, me.role]);

  // Opened from "See today's food trucks" on the trucks map.
  useEffect(() => { if (params.filter === 'trucks') setFilters(['trucks']); }, [params.filter]);

  const blockedHosts = me.blocked;
  const live = useMemo(() => events.filter((e) => isLive(e) && !blockedHosts.includes(e.hostId)), [events, blockedHosts]);
  const featured = live.filter(isFeatured);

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

  const P = usePoster('pink');
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [allTonight, setAllTonight] = useState(false);
  useEffect(() => { knownPosition().then(setPos); }, []);
  const flyerW = Math.min(width * 0.74, 340);
  const flyerH = flyerW * 1.32;
  const now = new Date();
  const trucksOut = live.filter((e) => isTruckOut(e));
  const trucksLater = events.filter((e) => isTruckLaterToday(e, now) && !blockedHosts.includes(e.hostId));
  const tonight = list.filter((e) => isSameDay(new Date(e.start), now) || (new Date(e.start) <= now && new Date(e.end) > now));
  const tonightShown = allTonight ? tonight : tonight.slice(0, 4);
  const coming = list.filter((e) => !tonight.includes(e));
  const current = coming[Math.min(idx, coming.length - 1)];
  const ios = Platform.OS === 'ios';
  const toggleFilter = (k: Filter) => { setIdx(0); setFilters(filters.includes(k) ? filters.filter((x) => x !== k) : [...filters, k]); };
  const priceLabel = (e: CookoutEvent) => {
    if (e.isFree || e.items.length === 0) return 'Free';
    const prices = e.items.map((x) => x.price);
    const lo = Math.min(...prices);
    return `$${lo % 1 ? lo.toFixed(2) : lo}${Math.max(...prices) > lo ? '+' : ''}`;
  };

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <Animated.ScrollView scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {!ios && <Ionicons name="location-outline" size={24} color={P.ink} />}
          <Body color={P.ink} bold size={19} style={{ flex: 1 }}>{(me.area || 'Near you').split(',')[0]}</Body>
          <RoundIcon name="notifications-outline" color={P.ink} label={unreadNotifs ? `Notifications, ${unreadNotifs} new` : 'Notifications'} onPress={() => router.push('/notifications')} />
          <RoundIcon name="search" color={P.ink} label="Search" onPress={() => router.push('/search')} />
        </View>
        {unreadNotifs > 0 && <View style={{ position: 'absolute', top: insets.top + 12, right: ios ? 78 : 66, width: 10, height: 10, borderRadius: 5, backgroundColor: POSTER.ink }} />}

        <View ref={filterRef} collapsable={false}>
          <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16, gap: 10 }}>
            {FILTERS.map((f) => {
              const on = filters.includes(f.key);
              return (
                <Pressable key={f.key} onPress={() => toggleFilter(f.key)} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={{ height: 48, paddingHorizontal: 20, borderRadius: 24, borderWidth: 2, borderColor: P.ink, backgroundColor: on ? POSTER.ink : 'transparent', justifyContent: 'center' }}>
                  <Body color={on ? POSTER.pink : P.ink} bold size={17}>{f.label}</Body>
                </Pressable>
              );
            })}
          </Animated.ScrollView>
        </View>

        {(trucksOut.length > 0 || trucksLater.length > 0) && (
          <Pressable onPress={() => router.push('/trucks')} accessibilityRole="button" accessibilityLabel={`${trucksOut.length} trucks out right now. See the map.`}
            style={{ backgroundColor: POSTER.ink, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, gap: 14 }}>
            <Headline color={POSTER.pink} size={52}>{trucksOut.length}</Headline>
            <Kicker color={POSTER.blush} size={13} style={{ flex: 1, lineHeight: 20 }}>{trucksOut.length ? `Truck${trucksOut.length === 1 ? '' : 's'} out\nright now` : `Trucks out\nlater today`}</Kicker>
            <View style={{ backgroundColor: POSTER.pink, borderRadius: 26, paddingHorizontal: 22, height: 52, justifyContent: 'center' }}>
              <Body color={POSTER.ink} bold size={18}>See the map</Body>
            </View>
          </Pressable>
        )}

        {featured.length > 0 && (
          <View style={{ paddingTop: 22, gap: 8 }}>
            <Kicker color={P.ink} size={13} style={{ paddingHorizontal: 20 }}>On top this week</Kicker>
            <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}>
              {featured.map((e) => <OnTopCard key={e.id} event={e} width={Math.min(width * 0.8, 380)} onPress={() => router.push(`/event/${e.id}`)} />)}
            </Animated.ScrollView>
          </View>
        )}

        {tonight.length > 0 && (
          <View style={{ paddingHorizontal: 20, paddingTop: 26 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 2, borderColor: P.ink, paddingTop: 12, paddingBottom: 6 }}>
              <Kicker color={P.ink} size={13}>Tonight · {format(now, 'EEE, MMM d')}</Kicker>
              <Kicker color={P.ink} size={13}>{tonight.length} event{tonight.length === 1 ? '' : 's'}</Kicker>
            </View>
            {tonightShown.map((e) => (
              <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} accessibilityRole="button" accessibilityLabel={`${e.title}, ${priceLabel(e)}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14, borderBottomWidth: 1, borderColor: P.isDark ? 'rgba(255,231,244,0.25)' : 'rgba(23,14,17,0.2)', opacity: pressed ? 0.7 : 1 })}>
                <DuoPhoto event={e} width={84} height={84} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Body color={P.ink} bold size={18} style={{ lineHeight: 24 }}>{e.title}</Body>
                  <Body color={P.muted} size={14}>{e.venue.name || 'Venue TBA'} · {shortClock(e.start).replace(/ (AM|PM)$/, (m) => (shortClock(e.end).endsWith(m.trim()) ? '' : m))} to {shortClock(e.end)}{pos ? ` · ${mi(miles(pos, e.truck && isTruckOut(e) ? e.truck : e.venue))}` : ''}</Body>
                </View>
                <Body color={P.ink} bold size={18}>{priceLabel(e)}</Body>
              </Pressable>
            ))}
            {tonight.length > 4 && (
              <Pressable onPress={() => setAllTonight(!allTonight)} accessibilityRole="button" style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14 }}>
                <Body color={P.ink} bold size={18}>{allTonight ? 'Showing all tonight' : `${tonight.length - 4} more tonight`}</Body>
                <Body color={P.ink} bold size={18}>{allTonight ? 'Less' : 'See all'}</Body>
              </Pressable>
            )}
          </View>
        )}

        <View style={{ backgroundColor: c.bg, marginTop: 28, paddingTop: 24, gap: 18, borderTopWidth: 2, borderColor: P.ink }}>
          <View style={{ paddingHorizontal: 20, gap: 12 }}>
            <Txt v="label" color={c.accent}>Coming up</Txt>
            <View ref={toggleRef} collapsable={false}>
              <Segmented value={view} onChange={setView} options={[{ value: 'flyer', label: 'Flyers', icon: 'albums-outline' }, { value: 'board', label: 'Board', icon: 'list-outline' }]} />
            </View>
          </View>

          {coming.length === 0 ? (
            <Empty icon="flame-outline" title="Nothing on the grill" body="No events match those filters yet. Try clearing one, or check back — new flyers go up every day." action={<Chip label="Clear filters" icon="close" onPress={() => setFilters([])} />} />
          ) : view === 'flyer' ? (
            <Animated.View key={filters.join()} entering={FadeIn.duration(300)} style={{ gap: 6 }}>
              <Coverflow3D
                data={coming}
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
              <Txt v="small" muted center style={{ marginTop: 6 }}>{Math.min(idx + 1, coming.length)} of {coming.length} · swipe for more</Txt>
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

    </View>
  );
}
