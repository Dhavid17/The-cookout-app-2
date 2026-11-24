import React, { useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Header, Pill, Row, Screen, Segmented, Txt, tap } from '@/components/ui';
import { ConfirmSheet } from '@/components/Sheet';
import { PLAN_FEATURES, PLAN_PRICES, useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';
import { dayLabel } from '@/lib/format';
import type { Plan, User } from '@/data/types';
import { LIVE } from '@/services/config';

const ORDER: Plan[] = ['free', 'silver', 'gold', 'platinum'];
const TONES: Record<Plan, string> = { free: '#E0D3BF', silver: '#BFC4C9', gold: palette.mustard, platinum: palette.charcoal };

export default function Plans() {
  const me = useMe()!;
  const { c } = useTheme();
  const [type, setType] = useState<User['hostType']>(me.hostType);
  const [buying, setBuying] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const isIOS = Platform.OS === 'ios';

  const buy = async (p: Plan) => {
    if (LIVE) {
      // Paid plans need Google Play Billing products (cookout_<type>_<plan>_monthly) set up in the Play Console first.
      useApp.getState().showToast('Paid plans open soon. Start your free Platinum month to use every feature now.', 'error');
      return;
    }
    setBusy(true);
    await new Promise((r) => setTimeout(r, 900));
    useApp.getState().updateMe({ hostType: type });
    useApp.getState().setPlan(p);
    setBusy(false); tap('success');
  };

  return (
    <Screen>
      <Header title="Host plans" sub={`You’re on ${PLAN_FEATURES[me.plan].label}${me.trialEndsAt ? ` · free month ends ${dayLabel(me.trialEndsAt)}` : ''}`} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}>
        {!me.usedTrial && (
          <Animated.View entering={FadeInDown}>
            <Card tone="ink" style={{ gap: 8 }}>
              <Row gap={8}><Ionicons name="gift" size={20} color={palette.mustard} /><Txt v="label" color={palette.mustard}>On us</Txt></Row>
              <Txt v="h1" color={c.bg}>Try Platinum free for a month</Txt>
              <Txt color={c.bg} style={{ opacity: 0.8 }}>No card needed. Goes back to Free by itself — we’ll remind you 3 days before.</Txt>
              <Button title="Start my free month" onPress={() => { useApp.getState().startTrial(); tap('success'); }} style={{ marginTop: 6 }} />
            </Card>
          </Animated.View>
        )}

        <Txt v="label" muted>Prices for</Txt>
        <Segmented value={type} onChange={setType} options={[{ value: 'individual', label: 'Individual' }, { value: 'group', label: 'Group' }, { value: 'commercial', label: 'Business' }]} />

        {isIOS && (
          <Card tone="alt" style={{ flexDirection: 'row', gap: 10 }}>
            <Ionicons name="information-circle-outline" size={20} color={c.ink} />
            <Txt v="small" style={{ flex: 1 }}>Plans can’t be bought inside the iPhone app. Upgrade on Android or at the-cookout-92ffe.web.app and it applies here too.</Txt>
          </Card>
        )}

        {ORDER.map((p, i) => {
          const current = me.plan === p;
          const price = p === 'free' ? 0 : PLAN_PRICES[type][p];
          const dark = p === 'platinum';
          return (
            <Animated.View key={p} entering={FadeInDown.delay(i * 70).springify().damping(18)}>
              <View style={{ borderRadius: 24, padding: 18, gap: 10, backgroundColor: dark ? palette.charcoal : c.surface, borderWidth: current ? 2.5 : 1, borderColor: current ? c.accent : c.line }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Row gap={10}>
                    <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: TONES[p], alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '45deg' }] }}>
                      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: dark ? palette.mustard : palette.charcoal, opacity: 0.6 }} />
                    </View>
                    <Txt v="h1" color={dark ? palette.cream : undefined}>{PLAN_FEATURES[p].label}</Txt>
                  </Row>
                  {current ? <Pill tone="accent" label={me.trialEndsAt ? 'Free month' : 'Current'} /> : p === 'gold' ? <Pill tone="gold" label="Most popular" /> : null}
                </Row>
                <Txt v="display" color={dark ? palette.cream : undefined}>{price === 0 ? '$0' : `$${price}`}<Txt v="body" muted={!dark} color={dark ? palette.paperDeep : undefined}>{price ? ' / month' : ' forever'}</Txt></Txt>
                {PLAN_FEATURES[p].perks.map((perk) => (
                  <Row key={perk} gap={8}><Ionicons name="checkmark" size={17} color={dark ? palette.mustard : c.success} /><Txt color={dark ? palette.paper : undefined}>{perk}</Txt></Row>
                ))}
                {!current && p !== 'free' && !isIOS && <Button title={`Switch to ${PLAN_FEATURES[p].label}`} kind={dark ? 'primary' : 'ink'} loading={busy && buying === p} onPress={() => setBuying(p)} style={{ marginTop: 6 }} />}
                {!current && p === 'free' && <Button title="Go back to Free" kind="ghost" onPress={() => setBuying('free')} />}
              </View>
            </Animated.View>
          );
        })}
        <Txt v="small" muted center>Billed monthly through Google Play. Cancel any time in Play Store subscriptions.</Txt>
      </ScrollView>
      <ConfirmSheet
        visible={!!buying}
        onClose={() => setBuying(null)}
        title={buying === 'free' ? 'Switch to Free?' : `Upgrade to ${buying ? PLAN_FEATURES[buying].label : ''}?`}
        body={buying === 'free' ? 'You’ll keep your events, but new ones can’t sell plates.' : `$${buying ? PLAN_PRICES[type][buying as Exclude<Plan, 'free'>] : 0}/month as a${type === 'individual' ? 'n individual' : type === 'group' ? ' group' : ' business'} host.`}
        confirm={buying === 'free' ? 'Switch to Free' : 'Confirm & pay'}
        onConfirm={() => buying && buy(buying)}
      />
    </Screen>
  );
}
