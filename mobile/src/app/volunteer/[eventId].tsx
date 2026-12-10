/**
 * The Volunteers Form (from the Figma design): personal info, emergency contact, experience & skills.
 * Answers are kept on the account so the next form is filled in already. Only the host of this event sees them.
 */
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Chip, Field, Header, PressableScale, Row, Screen, Segmented, Txt, tap } from '@/components/ui';
import { useApp, useEvent, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { VOLUNTEER_AREAS, VOLUNTEER_SKILLS, type VolunteerProfile } from '@/data/types';

const PHONE = /^[+0-9 ()-]{7,20}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function VolunteerForm() {
  const { eventId, role: roleParam } = useLocalSearchParams<{ eventId: string; role?: string }>();
  const e = useEvent(eventId);
  const me = useMe()!;
  const { c } = useTheme();
  const saved = me.volunteerProfile;
  const openRoles = (e?.volunteerRoles ?? []).filter((r) => r.takenBy.length < r.slots);
  const [roleId, setRoleId] = useState(roleParam && openRoles.some((r) => r.id === roleParam) ? roleParam : openRoles[0]?.id ?? '');
  const [f, setF] = useState<VolunteerProfile>(() => ({
    name: me.name, email: me.email, phone: '', city: (me.area || '').split(',')[0].trim(), state: '', emergencyName: '', emergencyRelation: '', emergencyPhone: '',
    volunteeredBefore: false, experienceNote: '', areas: [], level: 'beginner', preferredRole: 'volunteer', skills: [], ...saved,
  }));
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof VolunteerProfile>(k: K, v: VolunteerProfile[K]) => { setF((x) => ({ ...x, [k]: v })); setErrs((x) => ({ ...x, [k]: '' })); };
  const toggle = (k: 'areas' | 'skills', v: string) => { tap(); set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]); };

  const role = useMemo(() => e?.volunteerRoles.find((r) => r.id === roleId), [e, roleId]);
  if (!e) return <Screen><Header title="Volunteer" /><Txt muted center style={{ padding: 24 }}>This event isn’t available.</Txt></Screen>;

  const validate = () => {
    const x: Record<string, string> = {};
    if (!roleId) x.role = 'Pick a shift.';
    if (f.name.trim().length < 2) x.name = 'Your full name.';
    if (!EMAIL.test(f.email.trim())) x.email = 'A valid email.';
    if (!PHONE.test(f.phone.trim())) x.phone = 'A phone number the host can reach you on.';
    if (!f.city.trim()) x.city = 'Your city.';
    if (f.emergencyName.trim().length < 2) x.emergencyName = 'Someone we can call in an emergency.';
    if (f.emergencyRelation.trim().length < 2) x.emergencyRelation = 'How you know them.';
    if (!PHONE.test(f.emergencyPhone.trim())) x.emergencyPhone = 'Their phone number.';
    setErrs(x);
    return Object.keys(x).length === 0;
  };

  const submit = async () => {
    if (!validate()) { tap('warning'); return; }
    setBusy(true);
    const clean: VolunteerProfile = {
      ...f, name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), city: f.city.trim(), state: f.state?.trim() || undefined,
      emergencyName: f.emergencyName.trim(), emergencyRelation: f.emergencyRelation.trim(), emergencyPhone: f.emergencyPhone.trim(),
      experienceNote: f.volunteeredBefore ? f.experienceNote?.trim() || undefined : undefined,
    };
    const ok = await useApp.getState().applyVolunteer(e.id, roleId, clean);
    setBusy(false);
    if (ok) { tap('success'); router.back(); }
  };

  const heading = (t: string, n: number) => (
    <Row gap={10} style={{ marginTop: 10 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}><Txt v="bodyStrong" color={c.accentInk}>{n}</Txt></View>
      <Txt v="h2">{t}</Txt>
    </Row>
  );

  return (
    <Screen>
      <Header title="Volunteers Form" sub={e.title} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <Txt muted>Tell {e.title} a little about you. Only the host sees this, and they’ll confirm your shift.</Txt>

          {heading('Your shift', 1)}
          {openRoles.length === 0 ? <Txt muted>Every shift is full right now.</Txt> : (
            <View style={{ gap: 8 }}>
              {openRoles.map((r) => {
                const on = r.id === roleId;
                return (
                  <PressableScale key={r.id} scaleTo={0.98} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { tap(); setRoleId(r.id); setErrs((x) => ({ ...x, role: '' })); }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.surfaceAlt, borderWidth: 2, borderColor: on ? c.accent : 'transparent' }}>
                    <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? c.accent : c.muted} />
                    <View style={{ flex: 1 }}>
                      <Txt v="bodyStrong">{r.title}</Txt>
                      <Txt v="small" muted>{r.shift} · {r.slots - r.takenBy.length} of {r.slots} open</Txt>
                    </View>
                  </PressableScale>
                );
              })}
              {!!errs.role && <Txt v="small" color={c.danger}>{errs.role}</Txt>}
            </View>
          )}

          {heading('Personal info', 2)}
          <Field label="Name" value={f.name} onChangeText={(v) => set('name', v)} error={errs.name} autoComplete="name" textContentType="name" maxLength={60} />
          <Field label="Email" value={f.email} onChangeText={(v) => set('email', v)} error={errs.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={120} />
          <Field label="Phone number" value={f.phone} onChangeText={(v) => set('phone', v)} error={errs.phone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={20} />
          <Row gap={10} style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 2 }}><Field label="City" value={f.city} onChangeText={(v) => set('city', v)} error={errs.city} maxLength={60} /></View>
            <View style={{ flex: 1 }}><Field label="State" value={f.state ?? ''} onChangeText={(v) => set('state', v)} maxLength={40} autoCapitalize="characters" /></View>
          </Row>
          <Txt v="label" muted>Gender (optional)</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {([['female', 'Female'], ['male', 'Male'], ['other', 'Other'], ['prefer-not', 'Prefer not to say']] as const).map(([v, l]) => (
              <Chip key={v} label={l} active={f.gender === v} onPress={() => set('gender', f.gender === v ? undefined : v)} />
            ))}
          </Row>

          {heading('Emergency contact info', 3)}
          <Field label="Contact name" value={f.emergencyName} onChangeText={(v) => set('emergencyName', v)} error={errs.emergencyName} maxLength={60} />
          <Field label="Relationship" placeholder="Sister, friend, partner…" value={f.emergencyRelation} onChangeText={(v) => set('emergencyRelation', v)} error={errs.emergencyRelation} maxLength={30} />
          <Field label="Their phone number" value={f.emergencyPhone} onChangeText={(v) => set('emergencyPhone', v)} error={errs.emergencyPhone} keyboardType="phone-pad" maxLength={20} />

          {heading('Experience & skills', 4)}
          <Txt v="bodyStrong">Have you ever volunteered before?</Txt>
          <Segmented value={f.volunteeredBefore ? 'yes' : 'no'} onChange={(v) => set('volunteeredBefore', v === 'yes')} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
          {f.volunteeredBefore && <Field label="If yes, please describe" value={f.experienceNote ?? ''} onChangeText={(v) => set('experienceNote', v)} multiline maxLength={300} placeholder="Where, and what you did" />}

          <Txt v="bodyStrong">Volunteer interests</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>{VOLUNTEER_AREAS.map((a) => <Chip key={a} label={a} active={f.areas.includes(a)} onPress={() => toggle('areas', a)} />)}</Row>

          <Txt v="bodyStrong">Experience level</Txt>
          <Segmented value={f.level} onChange={(v) => set('level', v)} options={[{ value: 'beginner', label: 'Beginner' }, { value: 'experienced', label: 'Experienced' }]} />

          <Txt v="bodyStrong">Preferred role</Txt>
          <Segmented value={f.preferredRole} onChange={(v) => set('preferredRole', v)} options={[{ value: 'volunteer', label: 'Volunteer' }, { value: 'lead', label: 'Team lead' }]} />

          <Txt v="bodyStrong">Please tick any skills you bring to volunteering</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>{VOLUNTEER_SKILLS.map((s) => <Chip key={s} label={s} icon={f.skills.includes(s) ? 'checkmark' : undefined} active={f.skills.includes(s)} onPress={() => toggle('skills', s)} />)}</Row>

          <Button style={{ marginTop: 14 }} title={role ? `Send to host · ${role.title}` : 'Submit'} loading={busy} disabled={openRoles.length === 0} onPress={submit} />
          <Txt v="small" muted center>Your phone number and emergency contact are shared only with this host.</Txt>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
