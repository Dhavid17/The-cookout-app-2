import React, { useState } from 'react';
import { Platform, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Empty, Header, PressableScale, Row, Screen, Txt, tap } from '@/components/ui';
import { Flyer } from '@/components/Flyer';
import { BOOST_OPTIONS, isFeatured, useApp, useEvent } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { usePay } from '@/services/payments';
import { dayLabel } from '@/lib/format';

/** Paid boost into the Featured strip. Android only (hidden on iPhone per Apple rules). Prices to be confirmed. */
export default function Promote() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = useEvent(id);
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const pay = usePay();
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  if (!e) return null;
  if (Platform.OS === 'ios') return <Screen><Header title="Promote" /><Empty icon="phone-portrait-outline" title="Available on Android" body="Boosts can be bought in the Android app or on our website." /></Screen>;
  const opt = BOOST_OPTIONS.find((o) => o.days === days)!;
  return (
    <Screen>
      <Header title="Promote your event" />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 60 }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Animated.View entering={ZoomIn.springify()} style={{ transform: [{ rotate: '-4deg' }] }}><Flyer event={e} width={width * 0.42} height={width * 0.42 * 1.3} compact /></Animated.View>
          <Row gap={6}><Ionicons name="sparkles" size={16} color={c.accent} /><Txt v="label" color={c.accent}>Featured at the top of Discover</Txt></Row>
        </View>
        {isFeatured(e) && <Card tone="alt"><Txt>Boost active until {dayLabel(e.featuredUntil!)}. Buying again extends it.</Txt></Card>}
        {done ? (
          <Animated.View entering={FadeInDown}><Card style={{ alignItems: 'center', gap: 8 }}><Ionicons name="rocket" size={40} color={c.accent} /><Txt v="h2">You’re featured!</Txt><Txt muted center>Your flyer is now in the Featured strip for {days} days.</Txt><Button small title="Done" onPress={() => router.back()} /></Card></Animated.View>
        ) : (
          <>
            {BOOST_OPTIONS.map((o, i) => (
              <Animated.View key={o.days} entering={FadeInDown.delay(i * 60)}>
                <PressableScale onPress={() => { tap(); setDays(o.days); }} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', padding: 18, borderRadius: 20, backgroundColor: days === o.days ? c.ink : c.surface, borderWidth: 1, borderColor: c.line, gap: 12 }}>
                  <Ionicons name={days === o.days ? 'radio-button-on' : 'radio-button-off'} size={22} color={days === o.days ? c.accent : c.muted} />
                  <View style={{ flex: 1 }}><Txt v="h3" color={days === o.days ? c.bg : undefined}>{o.days} days</Txt><Txt v="small" color={days === o.days ? c.bg : c.muted}>${(o.price / o.days).toFixed(2)} per day</Txt></View>
                  <Txt v="h2" color={days === o.days ? c.bg : undefined}>${o.price}</Txt>
                </PressableScale>
              </Animated.View>
            ))}
            <Button title={`Boost for $${opt.price}`} icon="rocket-outline" loading={busy} onPress={async () => {
              setBusy(true); const r = await pay({ kind: 'boost', amount: opt.price, label: `Boost ${days} days`, eventId: e.id, days: days as 3 | 7 | 14 }); setBusy(false);
              if (!r.ok && !r.cancelled) useApp.getState().showToast(r.error, 'error');
              if (r.ok) { useApp.getState().promote(e.id, days); tap('success'); setDone(true); }
            }} />
            <Txt v="small" muted center>One-time payment. No auto-renew.</Txt>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
