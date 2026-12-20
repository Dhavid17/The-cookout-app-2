/** Text-message reminders: confirm a number with a code, then switch texts on or off. */
import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { Button, Card, Field, Header, Screen, Segmented, ToggleRow, Txt } from '@/components/ui';
import { useMe } from '@/store/app';
import { useMore } from '@/store/more';

export default function Texts() {
  const me = useMe();
  const [phone, setPhone] = useState('+1');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [channel, setChannel] = useState<'sms' | 'whatsapp'>(me?.smsChannel ?? 'sms');
  if (!me) return null;
  const has = !!me.phoneLast4;
  return (
    <Screen>
      <Header title="Text reminders" sub="For when you don’t check the app" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Txt muted>We text you the day before and 2 hours before anything you have a plate, ticket or RSVP for. Nothing else, ever. Reply STOP to any text to end them.</Txt>
        {has && (
          <Card>
            <ToggleRow icon="chatbox-ellipses-outline" title="Send me texts" sub={`${me.smsChannel === 'whatsapp' ? 'WhatsApp' : 'Texts'} to the number ending ${me.phoneLast4}`} value={!!me.smsReminders} onChange={(v) => useMore.getState().setSmsReminders(v)} />
          </Card>
        )}
        <Card style={{ gap: 10 }}>
          <Txt v="h3">{has ? 'Use a different number' : 'Add your number'}</Txt>
          <Segmented<'sms' | 'whatsapp'> value={channel} onChange={setChannel} options={[{ value: 'sms', label: 'Text message', icon: 'chatbox-ellipses-outline' }, { value: 'whatsapp', label: 'WhatsApp', icon: 'logo-whatsapp' }]} />
          <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+15551234567" autoComplete="tel" />
          {!sent ? (
            <Button title="Text me a code" icon="paper-plane-outline" loading={busy} disabled={phone.replace(/\D/g, '').length < 8} onPress={async () => { setBusy(true); const ok = await useMore.getState().startPhoneVerify(phone.replace(/[^\d+]/g, ''), channel); setBusy(false); setSent(ok); }} />
          ) : (
            <>
              <Field label="Code from the text" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={8} />
              <Button title="Confirm" loading={busy} disabled={code.length < 4} onPress={async () => { setBusy(true); const ok = await useMore.getState().confirmPhone(phone.replace(/[^\d+]/g, ''), code, channel); setBusy(false); if (ok) { setSent(false); setCode(''); } }} />
            </>
          )}
          <Txt v="small" muted>Standard message rates may apply. Your number is never shown to hosts or other guests.</Txt>
        </Card>
      </ScrollView>
    </Screen>
  );
}
