import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Field, Header, Row, Screen, Txt, tap } from '@/components/ui';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';

const FAQ = [
  { q: 'How do I show my plate at the door?', a: 'Open Tickets, tap your ticket and flip it to the QR code. The host scans it to check you in.' },
  { q: 'What is the $2.50 fee?', a: 'A service fee per plate or ticket that keeps the app running and covers card processing.' },
  { q: 'Can I get a refund?', a: 'If a host cancels, paid plates are refunded to your card automatically. For anything else, message the host or contact us below.' },
  { q: 'How do private events work?', a: 'Tap “Ask to come” and say hi. The host accepts or declines, and you’ll get a notification either way.' },
  { q: 'When do hosts get paid?', a: 'After the event ends, plate money is sent to the bank account connected through Stripe.' },
  { q: 'Why can’t I buy a plan on iPhone?', a: 'Apple doesn’t allow these plans to be bought inside the iPhone app. You can upgrade on Android or the website and it will apply everywhere.' },
];

export default function Help() {
  const { c } = useTheme();
  const [open, setOpen] = useState<number | null>(0);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <Screen>
      <Header title="Help & support" />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Txt v="label" muted>Common questions</Txt>
        {FAQ.map((f, i) => (
          <Card key={i} style={{ paddingVertical: 14 }}>
            <Pressable onPress={() => setOpen(open === i ? null : i)} accessibilityRole="button" accessibilityState={{ expanded: open === i }}>
              <Row style={{ justifyContent: 'space-between' }}><Txt v="h3" style={{ flex: 1 }}>{f.q}</Txt><Ionicons name={open === i ? 'remove' : 'add'} size={20} color={c.ink} /></Row>
            </Pressable>
            {open === i && <Animated.View entering={FadeIn}><Txt muted style={{ marginTop: 8 }}>{f.a}</Txt></Animated.View>}
          </Card>
        ))}
        <Txt v="label" muted style={{ marginTop: 12 }}>Contact us</Txt>
        {sent ? (
          <Animated.View entering={FadeInDown}><Card style={{ alignItems: 'center', gap: 8 }}><Ionicons name="checkmark-circle" size={40} color={c.success} /><Txt v="h3">Message sent</Txt><Txt muted center>We usually reply within one business day.</Txt></Card></Animated.View>
        ) : (
          <View style={{ gap: 12 }}>
            <Field label="Subject" value={subject} onChangeText={setSubject} placeholder="What’s it about?" />
            <Field label="Message" value={body} onChangeText={setBody} multiline placeholder="Tell us what happened" />
            <Button title="Send message" disabled={!subject.trim() || body.trim().length < 10} onPress={() => { useApp.getState().submitSupport(subject, body); tap('success'); setSent(true); }} />
          </View>
        )}
        <Button kind="ghost" icon="mail-outline" title="programming@cookoutfamily.com" onPress={() => Linking.openURL('mailto:programming@cookoutfamily.com')} />
      </ScrollView>
    </Screen>
  );
}
