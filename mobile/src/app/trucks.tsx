import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { format } from 'date-fns';
import { Body, DuoPhoto, Headline, Kicker, Pill, POSTER, PosterBar, RoundIcon, StreetMap, fitSpan, streetFrom, usePoster, type MapPin } from '@/components/poster';
import { Sheet } from '@/components/Sheet';
import { useTheme } from '@/theme/ThemeProvider';
import { isTruckLaterToday, isTruckOut, useApp, useMe } from '@/store/app';
import { lowestPrice, mi, miles, shortClock, sinceWords, allIn, money } from '@/lib/format';
import { currentPosition } from '@/services/location';
import { openDirections } from '@/services/directions';
import { DEFAULT_CENTER } from '@/data/seed';
import type { CookoutEvent, User } from '@/data/types';

type Row = { e: CookoutEvent; host?: User; d: number };
const shortName = (n: string) => n.replace(/\s+(BBQ|Grill|Kitchen|Co\.?|Truck)$/i, '').trim();
const firstItem = (e: CookoutEvent) => {
  const i = [...e.items].sort((a, b) => a.price - b.price)[0];
  if (!i) return e.isFree ? 'Free' : '';
  const word = i.name.split(/\s+/).find((w) => !/^\d|^(\+|&|and|the|a)$/i.test(w)) ?? i.name;
  return `${word.charAt(0).toUpperCase()}${word.slice(1).toLowerCase()} ${money(allIn(lowestPrice(e)))}`;
};

