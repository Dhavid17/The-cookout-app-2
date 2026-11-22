import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Header, Row, Screen, Segmented, Txt, tap } from '@/components/ui';
import { MapBlock } from '@/components/MapBlock';
import { LiveDot } from '@/components/motion';
import { useApp, useEvent } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';
import { relTime, ago } from '@/lib/format';
import { currentPosition, watchPosition } from '@/services/location';

/** Food-truck location sharing. Live GPS only runs while this screen is open (background location is a later phase). */
export default function LiveLocation() {
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = useEvent(id);
  const { c } = useTheme();
  const [mode, setMode] = useState<'gps' | 'pin'>(e?.truck?.mode ?? 'gps');
  const [pin, setPin] = useState(e?.truck ? { lat: e.truck.lat, lng: e.truck.lng } : e ? { lat: e.venue.lat, lng: e.venue.lng } : { lat: 0, lng: 0 });
  const [err, setErr] = useState('');
  const stop = useRef<null | (() => void)>(null);
  const live = !!e?.truck?.live;

  const stopSharing = () => { stop.current?.(); stop.current = null; useApp.getState().setTruck(id, null); };
  useEffect(() => () => { stop.current?.(); stop.current = null; if (useApp.getState().events.find((x) => x.id === id)?.truck?.mode === 'gps') useApp.getState().setTruck(id, null); }, [id]);
  if (!e) return null;

  const startGps = async () => {
    setErr('');
    try {
      const p = await currentPosition();
      useApp.getState().setTruck(id, { live: true, mode: 'gps', lat: p.lat, lng: p.lng, updatedAt: new Date().toISOString() });
      setPin({ lat: p.lat, lng: p.lng });
      stop.current = await watchPosition((q) => { setPin(q); useApp.getState().setTruck(id, { live: true, mode: 'gps', lat: q.lat, lng: q.lng, updatedAt: new Date().toISOString() }); });
      tap('success');
    } catch (x) { setErr((x as Error).message); }
  };
  const dropPin = () => { useApp.getState().setTruck(id, { live: true, mode: 'pin', lat: pin.lat, lng: pin.lng, updatedAt: new Date().toISOString() }); tap('success'); };

  return (
    <Screen>
      <Header title="Truck location" sub={e.title} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 60 }}>
        <Card tone={live ? 'ink' : 'alt'} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {live ? <LiveDot size={12} /> : <Ionicons name="radio-outline" size={20} color={c.ink} />}
          <View style={{ flex: 1 }}>
            <Txt v="h3" color={live ? c.bg : undefined}>{live ? 'Guests can see you' : 'Not sharing'}</Txt>
            <Txt v="small" color={live ? c.bg : c.muted}>{live ? `${e.truck!.mode === 'gps' ? 'Live GPS' : 'Pinned'} · updated ${ago(e.truck!.updatedAt)}` : 'Turn on to show up on the Trucks map'}</Txt>
          </View>
        </Card>
        <Segmented value={mode} onChange={(m) => { if (live) stopSharing(); setMode(m); }} options={[{ value: 'gps', label: 'Live GPS', icon: 'navigate-outline' }, { value: 'pin', label: 'Drop a pin', icon: 'pin-outline' }]} />
        <MapBlock center={pin} height={300} zoom={0.015} pin={mode === 'pin' ? pin : undefined} onPinChange={setPin} markers={mode === 'gps' ? [{ id: 't', lat: pin.lat, lng: pin.lng, title: 'You', icon: 'bus', color: palette.ember }] : []} />
        {mode === 'gps' ? (
          <Animated.View entering={FadeInDown} style={{ gap: 10 }}>
            <Txt v="small" muted>Keep this screen open while you serve — your spot updates as you move. Sharing stops when you leave this screen.</Txt>
            {live && e.truck?.mode === 'gps' ? <Button kind="danger" title="Stop sharing" icon="stop-circle-outline" onPress={stopSharing} /> : <Button title="Start live sharing" icon="radio-outline" onPress={startGps} />}
          </Animated.View>
        ) : (
          <Animated.View entering={FadeInDown} style={{ gap: 10 }}>
            <Txt v="small" muted>Tap the map or drag the pin to where you’re parked. Guests see this spot until you turn it off.</Txt>
            <Row gap={10}>
              <Button style={{ flex: 1 }} title={live ? 'Update pin' : 'Share this spot'} icon="pin" onPress={dropPin} />
              {live && <Button kind="secondary" title="Stop" onPress={stopSharing} />}
            </Row>
          </Animated.View>
        )}
        {!!err && <Txt color={c.danger}>{err}</Txt>}
      </ScrollView>
    </Screen>
  );
}
