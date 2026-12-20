import { useT } from '@/lib/i18n';
import { rankForYou } from '@/lib/forYou';
import { useFriendIds, useMore } from '@/store/more';
import { LIVE } from '@/services/config';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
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
import { Body, DuoPhoto, Headline, OnTopCard, POSTER, StreetMap, fitSpan, usePoster, type MapPin } from '@/components/poster';
import { DEFAULT_CENTER } from '@/data/seed';
import { hostStats, rankEvents, rankScore } from '@/lib/ranking';
import { fonts } from '@/theme/tokens';
import { knownPosition } from '@/services/location';
import { useTheme } from '@/theme/ThemeProvider';
import { dayLabel, isThisWeekend, lowestPrice, mi, miles, platesLeft, shortClock, timeRange, allIn } from '@/lib/format';
import type { CookoutEvent } from '@/data/types';

type Filter = 'weekend' | 'free' | 'trucks' | 'fundraisers';
const FILTERS: { key: Filter; label: string; icon: keyof typeof Ionicons.glyphMap; color: string; tint: string }[] = [
  { key: 'weekend', label: 'This weekend', icon: 'calendar', color: '#B7791F', tint: '#FDF1DC' },
  { key: 'free', label: 'Free', icon: 'pricetag', color: '#2E7D4F', tint: '#E3F3E8' },
  { key: 'trucks', label: 'Food trucks', icon: 'bus', color: '#D6286F', tint: '#FCE4EE' },
  { key: 'fundraisers', label: 'Fundraisers', icon: 'heart', color: '#7A3E9D', tint: '#F1E6F7' },
];
const shadow = { shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 3 }, elevation: 5 } as const;

const interestToCategory: Record<string, string[]> = {
  Food: ['Food'], Music: ['Music'], Sports: ['Sports'], Fundraisers: ['Fundraiser'], 'Food trucks': ['Food Truck'], Church: ['Church', 'Fundraiser'], Family: ['Community', 'Sports'], Dancing: ['Music'], Games: ['Sports'], Outdoors: ['Sports', 'Community'],
};