/** Trucks out now: every food truck sharing its spot, nearest first, on the street map. */
export default function Trucks() {
  const P = usePoster('pink');
  const { c } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const events = useApp((s) => s.events);
  const users = useApp((s) => s.users);
  const [pos, setPos] = useState<{ lat: number; lng: number }>(DEFAULT_CENTER);
  const [focus, setFocus] = useState<string | null>(null);
  const [liveOnly, setLiveOnly] = useState(false);
  const [filters, setFilters] = useState(false);
  const [now, setNow] = useState(Date.now());
  const list = useRef<FlatList<Row>>(null);
  useEffect(() => { currentPosition().then((p) => setPos({ lat: p.lat, lng: p.lng })); }, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  const blocked = me?.blocked ?? [];
  const trucks: Row[] = useMemo(() => events
    .filter((e) => isTruckOut(e, now) && !blocked.includes(e.hostId) && (!liveOnly || e.truck!.mode === 'gps'))
    .map((e) => ({ e, host: users.find((u) => u.id === e.hostId), d: miles(pos, e.truck!) }))
    .sort((a, b) => a.d - b.d), [events, users, pos, now, liveOnly, blocked]);
  const later: Row[] = useMemo(() => events
    .filter((e) => isTruckLaterToday(e, new Date(now)) && !blocked.includes(e.hostId))
    .map((e) => ({ e, host: users.find((u) => u.id === e.hostId), d: miles(pos, e.venue) }))
    .sort((a, b) => new Date(a.e.start).getTime() - new Date(b.e.start).getTime()), [events, users, pos, now, blocked]);

  const focused = trucks.find((t) => t.e.id === focus) ?? trucks[0];
  const area = (me?.area ?? 'Near you').split(',')[0];
  const kicker = `${area} · ${format(new Date(now), 'EEE, MMM d')}`;
  const mapH = Math.round(Math.min(height * 0.34, 330));
  const cardW = Math.min(300, width * 0.6);

  const name = (r: Row) => r.host?.name ?? r.e.title;
  const center = focused ? { lat: (focused.e.truck!.lat + pos.lat) / 2, lng: (focused.e.truck!.lng + pos.lng) / 2 } : pos;
  const pts = (trucks.length ? trucks : later).map((r) => (r.e.truck ?? r.e.venue));
  // Frame the nearest few; trucks farther out sit on the map's edge pointing their way.
  const span = fitSpan(center, [...pts.slice(0, 3), pos], mapH / width);

  const pins: MapPin[] = trucks.length
    ? trucks.map((r) => ({
      id: r.e.id, lat: r.e.truck!.lat, lng: r.e.truck!.lng, letter: name(r).charAt(0),
      focus: r.e.id === focused?.e.id,
      label: r.e.id === focused?.e.id ? `${shortName(name(r))} · ${r.e.truck!.mode === 'gps' && now - new Date(r.e.truck!.updatedAt).getTime() < 60_000 ? 'just now' : mi(r.d)}` : undefined,
    }))
    : later.slice(0, 4).map((r) => ({ id: r.e.id, lat: r.e.venue.lat, lng: r.e.venue.lng, letter: name(r).charAt(0), label: `${shortName(name(r))} · ${shortClock(r.e.start)}`, muted: true }));

  const pick = (id: string) => {
    const i = trucks.findIndex((t) => t.e.id === id);
    setFocus(id);
    if (i >= 0) list.current?.scrollToIndex({ index: i, animated: true, viewPosition: 0.1 });
  };

  const none = trucks.length === 0;
  const next = later[0];

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} bounces={false}>
        <PosterBar title={kicker} color={P.ink} right={<RoundIcon name="options-outline" color={P.ink} onPress={() => setFilters(true)} label="Filter trucks" />} />
        <View style={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 18, gap: 10 }}>
          <Headline color={P.ink} size={Math.min(92, width * 0.24)} lines={2}>
            {none ? 'No trucks\nout yet' : `${trucks.length} truck${trucks.length === 1 ? '' : 's'}\nout now`}
          </Headline>
          {!none && focused && <Body color={P.ink}>Closest is {name(trucks[0])}, {mi(trucks[0].d)} away.</Body>}
        </View>

        <StreetMap height={mapH} center={none && later[0] ? { lat: (later[0].e.venue.lat + pos.lat) / 2, lng: (later[0].e.venue.lng + pos.lng) / 2 } : center}
          span={span} pins={pins} you={pos} streetLabel={focused ? streetFrom(focused.e.venue.address) : undefined} onPinPress={none ? (id) => router.push(`/event/${id}`) : pick} />

        {none ? (
          <View style={{ padding: 20, gap: 18 }}>
            <Body color={P.ink} bold size={18}>
              {next ? `${shortName(name(next))} opens at ${shortClock(next.e.start)} on ${streetFrom(next.e.venue.address).replace(/\s+(SW|SE|NW|NE)$/, '')}.` : 'No trucks have posted a spot for today yet. Turn on alerts for hosts you follow to hear first.'}
            </Body>
            <Pill kind="outline" ink={P.ink} title="See today's food trucks" onPress={() => router.push({ pathname: '/discover', params: { filter: 'trucks' } })} />
          </View>
        ) : (
          <FlatList
            ref={list}
            horizontal
            data={trucks}
            keyExtractor={(r) => r.e.id}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + 16}
            decelerationRate="fast"
            onScrollToIndexFailed={() => undefined}
            contentContainerStyle={{ padding: 20, paddingTop: 28, gap: 16 }}
            renderItem={({ item: r }) => {
              const gps = r.e.truck!.mode === 'gps';
              const isFocus = r.e.id === focused?.e.id;
              return (
                <View style={{ width: cardW, borderRadius: 24, overflow: 'hidden', backgroundColor: POSTER.white, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 }}>
                  <Pressable onPress={() => (isFocus ? router.push(`/event/${r.e.id}`) : pick(r.e.id))} accessibilityRole="button" accessibilityLabel={isFocus ? `Open ${name(r)}` : `Show ${name(r)} on the map`}>
                    <DuoPhoto event={r.e} width="100%" height={150} />
                    <View style={{ height: 2, backgroundColor: POSTER.ink }} />
                    <View style={{ padding: 16, paddingBottom: 4, gap: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: gps ? POSTER.hot : POSTER.ink }} />
                        <Kicker lines={1} color={gps ? POSTER.hot : POSTER.ink} size={11} style={{ flexShrink: 1, letterSpacing: 1.2 }}>{gps ? 'Live' : 'Pinned'} · {gps ? (sinceWords(r.e.truck!.updatedAt, now) === 'just now' ? 'just now' : `moved ${sinceWords(r.e.truck!.updatedAt, now)}`) : sinceWords(r.e.truck!.updatedAt, now)}</Kicker>
                      </View>
                      <Headline color={POSTER.ink} size={38} lines={1}>{name(r)}</Headline>
                    </View>
                  </Pressable>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingTop: 6, gap: 8, minHeight: 72 }}>
                    <Body color={POSTER.ink} size={15} style={{ flexShrink: 1 }}>{isFocus ? firstItem(r.e) : `${mi(r.d)} · ${firstItem(r.e).toLowerCase()}`}</Body>
                    {isFocus && <Pill small title="Go there" onPress={() => openDirections(r.e.truck!.lat, r.e.truck!.lng, name(r))} />}
                  </View>
                </View>
              );
            }}
          />
        )}
      </ScrollView>

      <Sheet visible={filters} onClose={() => setFilters(false)} title="Show me">
        <View style={{ gap: 10 }}>
          <Pill kind={liveOnly ? 'outline' : 'ink'} accent={c.bg} ink={c.ink} title="Every truck out now" onPress={() => { setLiveOnly(false); setFilters(false); }} />
          <Pill kind={liveOnly ? 'ink' : 'outline'} accent={c.bg} ink={c.ink} title="Only trucks sharing live" onPress={() => { setLiveOnly(true); setFilters(false); }} />
          <Body color={c.muted} size={14}>Live trucks update their spot as they move. Pinned trucks posted where they parked.</Body>
        </View>
      </Sheet>
    </View>
  );
}
