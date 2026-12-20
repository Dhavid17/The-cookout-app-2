import React, { useState } from 'react';
import { Pressable } from 'react-native';
import { Link, router } from 'expo-router';
import { AuthShell } from '@/components/AuthShell';
import { Button, Field, Row, Txt, tap } from '@/components/ui';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { LIVE } from '@/services/config';
import { OrLine, SocialButtons } from '@/components/AuthSocial';

export default function SignUp() {
  const { c } = useTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = 'Tell us your name.';
    if (!/^\S+@\S+\.\S+$/.test(email)) e.email = 'That email doesn’t look right.';
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) e.pw = 'Use at least 8 characters with letters and numbers.';
    setErrs(e);
    if (Object.keys(e).length) { tap('warning'); return; }
    setLoading(true);
    if (LIVE) {
      const auth = await import('@/services/auth');
      const r = await auth.signUp(name, email, pw);
      setLoading(false);
      if (!r.ok) { setErrs({ email: r.error }); return; }
      tap('success');
      router.replace('/verify-email');
      return;
    }
    setTimeout(() => {
      const r = useApp.getState().signUp(name, email, pw);
      setLoading(false);
      if (!r.ok) { setErrs({ email: r.error }); return; }
      tap('success');
      router.replace('/verify-email');
    }, 450);
  };

  return (
    <AuthShell kicker="New here" title={'Save me\na plate.'}>
      <SocialButtons />
      <OrLine />
      <Field label="Name" value={name} onChangeText={setName} placeholder="First and last name" autoComplete="name" error={errs.name} />
      <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={errs.email} />
      <Field label="Password" value={pw} onChangeText={setPw} placeholder="At least 8 characters" secureTextEntry autoComplete="new-password" error={errs.pw} hint="8+ characters, letters and numbers" />
      <Button title="Create account" onPress={submit} loading={loading} />
      <Txt v="small" muted center>By creating an account you agree to our <Txt v="small" color={c.accent} onPress={() => router.push('/settings/legal')}>Terms and Privacy Policy</Txt>.</Txt>
      <Row style={{ justifyContent: 'center' }} gap={4}>
        <Txt muted>Already have an account?</Txt>
        <Link href="/sign-in" asChild><Pressable accessibilityRole="button" hitSlop={8}><Txt v="bodyStrong" color={c.accent}>Sign in</Txt></Pressable></Link>
      </Row>
    </AuthShell>
  );
}
