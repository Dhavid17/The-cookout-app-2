import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Animated, { ZoomIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AuthShell } from '@/components/AuthShell';
import { Button, Field, IconBtn, Txt, tap } from '@/components/ui';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { LIVE } from '@/services/config';

export default function Forgot() {
  const { c } = useTheme();
  const [email, setEmail] = useState('');
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <AuthShell kicker="Reset password" title={'Happens to\nthe best of us.'} back={<IconBtn name="chevron-back" tone="glass" label="Back" onPress={() => router.back()} />}>
      {sent ? (
        <Animated.View entering={ZoomIn.springify()} style={{ alignItems: 'center', gap: 12, paddingVertical: 20 }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="mail-open-outline" size={32} color="#FFF9F0" />
          </View>
          <Txt v="h2" center>Check your inbox</Txt>
          <Txt muted center>If an account exists for {email}, a reset link is on its way. It expires in one hour.</Txt>
          <Button title="Back to sign in" kind="ink" onPress={() => router.back()} style={{ alignSelf: 'stretch', marginTop: 8 }} />
        </Animated.View>
      ) : (
        <>
          <Txt muted>Enter the email you signed up with and we’ll send you a link to set a new password.</Txt>
          <Field label="Email" value={email} onChangeText={(t) => { setEmail(t); setErr(''); }} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" error={err} />
          <Button title="Send reset link" onPress={async () => {
            const r = useApp.getState().resetPassword(email); // validates the email format
            if (!r.ok) { setErr(r.error); tap('warning'); return; }
            if (LIVE) await (await import('@/services/auth')).resetPassword(email);
            tap('success'); setSent(true);
          }} />
        </>
      )}
    </AuthShell>
  );
}
