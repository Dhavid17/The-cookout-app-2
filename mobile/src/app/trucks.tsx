import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Empty, IconBtn, PressableScale, Row, Txt, Pill } from '@/components/ui';
import { MapBlock } from '@/components/MapBlock';
import { LiveDot } from '@/components/motion';
import { isLive, useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';
import { miles, relTime, clock, ago } from '@/lib/format';
import { currentPosition } from '@/services/location';
import { DEFAULT_CENTER } from '@/data/seed';

/** Trucks near you: every food truck serving right now, nearest first. */
export default function Trucks() {
  const { c } = useTheme();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const events = useApp((s) => s.events);
  const users = useApp((s) => s.users);
  const [pos, setPos] = useState(DEFAULT_CENTER);
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => { currentPosition().then((p) => setPos({ lat: p.lat, lng: p.lng })); }, []);

  const trucks = useMemo(() => events
    .filter((e) => isLive(e) && e.category === 'Food Truck' && e.truck?.live)
    .map((e) => ({ e, d: miles(pos, e.truck!) }))
    .sort((a, b) => a.d - b.d), [events, pos]);

  const focused = trucks.find((t) => t.e.id === focus)?.e;
  const center = focused ? { lat: focused.truck!.lat, lng: focused.truck!.lng } : trucks[0] ? { lat: trucks[0].e.truck!.lat, lng: trucks[0].e.truck!.lng } : pos;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <MapBlock
        center={center}
        height={height * 0.55}
        radius={0}
        zoom={focused ? 0.02 : 0.12}
        markers={trucks.map(({ e }) => ({ id: e.id, lat: e.truck!.lat, lng: e.truck!.lng, title: (users.find((u) => u.id === e.hostId)?.name ?? e.title).slice(0, 16), icon: 'bus', color: e.id === focus ? palette.charcoal : palette.ember }))}
        onMarkerPress={(id) => setFocus(id)}
      />
      <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
        <IconBtn name="chevron-back" tone="glass" label="Back" onPress={() => router.back()} />
        <Row gap={8} style={{ backgroundColor: 'rgba(27,20,16,0.85)', paddingHorizontal: 14, borderRadius: 22 }}>
          <LiveDot size={8} /><Txt v="bodyStrong" color={palette.cream}>{trucks.length} serving now</Txt>
        </Row>
      </View>
      <View style={{ flex: 1, marginTop: -26, backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, marginTop: 10 }} />
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: insets.bottom + 20 }}>
          <Txt v="h1">Trucks near you</Txt>
          {trucks.length === 0 ? <Empty icon="bus-outline" title="No trucks rolling right now" body="When a food truck host goes live, they’ll pop up on this map." /> : trucks.map(({ e, d }, i) => {
            const h = users.find((u) => u.id === e.hostId);
            return (
              <Animated.View key={e.id} entering={FadeInDown.delay(i * 60)}>
                <PressableScale onPress={() => (focus === e.id ? router.push(`/event/${e.id}`) : setFocus(e.id))} scaleTo={0.98}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, backgroundColor: focus === e.id ? c.ink : c.surface, borderWidth: 1, borderColor: c.line }}>
                  <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: palette.ember, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="bus" size={24} color={palette.cream} /></View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt v="h3" color={focus === e.id ? c.bg : undefined}>{h?.name}</Txt>
                    <Txt v="small" color={focus === e.id ? c.bg : c.muted} numberOfLines={1}>{e.title} · till {clock(e.end)}</Txt>
                    <Row gap={6}><Pill tone="accent" label={`${d.toFixed(1)} mi`} /><Txt v="small" color={focus === e.id ? c.bg : c.muted}>moved {ago(e.truck!.updatedAt)}</Txt></Row>
                  </View>
                  <Ionicons name={focus === e.id ? 'arrow-forward' : 'locate-outline'} size={20} color={focus === e.id ? c.bg : c.muted} />
                </PressableScale>
              </Animated.View>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}
