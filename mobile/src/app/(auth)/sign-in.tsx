import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, Link } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AuthShell } from '@/components/AuthShell';
import { OrLine, SocialButtons } from '@/components/AuthSocial';
import { Button, Chip, Field, Row, Txt, tap } from '@/components/ui';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { LIVE, SHOW_DEMO_TOOLS } from '@/services/config';
import { finishLiveSignIn } from '@/services/session';

const DEMO = [
  { label: 'Guest', email: 'guest@cookout.app', icon: 'person-outline' as const },
  { label: 'Host', email: 'host@cookout.app', icon: 'flame-outline' as const },
  { label: 'Pro (planner)', email: 'pro@cookout.app', icon: 'briefcase-outline' as const },
  { label: 'Admin', email: 'admin@cookout.app', icon: 'shield-checkmark-outline' as const },
];

export default function SignIn() {
  const { c } = useTheme();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!email || !pw) { setErr('Enter your email and password.'); return; }
    setLoading(true);
    if (LIVE) {
      const auth = await import('@/services/auth');
      const r = await auth.signIn(email, pw);
      setLoading(false);
      if (!r.ok) { setErr(r.error); tap('warning'); return; }
      tap('success');
      await finishLiveSignIn(r.verified);
      return;
    }
    setTimeout(() => {
      const r = useApp.getState().signIn(email, pw);
      setLoading(false);
      if (!r.ok) { setErr(r.error); tap('warning'); return; }
      tap('success');
      router.replace('/');
    }, 450);
  };

  return (
    <AuthShell kicker="Welcome back" title={'Pull up\na chair.'}>
      <SocialButtons />
      <OrLine />
      <Field label="Email" value={email} onChangeText={(t) => { setEmail(t); setErr(''); }} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      <Field
        label="Password" value={pw} onChangeText={(t) => { setPw(t); setErr(''); }} placeholder="Your password" secureTextEntry={!show} autoComplete="password" textContentType="password" error={err}
        right={<Pressable onPress={() => setShow(!show)} hitSlop={10} accessibilityLabel={show ? 'Hide password' : 'Show password'}><Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={c.muted} /></Pressable>}
        onSubmitEditing={submit}
      />
      <Link href="/forgot" asChild><Pressable accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'flex-end' }}><Txt v="bodyStrong" color={c.accent}>Forgot password?</Txt></Pressable></Link>
      <Button title="Sign in" onPress={submit} loading={loading} />
      <Row style={{ justifyContent: 'center' }} gap={4}>
        <Txt muted>New here?</Txt>
        <Link href="/sign-up" asChild><Pressable accessibilityRole="button" hitSlop={8}><Txt v="bodyStrong" color={c.accent}>Create an account</Txt></Pressable></Link>
      </Row>
      {SHOW_DEMO_TOOLS && <View style={{ marginTop: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, gap: 10 }}>
        <Txt v="label" muted>Demo accounts · password “cookout”</Txt>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {DEMO.map((d) => <Chip key={d.label} label={d.label} icon={d.icon} active={email === d.email} onPress={() => { setEmail(d.email); setPw('cookout'); setErr(''); }} />)}
        </Row>
      </View>}
    </AuthShell>
  );
}
