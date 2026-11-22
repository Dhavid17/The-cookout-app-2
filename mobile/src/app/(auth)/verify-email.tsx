import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AuthShell } from '@/components/AuthShell';
import { Button, Txt, tap } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { finishLiveSignIn } from '@/services/session';

/** Email verification is required before anyone can use the app (also enforced by the database rules). */
export default function VerifyEmail() {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => { if (!cooldown) return; const t = setTimeout(() => setCooldown(cooldown - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  const check = async () => {
    setBusy(true); setMsg('');
    const { checkVerified } = await import('@/services/auth');
    const ok = await checkVerified();
    setBusy(false);
    if (ok) { tap('success'); await finishLiveSignIn(true); } else { tap('warning'); setMsg('Not verified yet. Tap the link in the email, then try again.'); }
  };

  return (
    <AuthShell kicker="One more step" title={'Check your\ninbox.'}>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 6 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="mail-unread-outline" size={34} color={c.accent} />
        </View>
        <Txt muted center>We sent a verification link to your email. You need to verify it before you can buy plates, message hosts or host events.</Txt>
      </View>
      <Button title="I’ve verified my email" icon="checkmark" loading={busy} onPress={check} />
      <Button kind="secondary" title={cooldown ? `Resend in ${cooldown}s` : 'Resend email'} disabled={cooldown > 0} onPress={async () => {
        const { resendVerification } = await import('@/services/auth');
        await resendVerification().catch(() => undefined);
        setCooldown(60); setMsg('Sent. Check spam if you don’t see it.');
      }} />
      {!!msg && <Txt v="small" muted center>{msg}</Txt>}
      <Pressable onPress={async () => { const { signOut } = await import('@/services/auth'); await signOut(); router.replace('/sign-in'); }} style={{ alignSelf: 'center', padding: 8 }}>
        <Txt v="bodyStrong" color={c.accent}>Use a different account</Txt>
      </Pressable>
    </AuthShell>
  );
}