export default function Discover() {
  const { c } = useTheme();
  const me = useMe()!;
  const t = useT();
  const savedIds = useApp((s) => s.saved[s.meId ?? ""] ?? []);
  const tickets = useApp((s) => s.tickets);
  const friendIds = useFriendIds();
  const friendsGoingMap = useMore((s) => s.friendsGoing);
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
      { key: 'filters', title: 'One-tap filters', body: 'Narrow things down to this weekend, free events, food trucks or fundraisers. The map up top shows the food trucks out right now.' },
      { key: 'tab-center', title: me.role === 'guest' ? 'Your tickets live here' : me.role === 'host' ? 'Your hosting hub' : 'Admin console', body: me.role === 'guest' ? 'Every plate and RSVP with the QR code you show at the door.' : me.role === 'host' ? 'Create flyers, track sales and scan guests in.' : 'Review new events, reviews and reports.' },
      { key: 'tabbar', title: 'Everything else', body: 'Your inbox, and You for your profile & settings. Search is the bar at the top of Discover. You can replay this tour from Settings.' },
    ], params.tour === '1');
  }, [params.tour, startTour, me.role]);

  // Opened from "See today's food trucks" on the trucks map.
  useEffect(() => { if (params.filter === 'trucks') setFilters(['trucks']); }, [params.filter]);

  const blockedHosts = me.blocked;
  const live = useMemo(() => events.filter((e) => isLive(e) && !blockedHosts.includes(e.hostId)), [events, blockedHosts]);
  const reviews = useApp((s) => s.reviews);
  const stats = useMemo(() => hostStats(users, reviews), [users, reviews]);
  const featured = rankEvents(live.filter(isFeatured), stats);

  const list = useMemo(() => {
    const cats = me.interests.flatMap((i) => interestToCategory[i] ?? []);
    return live
      .filter((e) => (!filters.includes('weekend') || isThisWeekend(e.start)) && (!filters.includes('free') || lowestPrice(e) === 0)
        && (!filters.includes('trucks') || e.category === 'Food Truck') && (!filters.includes('fundraisers') || e.category === 'Fundraiser' || e.donations))
      // Advertised events first, then well-reviewed hosts, then sooner; a small lift for the guest's interests.
      .map((e) => ({ e, k: rankScore(e, stats) + (cats.includes(e.category) ? 1 : 0) }))
      .sort((a, b) => b.k - a.k || +new Date(a.e.start) - +new Date(b.e.start))
      .map((x) => x.e);
  }, [live, filters, me.interests, stats]);

  const byDay = useMemo(() => {
    const m = new Map<string, CookoutEvent[]>();
    list.forEach((e) => { const k = dayLabel(e.start); m.set(k, [...(m.get(k) ?? []), e]); });
    // Days stay in date order; inside a day, the ranking order above.
    return [...m.entries()].sort((a, b) => Math.min(...a[1].map((e) => +new Date(e.start))) - Math.min(...b[1].map((e) => +new Date(e.start))));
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
  const tonightRaw = list.filter((e) => isSameDay(new Date(e.start), now) || (new Date(e.start) <= now && new Date(e.end) > now));
  // Tonight for you: friends going, hosts you follow, what you like, close by.
  const ranked = rankForYou(tonightRaw, {
    me, saved: savedIds,
    friendsGoing: (eid) => (LIVE ? (friendsGoingMap[eid] ?? []).filter((u) => friendIds.includes(u)).length : tickets.filter((t) => t.eventId === eid && friendIds.includes(t.userId)).map((t) => t.userId).filter((u, k, a) => a.indexOf(u) === k).length),
    milesAway: pos ? (e) => miles(pos, e.truck && isTruckOut(e) ? e.truck : e.venue) : undefined,
  });
  const tonight = ranked.map((r) => r.e);
  const whyFor = Object.fromEntries(ranked.map((r) => [r.e.id, r.why]));
  const tonightShown = allTonight ? tonight : tonight.slice(0, 4);
  const coming = list.filter((e) => !tonight.includes(e));
  const current = coming[Math.min(idx, coming.length - 1)];
  const toggleFilter = (k: Filter) => { setIdx(0); setFilters(filters.includes(k) ? filters.filter((x) => x !== k) : [...filters, k]); };
  const priceLabel = (e: CookoutEvent) => {
    if (e.isFree || e.items.length === 0) return 'Free';
    const prices = e.items.map((x) => allIn(x.price));
    const lo = Math.min(...prices);
    return `$${lo % 1 ? lo.toFixed(2) : lo}${Math.max(...prices) > lo ? '+' : ''}`;
  };

  const here = pos ?? DEFAULT_CENTER;
  const heroH = 280 + insets.top;
  const heroPins: MapPin[] = trucksOut.slice(0, 5).map((e, i) => ({
    id: e.id, lat: e.truck!.lat, lng: e.truck!.lng, letter: (users.find((u) => u.id === e.hostId)?.name ?? e.title).charAt(0), focus: i === 0,
  }));
  const near = heroPins.slice(0, 3);
  const heroCenter = near.length
    ? { lat: (here.lat + near.reduce((a, p) => a + p.lat, 0) / near.length) / 2, lng: (here.lng + near.reduce((a, p) => a + p.lng, 0) / near.length) / 2 }
    : here;
  // The search bar covers the top of the map and the trucks button the bottom, so aim the middle a little high.
  const heroSpan = fitSpan(heroCenter, [...near, here], heroH / width, 1.2) * 1.5;
  const sectionHead = (title: string, right?: string, onRight?: () => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 12 }}>
      <Body color={P.ink} bold size={20} style={{ fontFamily: fonts.displayBold, lineHeight: 26 }}>{title}</Body>
      {!!right && (onRight
        ? <Pressable onPress={onRight} hitSlop={10} accessibilityRole="button"><Body color={P.isDark ? c.accentEnd : POSTER.hot} bold size={15}>{right}</Body></Pressable>
        : <Body color={P.muted} size={14}>{right}</Body>)}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <Animated.ScrollView scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <View style={{ height: heroH }}>
          <StreetMap height={heroH} center={{ lat: heroCenter.lat + heroSpan * 0.04 / 69, lng: heroCenter.lng }} span={heroSpan} pins={heroPins} you={pos} onPinPress={(id) => router.push(`/event/${id}`)} />
          <View style={{ position: 'absolute', top: insets.top + 10, left: 16, right: 16, flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={() => router.push('/search')} accessibilityRole="search" accessibilityLabel="Find plates, trucks and hosts"
              style={({ pressed }) => ({ flex: 1, height: 50, borderRadius: 25, backgroundColor: P.card, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, opacity: pressed ? 0.9 : 1, ...shadow })}>
              <Ionicons name="search" size={19} color={P.ink} />
              <Body color={P.muted} size={15} style={{ flex: 1 }}>{t('Plates, trucks, hosts')} · {(me.area || t('near you')).split(',')[0]}</Body>
            </Pressable>
            <Pressable onPress={() => router.push('/notifications')} accessibilityRole="button" accessibilityLabel={unreadNotifs ? `Notifications, ${unreadNotifs} new` : 'Notifications'}
              style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: P.card, alignItems: 'center', justifyContent: 'center', ...shadow }}>
              <Ionicons name="notifications-outline" size={21} color={P.ink} />
              {unreadNotifs > 0 && <View style={{ position: 'absolute', top: 13, right: 14, width: 9, height: 9, borderRadius: 5, backgroundColor: P.accent }} />}
            </Pressable>
          </View>
          {(trucksOut.length > 0 || trucksLater.length > 0) && (
            <Pressable onPress={() => router.push('/trucks')} accessibilityRole="button" accessibilityLabel={`${trucksOut.length} trucks out right now. See the map.`}
              style={({ pressed }) => ({ position: 'absolute', left: 16, right: 16, bottom: 14, height: 56, borderRadius: 28, backgroundColor: P.isDark ? '#F7EFF2' : POSTER.ink, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 18, paddingRight: 8, opacity: pressed ? 0.92 : 1, ...shadow })}>
              <Headline color={P.isDark ? POSTER.hot : '#FF6FA8'} size={32}>{trucksOut.length}</Headline>
              <Body color={P.isDark ? POSTER.ink : '#F7EFF2'} bold size={15} style={{ flex: 1 }}>{trucksOut.length ? t(trucksOut.length === 1 ? 'Truck out right now' : 'Trucks out right now') : t('Trucks out later today')}</Body>
              <View style={{ backgroundColor: P.accent, borderRadius: 20, paddingHorizontal: 16, height: 40, justifyContent: 'center' }}>
                <Body color={P.accentInk} bold size={15}>{t('See the map')}</Body>
              </View>
            </Pressable>
          )}
        </View>

        <View ref={filterRef} collapsable={false}>
          <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 4, gap: 6 }}>
            {FILTERS.map((f) => {
              const on = filters.includes(f.key);
              return (
                <Pressable key={f.key} onPress={() => toggleFilter(f.key)} accessibilityRole="button" accessibilityLabel={f.label} accessibilityState={{ selected: on }}
                  style={({ pressed }) => ({ width: 84, alignItems: 'center', gap: 6, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
                  <View style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: on ? P.accent : P.isDark ? c.surface : f.tint, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 1, borderColor: P.isDark ? c.line : 'transparent' }}>
                    <Ionicons name={f.icon} size={27} color={on ? P.accentInk : f.color} />
                  </View>
                  <Body color={on ? (P.isDark ? c.accentEnd : POSTER.hot) : P.ink} bold={on} size={12.5} style={{ textAlign: 'center', lineHeight: 16 }}>{f.label}</Body>
                </Pressable>
              );
            })}
          </Animated.ScrollView>
        </View>

        {featured.length > 0 && (
          <View style={{ paddingTop: 24 }}>
            {sectionHead(t('On top this week'), `${featured.length} pinned`)}
            <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}>
              {featured.map((e) => <OnTopCard key={e.id} event={e} width={Math.min(width * 0.8, 380)} onPress={() => router.push(`/event/${e.id}`)} />)}
            </Animated.ScrollView>
          </View>
        )}

        {tonight.length > 0 && (
          <View style={{ paddingTop: 28 }}>
            {sectionHead(`${t('Tonight for you')} · ${format(now, 'EEE, MMM d')}`, tonight.length > 4 ? (allTonight ? t('Less') : t('See all')) : `${tonight.length} event${tonight.length === 1 ? '' : 's'}`, tonight.length > 4 ? () => setAllTonight(!allTonight) : undefined)}
            <View style={{ paddingHorizontal: 16, gap: 10 }}>
              {tonightShown.map((e) => (
                <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} accessibilityRole="button" accessibilityLabel={`${e.title}, ${priceLabel(e)}`}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, borderRadius: 22, backgroundColor: P.isDark ? c.surface : c.surfaceAlt, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
                  <DuoPhoto event={e} width={76} height={76} style={{ borderRadius: 16 }} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Body color={P.ink} bold size={17} style={{ lineHeight: 22 }}>{e.title}</Body>
                    {!!whyFor[e.id] && <Body color={P.isDark ? c.accentEnd : POSTER.hot} bold size={12.5}>{t(whyFor[e.id]!)}</Body>}
                    <Body color={P.muted} size={13.5} style={{ lineHeight: 19 }}>{e.venue.name || 'Venue TBA'} · {shortClock(e.start).replace(/ (AM|PM)$/, (m) => (shortClock(e.end).endsWith(m.trim()) ? '' : m))} to {shortClock(e.end)}{pos ? ` · ${mi(miles(pos, e.truck && isTruckOut(e) ? e.truck : e.venue))}` : ''}</Body>
                  </View>
                  <View style={{ minWidth: 54, height: 34, borderRadius: 17, paddingHorizontal: 12, backgroundColor: P.card, alignItems: 'center', justifyContent: 'center' }}>
                    <Body color={P.ink} bold size={15}>{priceLabel(e)}</Body>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <View style={{ marginTop: 30, gap: 14 }}>
          <View style={{ paddingHorizontal: 20, gap: 12 }}>
            <Body color={P.ink} bold size={20} style={{ fontFamily: fonts.displayBold, lineHeight: 26 }}>{t('Coming up near you')}</Body>
            <View ref={toggleRef} collapsable={false}>
              <Segmented value={view} onChange={setView} options={[{ value: 'flyer', label: t('Flyers'), icon: 'albums-outline' }, { value: 'board', label: t('Board'), icon: 'list-outline' }]} />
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
