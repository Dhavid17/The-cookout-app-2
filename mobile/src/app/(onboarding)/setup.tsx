import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInRight, FadeOutLeft, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, Chip, Field, Row, Screen, ToggleRow, Txt, tap } from '@/components/ui';
import { useApp, useMe } from '@/store/app';
import { INTERESTS } from '@/data/types';
import { enablePush } from '@/services/notifications';
import { currentPosition } from '@/services/location';
import { useTheme } from '@/theme/ThemeProvider';

const STEPS = ['About you', 'What you’re into', 'Stay in the loop'];

export default function Setup() {
  const { c } = useTheme();
  const me = useMe();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(me?.name ?? '');
  const [avatarUri, setAvatar] = useState<string | undefined>(me?.avatarUri);
  const [interests, setInterests] = useState<string[]>(me?.interests ?? []);
  const [area, setArea] = useState(me?.area ?? '');
  const [notif, setNotif] = useState(me?.notif ?? { messages: true, eventChanges: true, nearby: true, requests: true });
  const [err, setErr] = useState('');
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: withSpring((step + 1) / 3, { damping: 20 }) }] }), [step]);

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (!r.canceled) setAvatar(r.assets[0].uri);
  };

  const next = async () => {
    if (step === 0 && name.trim().length < 2) { setErr('Add the name people will see.'); tap('warning'); return; }
    if (step === 1 && interests.length === 0) { setErr('Pick at least one so we can fill your feed.'); tap('warning'); return; }
    setErr('');
    if (step < 2) { tap(); setStep(step + 1); return; }
    if (notif.messages || notif.eventChanges || notif.nearby) await enablePush();
    useApp.getState().completeProfile({ name: name.trim(), avatarUri, interests, area: area.trim() || 'Near me', notif });
    tap('success');
    router.replace('/welcome');
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ paddingHorizontal: 24, paddingTop: 12, gap: 14 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Pressable accessibilityRole="button" disabled={step === 0} onPress={() => setStep(step - 1)} hitSlop={12} style={{ opacity: step === 0 ? 0 : 1 }}>
              <Ionicons name="arrow-back" size={24} color={c.ink} />
            </Pressable>
            <Txt v="label" muted>Step {step + 1} of 3</Txt>
          </Row>
          <View style={{ height: 6, backgroundColor: c.surfaceAlt, borderRadius: 3, overflow: 'hidden' }}>
            <Animated.View style={[{ height: 6, width: '100%', backgroundColor: c.accent, borderRadius: 3, transformOrigin: 'left' }, bar]} />
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
          <Animated.View key={step} entering={FadeInRight.springify().damping(18)} exiting={FadeOutLeft.duration(150)} style={{ gap: 18 }}>
            <Txt v="display">{STEPS[step]}</Txt>
            {step === 0 && (
              <>
                <Txt muted>This is how hosts and guests will see you.</Txt>
                <Pressable onPress={pick} style={{ alignSelf: 'center', marginVertical: 8 }} accessibilityLabel="Choose a profile photo">
                  <Avatar name={name || '?'} uri={avatarUri} size={112} />
                  <View style={{ position: 'absolute', right: 0, bottom: 4, width: 36, height: 36, borderRadius: 18, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: c.bg }}>
                    <Ionicons name="camera" size={16} color={c.bg} />
                  </View>
                </Pressable>
                <Field label="Your name" value={name} onChangeText={setName} placeholder="First and last name" error={err} />
              </>
            )}
            {step === 1 && (
              <>
                <Txt muted>Pick a few. We’ll put these flyers at the top of Discover.</Txt>
                <Row gap={8} style={{ flexWrap: 'wrap' }}>
                  {INTERESTS.map((i) => (
                    <Chip key={i} label={i} active={interests.includes(i)} onPress={() => setInterests(interests.includes(i) ? interests.filter((x) => x !== i) : [...interests, i])} />
                  ))}
                </Row>
                {!!err && <Txt v="small" color={c.danger}>{err}</Txt>}
                <Field label="Your area" value={area} onChangeText={setArea} placeholder="Neighborhood or city" hint="Used to show cookouts near you."
                  right={<Pressable onPress={async () => { const p = await currentPosition(); setArea(p.real ? 'Current location' : 'Atlanta, GA'); }} hitSlop={8} accessibilityLabel="Use my location"><Ionicons name="locate" size={20} color={c.accent} /></Pressable>} />
              </>
            )}
            {step === 2 && (
              <>
                <Txt muted>Choose what we can ping you about. You can change these any time in Settings.</Txt>
                <View>
                  <ToggleRow icon="chatbubble-outline" title="Messages" sub="When a host or guest writes to you" value={notif.messages} onChange={(v) => setNotif({ ...notif, messages: v })} />
                  <ToggleRow icon="time-outline" title="Event changes" sub="Time, place or cancellation updates" value={notif.eventChanges} onChange={(v) => setNotif({ ...notif, eventChanges: v })} />
                  <ToggleRow icon="location-outline" title="New cookouts nearby" sub="A weekly round-up" value={notif.nearby} onChange={(v) => setNotif({ ...notif, nearby: v })} />
                  <ToggleRow icon="hand-left-outline" title="Requests & RSVPs" sub="Answers to private-event requests" value={notif.requests} onChange={(v) => setNotif({ ...notif, requests: v })} />
                </View>
              </>
            )}
          </Animated.View>
        </ScrollView>
        <View style={{ padding: 24, paddingTop: 8 }}>
          <Button title={step < 2 ? 'Continue' : 'Finish'} onPress={next} icon={step < 2 ? 'arrow-forward' : 'checkmark'} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
