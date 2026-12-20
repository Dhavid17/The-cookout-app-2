import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInRight, FadeOutLeft, FlipInYRight, FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import { addDays, nextSaturday, setHours, startOfDay } from 'date-fns';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Field, IconBtn, PressableScale, Row, Screen, Txt, tap } from '@/components/ui';
import { Flyer } from '@/components/Flyer';
import { EmberField } from '@/components/motion';
import { useApp, useMe, PLAN_PRICES, type HostAnswers } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';
import type { Category } from '@/data/types';

type Opt<T> = { value: T; label: string; sub: string; icon: keyof typeof Ionicons.glyphMap };
const WHO: Opt<HostAnswers['who']>[] = [
  { value: 'individual', label: 'Just me', sub: 'A home cook or neighbor', icon: 'person-outline' },
  { value: 'group', label: 'A group', sub: 'Church, club, team or school', icon: 'people-outline' },
  { value: 'commercial', label: 'A business', sub: 'Food truck, caterer or restaurant', icon: 'storefront-outline' },
];
const WHAT: Opt<Category>[] = [
  { value: 'Food', label: 'Plate sale', sub: 'Backyard plates, dinners', icon: 'restaurant-outline' },
  { value: 'Fundraiser', label: 'Fundraiser', sub: 'Fish fry, bake sale', icon: 'heart-outline' },
  { value: 'Food Truck', label: 'Food truck', sub: 'Pop-up or regular spot', icon: 'bus-outline' },
  { value: 'Music', label: 'Block party', sub: 'Music, dancing, games', icon: 'musical-notes-outline' },
  { value: 'Sports', label: 'Sports day', sub: 'Field day, tournament', icon: 'football-outline' },
  { value: 'Church', label: 'Church event', sub: 'Fellowship, revival', icon: 'home-outline' },
];
const PAY: Opt<HostAnswers['pay']>[] = [
  { value: 'free', label: 'It’s free', sub: 'People just RSVP', icon: 'gift-outline' },
  { value: 'plates', label: 'They buy plates', sub: 'Pay in the app', icon: 'fast-food-outline' },
  { value: 'tickets', label: 'They buy tickets', sub: 'Entry or a seat', icon: 'ticket-outline' },
  { value: 'donations', label: 'Donations', sub: 'Pay what you can', icon: 'cash-outline' },
];

