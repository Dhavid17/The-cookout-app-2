/** Get verified: ID check, how you sell food, and the documents that earn badges. */
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Field, Header, Pill, PressableScale, Row, Screen, Txt } from '@/components/ui';
import { TrustBadges } from '@/components/Trust';
import { useMe } from '@/store/app';
import { BADGE_LABEL, SELLER_TYPES, useMore } from '@/store/more';
import { useTheme } from '@/theme/ThemeProvider';
import type { Badge } from '@/data/types';

const HOW: Record<Badge, string> = {
  cottage: 'Your state or county cottage food registration, permit or home kitchen operation licence.',
  handler: 'A food handler or food safety card (ServSafe or your county’s). Usually a short online course.',
  truck: 'The health department permit for your mobile food unit.',
  kitchen: 'The permit for the restaurant, commissary or commercial kitchen you cook in.',
};

export default function Trust() {
  const me = useMe();
  const { c } = useTheme();
  const creds = useMore((s) => s.credentials.filter((x) => x.uid === me?.id));
  const [open, setOpen] = useState<Badge | null>(null);
  const [form, setForm] = useState({ number: '', issuer: '', expires: '', uri: '' });
  const [busy, setBusy] = useState(false);
  if (!me) return null;
  const type = SELLER_TYPES.find((t) => t.value === me.sellerType);
  const needed: Badge[] = type ? type.needs : ['cottage', 'handler', 'truck', 'kitchen'];

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled) setForm((f) => ({ ...f, uri: r.assets[0].uri }));
  };
  const send = async (kind: Badge) => {
    setBusy(true);
    const ok = await useMore.getState().submitCredential({ kind, docUri: form.uri, number: form.number || undefined, issuer: form.issuer || undefined, expires: /^\d{4}-\d{2}-\d{2}$/.test(form.expires) ? form.expires : undefined });
    setBusy(false);
    if (ok) { setOpen(null); setForm({ number: '', issuer: '', expires: '', uri: '' }); }
  };

  return (
    <Screen>
      <Header title="Get verified" sub="Guests book with more confidence when they see these" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 16 }}>
        <TrustBadges user={me} />

        <Card style={{ gap: 10 }}>
          <Row gap={10}><Ionicons name="shield-checkmark" size={22} color={me.idVerified ? c.success : c.muted} /><Txt v="h3" style={{ flex: 1 }}>Photo ID check</Txt>{me.idVerified && <Pill tone="green" label="Done" />}</Row>
          <Txt muted>Take a photo of your driver’s licence or passport and a quick selfie. Stripe checks it; we only keep the result, never the photos.</Txt>
          {!me.idVerified && <Button title="Verify my ID" icon="camera-outline" onPress={() => useMore.getState().startIdCheck()} />}
        </Card>

        <View style={{ gap: 8 }}>
          <Txt v="h2">How do you sell food?</Txt>
          <Txt muted>This decides which documents apply to you. Rules differ by state and county, so check with your local health department.</Txt>
          {SELLER_TYPES.map((t) => {
            const on = me.sellerType === t.value;
            return (
              <PressableScale key={t.value} onPress={() => useMore.getState().setSellerType(t.value)} scaleTo={0.98} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={t.label}>
                <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: on ? 2 : 1, borderColor: on ? c.accent : c.line }}>
                  <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? c.accent : c.muted} />
                  <View style={{ flex: 1 }}><Txt v="bodyStrong">{t.label}</Txt><Txt v="small" muted>{t.sub}</Txt></View>
                </Card>
              </PressableScale>
            );
          })}
        </View>

        {needed.length > 0 && (
          <View style={{ gap: 8 }}>
            <Txt v="h2">Documents</Txt>
            {needed.map((k) => {
              const cr = creds.find((x) => x.kind === k);
              const has = me.badges?.includes(k);
              const status = has ? 'Approved' : cr?.status === 'pending' ? 'Being checked' : cr?.status === 'rejected' ? 'Not accepted' : 'Not sent';
              return (
                <Card key={k} style={{ gap: 10 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt v="h3" style={{ flex: 1 }}>{BADGE_LABEL[k]}</Txt>
                    <Pill tone={has ? 'green' : cr?.status === 'pending' ? 'gold' : 'soft'} label={status} />
                  </Row>
                  <Txt v="small" muted>{HOW[k]}</Txt>
                  {cr?.status === 'rejected' && !!cr.note && <Txt v="small" color={c.danger}>{cr.note}</Txt>}
                  {!has && cr?.status !== 'pending' && open !== k && <Button small kind="secondary" title="Upload" icon="cloud-upload-outline" onPress={() => setOpen(k)} />}
                  {open === k && (
                    <View style={{ gap: 10 }}>
                      <Button small kind="ghost" title={form.uri ? 'Photo added · change' : 'Add a photo of it'} icon="image-outline" onPress={pick} />
                      <Field label="Permit or card number (optional)" value={form.number} onChangeText={(v) => setForm({ ...form, number: v })} />
                      <Field label="Issued by (optional)" value={form.issuer} onChangeText={(v) => setForm({ ...form, issuer: v })} placeholder="Fulton County Board of Health" />
                      <Field label="Expires (optional)" value={form.expires} onChangeText={(v) => setForm({ ...form, expires: v })} placeholder="2027-06-30" keyboardType="numbers-and-punctuation" />
                      <Row gap={8}>
                        <Button small kind="ghost" title="Cancel" onPress={() => setOpen(null)} />
                        <Button small style={{ flex: 1 }} title="Send for review" loading={busy} disabled={!form.uri} onPress={() => send(k)} />
                      </Row>
                    </View>
                  )}
                </Card>
              );
            })}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
