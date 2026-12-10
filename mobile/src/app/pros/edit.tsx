/** Create or edit my business page (any account can offer a service; hosting isn't required). */
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Chip, Field, Header, Row, Screen, Segmented, ToggleRow, Txt, tap } from '@/components/ui';
import { PRO_ICON } from '@/components/Pros';
import { useApp, useMe, type ProInput } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { PRO_CATEGORIES } from '@/data/types';

export default function EditPro() {
  const me = useMe()!;
  const { c } = useTheme();
  const existing = useApp((s) => s.pros.find((p) => p.id === s.meId));
  const [f, setF] = useState<ProInput>(() => existing ? {
    businessName: existing.businessName, category: existing.category, tagline: existing.tagline, bio: existing.bio, area: existing.area, priceFrom: existing.priceFrom,
    priceUnit: existing.priceUnit, yearsExperience: existing.yearsExperience, photos: existing.photos, instagram: existing.instagram, website: existing.website, listed: existing.listed,
  } : { businessName: me.groupName ?? '', category: 'DJ', tagline: '', bio: '', area: me.area, priceFrom: 0, priceUnit: 'event', yearsExperience: 0, photos: [], listed: true });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ProInput>(k: K, v: ProInput[K]) => { setF((x) => ({ ...x, [k]: v })); setErrs((x) => ({ ...x, [k]: '' })); };

  const addPhoto = async () => {
    if (f.photos.length >= 8) return;
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.8 });
    if (!r.canceled) set('photos', [...f.photos, r.assets[0].uri]);
  };

  const save = async () => {
    const x: Record<string, string> = {};
    if (f.businessName.trim().length < 2) x.businessName = 'Your business name.';
    if (f.bio.trim().length < 20) x.bio = 'Tell hosts what you do (20+ characters).';
    if (f.area.trim().length < 2) x.area = 'Where you work.';
    if (f.instagram && !/^@?[A-Za-z0-9._]{1,30}$/.test(f.instagram.trim())) x.instagram = 'Just the handle, like @djkool.';
    if (f.website && !/^https:\/\/\S+\.\S+/.test(f.website.trim())) x.website = 'Start with https://';
    setErrs(x);
    if (Object.keys(x).length) { tap('warning'); return; }
    setBusy(true);
    const ok = await useApp.getState().saveProProfile({
      ...f, businessName: f.businessName.trim(), tagline: f.tagline.trim(), bio: f.bio.trim(), area: f.area.trim(),
      instagram: f.instagram?.trim().replace(/^@/, '') || undefined, website: f.website?.trim() || undefined,
    });
    setBusy(false);
    if (ok) { tap('success'); router.replace(`/pros/${me.id}`); }
  };

  return (
    <Screen>
      <Header title={existing ? 'Your business page' : 'List your business'} sub="Get booked by hosts on Cookout" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <Txt v="label" muted>What do you do?</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>{PRO_CATEGORIES.map((k) => <Chip key={k} label={k} icon={PRO_ICON[k]} active={f.category === k} onPress={() => set('category', k)} />)}</Row>
          <Field label="Business name" value={f.businessName} onChangeText={(v) => set('businessName', v)} error={errs.businessName} maxLength={50} />
          <Field label="One-line pitch" placeholder="Old school, new school, block party school" value={f.tagline} onChangeText={(v) => set('tagline', v)} maxLength={70} />
          <Field label="About your business" placeholder="What you bring, what’s included, the events you love" value={f.bio} onChangeText={(v) => set('bio', v)} error={errs.bio} multiline maxLength={800} />
          <Field label="Area you serve" value={f.area} onChangeText={(v) => set('area', v)} error={errs.area} maxLength={80} />
          <Row gap={10} style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><Field label="Starting price ($)" value={f.priceFrom ? String(f.priceFrom) : ''} placeholder="0 = ask me" onChangeText={(v) => set('priceFrom', Number(v.replace(/[^0-9]/g, '')) || 0)} keyboardType="number-pad" maxLength={6} /></View>
            <View style={{ flex: 1 }}><Field label="Years doing this" value={f.yearsExperience ? String(f.yearsExperience) : ''} onChangeText={(v) => set('yearsExperience', Math.min(60, Number(v.replace(/[^0-9]/g, '')) || 0))} keyboardType="number-pad" maxLength={2} /></View>
          </Row>
          <Segmented value={f.priceUnit} onChange={(v) => set('priceUnit', v)} options={[{ value: 'event', label: 'Per event' }, { value: 'hour', label: 'Per hour' }]} />

          <Txt v="label" muted>Photos of your work ({f.photos.length}/8) · the first is your cover</Txt>
          <Row gap={10} style={{ flexWrap: 'wrap' }}>
            {f.photos.map((u, i) => (
              <View key={u + i}>
                <Image source={{ uri: u }} style={{ width: 96, height: 96, borderRadius: 14 }} contentFit="cover" />
                <Pressable onPress={() => set('photos', f.photos.filter((_, k) => k !== i))} accessibilityLabel="Remove photo" hitSlop={8}
                  style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="close" size={15} color="#fff" />
                </Pressable>
              </View>
            ))}
            {f.photos.length < 8 && (
              <Pressable onPress={addPhoto} accessibilityRole="button" accessibilityLabel="Add a photo" style={{ width: 96, height: 96, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="add" size={28} color={c.muted} />
              </Pressable>
            )}
          </Row>

          <Field label="Instagram (optional)" placeholder="@yourhandle" value={f.instagram ?? ''} onChangeText={(v) => set('instagram', v)} error={errs.instagram} autoCapitalize="none" maxLength={31} />
          <Field label="Website (optional)" placeholder="https://" value={f.website ?? ''} onChangeText={(v) => set('website', v)} error={errs.website} autoCapitalize="none" keyboardType="url" maxLength={200} />
          <ToggleRow title="Show my page to hosts" sub={f.listed ? 'Hosts can find and book you' : 'Hidden: only you can see it'} value={f.listed} onChange={(v) => set('listed', v)} icon="eye-outline" />
          <Button title={existing ? 'Save changes' : 'Publish my page'} loading={busy} onPress={save} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