export default function HostOnboarding() {
  const { c } = useTheme();
  const me = useMe()!;
  const { width } = useWindowDimensions();
  const [step, setStep] = useState(0);
  const [who, setWho] = useState<HostAnswers['who']>();
  const [groupName, setGroupName] = useState('');
  const [what, setWhat] = useState<Category>();
  const [pay, setPay] = useState<HostAnswers['pay']>();
  const [when, setWhen] = useState<string>();
  const [draftId, setDraftId] = useState<string>();
  const draft = useApp((s) => s.events.find((e) => e.id === draftId));

  const sat = nextSaturday(new Date());
  const WHEN = [
    { label: 'This weekend', sub: 'Saturday afternoon', value: setHours(startOfDay(sat), 13).toISOString() },
    { label: 'Next weekend', sub: 'Saturday after next', value: setHours(startOfDay(addDays(sat, 7)), 13).toISOString() },
    { label: 'In a few weeks', sub: 'Pick the exact date later', value: setHours(startOfDay(addDays(sat, 21)), 13).toISOString() },
  ];

  const QUESTIONS = ['Who’s hosting?', 'What are you throwing?', 'How do folks pay?', 'When is it?'];
  const canNext = [who && (who !== 'group' || groupName.trim()), what, pay, when][step];

  const [busy, setBusy] = useState(false);
  const next = async () => {
    tap();
    if (step < 3) { setStep(step + 1); return; }
    if (busy) return;
    setBusy(true);
    const id = await useApp.getState().becomeHost({ who: who!, groupName: groupName.trim() || undefined, what: what!, pay: pay!, when: when! });
    setBusy(false);
    if (!id) return; // the toast says what went wrong
    setDraftId(id); setStep(4); tap('success');
  };

  if (step >= 4 && draft) {
    const isIOS = Platform.OS === 'ios';
    return (
      <View style={{ flex: 1, backgroundColor: palette.charcoal }}>
        <EmberField count={20} />
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 70, gap: 18, alignItems: 'center' }}>
          <Animated.View entering={FadeInDown}><Txt v="label" color={palette.mustard} center>Your draft flyer is ready</Txt></Animated.View>
          <Animated.View entering={FlipInYRight.delay(200).springify().damping(14)} style={{ transform: [{ rotate: '-3deg' }] }}>
            <Flyer event={draft} width={width * 0.62} height={width * 0.62 * 1.3} hostName={me.groupName ?? me.name} />
          </Animated.View>
          {step === 4 ? (
            <Animated.View entering={FadeInDown.delay(500)} style={{ alignSelf: 'stretch', gap: 12 }}>
              <Txt v="h1" color={palette.paper} center>Want to sell plates and{'\n'}track every guest?</Txt>
              <PressableScale onPress={() => { useApp.getState().startTrial(); tap('success'); router.replace(`/hosting/create?id=${draft.id}`); }} style={{ backgroundColor: palette.ember, borderRadius: 24, padding: 18, gap: 6 }}>
                <Row style={{ justifyContent: 'space-between' }}><Txt v="label" color={palette.cream}>Recommended</Txt><Ionicons name="sparkles" size={18} color={palette.mustard} /></Row>
                <Txt v="h1" color={palette.cream}>1 month of Platinum, free</Txt>
                <Txt color={palette.cream} style={{ opacity: 0.9 }}>Plate sales, donations, volunteers and guest lists. No card needed — goes back to Free by itself, with a reminder 3 days before.</Txt>
              </PressableScale>
              {!isIOS && (
                <PressableScale onPress={() => router.push('/hosting/plans')} style={{ backgroundColor: palette.smoke, borderRadius: 24, padding: 18, gap: 4, borderWidth: 1, borderColor: 'rgba(244,236,223,0.15)' }}>
                  <Txt v="h2" color={palette.paper}>Go straight to Gold</Txt>
                  <Txt color={palette.paperDeep}>${PLAN_PRICES[who ?? 'individual'].gold}/mo · sell plates & tickets, take donations</Txt>
                </PressableScale>
              )}
              <Pressable accessibilityRole="button" onPress={() => router.replace(`/hosting/create?id=${draft.id}`)} style={{ padding: 12 }}><Txt v="bodyStrong" color={palette.paperDeep} center>Stay on Free for now</Txt></Pressable>
            </Animated.View>
          ) : null}
        </ScrollView>
      </View>
    );
  }

  const opts: Opt<string>[] = step === 0 ? WHO : step === 1 ? WHAT : step === 2 ? PAY : WHEN.map((w) => ({ value: w.value, label: w.label, sub: w.sub, icon: 'calendar-outline' as const }));
  const selected = [who, what, pay, when][step];
  const setSel = (v: string) => { tap(); [setWho, setWhat, setPay, setWhen][step](v as never); };

  return (
    <Screen edges={['top', 'bottom']}>
      <Row style={{ paddingHorizontal: 20, paddingVertical: 8, justifyContent: 'space-between' }}>
        <IconBtn name={step === 0 ? 'close' : 'arrow-back'} label="Back" onPress={() => (step === 0 ? router.back() : setStep(step - 1))} />
        <Row gap={6}>{[0, 1, 2, 3].map((k) => <View key={k} style={{ width: k === step ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: k <= step ? c.accent : c.line }} />)}</Row>
        <View style={{ width: 44 }} />
      </Row>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Animated.View key={step} entering={FadeInRight.springify().damping(18)} exiting={FadeOutLeft.duration(120)} style={{ gap: 12 }}>
          <Txt v="label" color={c.accent}>Let’s set up your first flyer · {step + 1}/4</Txt>
          <Txt v="display">{QUESTIONS[step]}</Txt>
          <View style={{ gap: 10, marginTop: 8 }}>
            {opts.map((o, i) => {
              const on = selected === o.value;
              return (
                <Animated.View key={o.value} entering={FadeInDown.delay(i * 50)}>
                  <PressableScale onPress={() => setSel(o.value)} scaleTo={0.98} accessibilityRole="radio" accessibilityState={{ checked: on }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, backgroundColor: on ? c.ink : c.surface, borderWidth: 1.5, borderColor: on ? c.ink : c.line }}>
                    <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: on ? c.accent : c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name={o.icon} size={22} color={on ? palette.cream : c.ink} />
                    </View>
                    <View style={{ flex: 1 }}><Txt v="h3" color={on ? c.bg : undefined}>{o.label}</Txt><Txt v="small" color={on ? c.bg : c.muted}>{o.sub}</Txt></View>
                    {on && <Ionicons name="checkmark-circle" size={22} color={c.accent} />}
                  </PressableScale>
                </Animated.View>
              );
            })}
          </View>
          {step === 0 && who === 'group' && <Field label="Group name" value={groupName} onChangeText={setGroupName} placeholder="e.g. Greater Mt. Zion Youth Choir" hint="Your events will show this name." />}
        </Animated.View>
      </ScrollView>
      <View style={{ padding: 20 }}>
        <Button title={step < 3 ? 'Next' : 'Make my flyer'} icon={step < 3 ? 'arrow-forward' : 'sparkles'} disabled={!canNext} loading={busy} onPress={next} />
      </View>
    </Screen>
  );
}
