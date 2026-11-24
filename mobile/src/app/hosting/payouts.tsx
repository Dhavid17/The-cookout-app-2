import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Divider, Header, Pill, Row, Screen, Stat, Txt, tap } from '@/components/ui';
import { LIVE } from '@/services/config';
import { useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { money2, revenue, shortDate } from '@/lib/format';

export default function Payouts() {
  const me = useMe()!;
  const { c } = useTheme();
  const events = useApp((s) => s.events.filter((e) => e.hostId === s.meId && e.items.length > 0 && e.status !== 'cancelled'));
  const [busy, setBusy] = useState(false);
  const now = Date.now();
  const paid = events.filter((e) => new Date(e.end).getTime() < now);
  const pending = events.filter((e) => new Date(e.end).getTime() >= now);
  const sum = (l: typeof events) => l.reduce((a, e) => a + revenue(e), 0);

  const connect = async () => {
    // Production: call Cloud Function `stripe/connect-link` → open the Stripe Connect onboarding URL with WebBrowser.openAuthSessionAsync.
    setBusy(true); if (!LIVE) await new Promise((r) => setTimeout(r, 1200)); useApp.getState().connectStripe(); setBusy(false); tap('success');
  };

  return (
    <Screen>
      <Header title="Payouts" />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 60 }}>
        {me.stripeConnected ? (
          <Animated.View entering={ZoomIn.springify()}>
            <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="checkmark" size={24} color="#FFF9F0" /></View>
              <View style={{ flex: 1 }}><Txt v="h3">Bank connected</Txt><Txt v="small" muted>Payouts via Stripe · usually 2 business days after your event</Txt></View>
            </Card>
          </Animated.View>
        ) : (
          <Card tone="ink" style={{ gap: 10 }}>
            <Ionicons name="business-outline" size={28} color={c.accent2} />
            <Txt v="h1" color={c.bg}>Connect your bank once</Txt>
            <Txt color={c.bg} style={{ opacity: 0.8 }}>We use Stripe to pay you securely. It takes about 5 minutes — have your bank details and ID handy.</Txt>
            <Button title="Connect with Stripe" icon="lock-closed-outline" loading={busy} onPress={connect} />
          </Card>
        )}
        <Row gap={10}>
          <Stat tone="accent" label="Paid out" value={`$${sum(paid).toFixed(0)}`} sub={`${paid.length} events`} />
          <Stat label="Coming" value={`$${sum(pending).toFixed(0)}`} sub="After events end" />
        </Row>
        <Txt v="h2">History</Txt>
        <Card style={{ paddingVertical: 4 }}>
          {events.length === 0 ? <Txt muted style={{ paddingVertical: 14 }}>No paid events yet.</Txt> : [...pending, ...paid].map((e, i) => (
            <Animated.View key={e.id} entering={FadeInDown.delay(i * 40)}>
              {i > 0 && <Divider />}
              <Row gap={10} style={{ paddingVertical: 14 }}>
                <View style={{ flex: 1 }}><Txt v="h3" numberOfLines={1}>{e.title}</Txt><Txt v="small" muted>{shortDate(e.end)}</Txt></View>
                <Txt v="bodyStrong">{money2(revenue(e))}</Txt>
                <Pill tone={new Date(e.end).getTime() < now ? 'green' : 'soft'} label={new Date(e.end).getTime() < now ? (me.stripeConnected ? 'Paid' : 'On hold') : 'Pending'} />
              </Row>
            </Animated.View>
          ))}
        </Card>
        <Txt v="small" muted>The $2.50 per-ticket service fee is paid by guests, not taken from your price.</Txt>
      </ScrollView>
    </Screen>
  );
}
