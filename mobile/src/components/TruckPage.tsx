import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { format, isSameDay } from 'date-fns';
import { Body, Headline, Kicker, Pill, POSTER, PosterBar, RoundIcon, StreetMap, fitSpan, streetFrom, usePoster } from './poster';
import { Sheet } from './Sheet';
import { DietChips, FollowButton } from './Extras';
import { Txt } from './ui';
import { isTruckOut, useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { mi, miles, money, platesLeft, shortClock, sinceWords } from '@/lib/format';
import { currentPosition } from '@/services/location';
import { openDirections } from '@/services/directions';
import { DEFAULT_CENTER } from '@/data/seed';
import type { CookoutEvent, User } from '@/data/types';

/** A food truck's page: where it is right now, what it's serving, and "Go there". */
export function TruckPage({ e, host, saved, toggleSave, share }: { e: CookoutEvent; host: User; saved: boolean; toggleSave: () => void; share: () => void }) {
  const P = usePoster('pink');
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const [pos, setPos] = useState<{ lat: number; lng: number }>(DEFAULT_CENTER);
  const [menu, setMenu] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { currentPosition().then((p) => setPos({ lat: p.lat, lng: p.lng })); }, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  const isOwner = me?.id === host.id;
  const out = isTruckOut(e, now);
  const ended = new Date(e.end).getTime() < now;
  const spot = out && e.truck ? { lat: e.truck.lat, lng: e.truck.lng } : { lat: e.venue.lat, lng: e.venue.lng };
  const gps = out && e.truck?.mode === 'gps';
  const status = out
    ? `${gps ? 'Live' : 'Pinned'} · ${gps ? (sinceWords(e.truck!.updatedAt, now) === 'just now' ? 'moved just now' : `moved ${sinceWords(e.truck!.updatedAt, now)}`) : `pinned ${sinceWords(e.truck!.updatedAt, now)}`}`
    : ended ? 'Done for the day' : `Opens ${shortClock(e.start)}`;
  const day = isSameDay(new Date(e.start), new Date(now)) ? 'Today' : format(new Date(e.start), 'EEE, MMM d');
  const main = e.items[0];
  const lede = main ? `${main.name.replace(/^\d+\s*/, '').replace(/^./, (x) => x.toUpperCase())}${/s$/i.test(main.name) ? '' : 's'} from ${money(main.price)}.` : '';
  const mapH = Math.round(Math.min(width * 1.05, 440));
  const center = { lat: (spot.lat * 2 + pos.lat) / 3, lng: (spot.lng * 2 + pos.lng) / 3 };
  const span = fitSpan(center, [spot, pos], mapH / width, 0.9);
  const ios = Platform.OS === 'ios';

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false}>
        <PosterBar title={host.groupName ?? host.name} color={P.ink} right={ios
          ? <RoundIcon name="ellipsis-horizontal" color={P.ink} onPress={() => setMenu(true)} label="More" />
          : <View style={{ flexDirection: 'row', gap: 14 }}><RoundIcon name="share-social-outline" color={P.ink} onPress={share} label="Share" /><RoundIcon name="ellipsis-vertical" color={P.ink} onPress={() => setMenu(true)} label="More" /></View>} />
        <View style={{ paddingHorizontal: 20 }}>
          <View style={{ height: 2, backgroundColor: P.ink, marginTop: 4 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, gap: 8 }}>
            <Kicker color={P.ink} size={12} style={{ flexShrink: 1 }}>{day} · {shortClock(e.start)} to {shortClock(e.end)}</Kicker>
            <Kicker color={P.ink} size={12}>Food truck</Kicker>
          </View>
          <Headline color={P.ink} size={Math.min(96, width * 0.25)}>{e.title}</Headline>
          <Body color={P.ink} style={{ marginTop: 14 }}>
            {!!lede && <Body color={P.ink} bold>{lede} </Body>}
            {e.tagline ?? ''}
          </Body>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 26, paddingBottom: 8, borderBottomWidth: 2, borderColor: P.ink }}>
            <Headline color={P.ink} size={42}>{out ? 'Where it is now' : ended ? 'Where it was' : 'Where it’ll be'}</Headline>
            {out && <View style={{ backgroundColor: POSTER.ink, paddingHorizontal: 12, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: POSTER.pink }} />
              <Kicker color={POSTER.pink} size={12}>Live</Kicker>
            </View>}
          </View>
        </View>

        <StreetMap height={mapH} center={center} span={span} you={pos} streetLabel={streetFrom(e.venue.address)}
          pins={[{
            id: e.id, lat: spot.lat, lng: spot.lng, letter: (host.name || e.title).charAt(0), focus: out,
            note: out ? (gps ? (sinceWords(e.truck!.updatedAt, now) === 'just now' ? 'Moved just now' : `Moved ${sinceWords(e.truck!.updatedAt, now)}`) : `Pinned ${sinceWords(e.truck!.updatedAt, now)}`) : `Opens ${shortClock(e.start)}`,
          }]} />

        <View style={{ padding: 20, gap: 14 }}>
          <Body color={P.ink}>{e.venue.name}{e.venue.address ? ` · ${e.venue.address.split(',')[0]}` : ''} · {mi(miles(pos, spot))} away</Body>
          {e.items.length > 0 && (
            <View style={{ borderWidth: 2, borderColor: POSTER.ink, backgroundColor: POSTER.white, padding: 16, gap: 12 }}>
              <Kicker color={POSTER.ink} size={12}>On the menu</Kicker>
              {e.items.map((i) => (
                <View key={i.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Body color={POSTER.ink} bold size={16}>{i.name}</Body>
                    {!!i.description && <Body color="#5E4E55" size={14}>{i.description}</Body>}
                    <DietChips item={i} small />
                  </View>
                  <Body color={POSTER.ink} bold size={16}>{money(i.price)}</Body>
                </View>
              ))}
              {!isOwner && !ended && platesLeft(e) > 0 && <Pill kind="outline" ink={POSTER.ink} title="Order ahead" icon="restaurant-outline" onPress={() => router.push(`/checkout/${e.id}`)} />}
            </View>
          )}
          {!!e.description && <Body color={P.ink} size={15}>{e.description}</Body>}
          {!isOwner && (
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <FollowButton hostId={host.id} />
              <Pill small kind="outline" ink={P.ink} title={`Message ${host.groupName ?? host.name}`} onPress={() => router.push(`/chat/${useApp.getState().openThread(host.id)}`)} />
            </View>
          )}
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 14, paddingBottom: insets.bottom + 14, backgroundColor: P.bg, borderTopWidth: 2, borderColor: P.ink, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Kicker color={P.ink} size={12} lines={2} style={{ flex: 1 }}>{status}</Kicker>
        {isOwner
          ? <Pill title={out ? 'Your truck' : 'Share your spot'} icon="radio-outline" onPress={() => router.push(`/hosting/live/${e.id}`)} />
          : !ended && <Pill title="Go there" icon={ios ? 'navigate-outline' : 'navigate-circle-outline'} onPress={() => openDirections(spot.lat, spot.lng, host.name)} />}
      </View>

      <Sheet visible={menu} onClose={() => setMenu(false)} title={host.groupName ?? host.name}>
        <View style={{ gap: 10 }}>
          <Pill kind="outline" ink={c.ink} title="Share" icon="share-outline" onPress={() => { setMenu(false); share(); }} />
          <Pill kind="outline" ink={c.ink} title={saved ? 'Saved ✓' : 'Save'} icon={saved ? 'bookmark' : 'bookmark-outline'} onPress={() => { toggleSave(); setMenu(false); }} />
          {!isOwner && <Pill kind="outline" ink={c.ink} title="Report" icon="flag-outline" onPress={() => { setMenu(false); router.push({ pathname: '/report', params: { type: 'event', id: e.id } }); }} />}
          <Txt v="small" muted center>{e.venue.address}</Txt>
        </View>
      </Sheet>
    </View>
  );
}
