import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, Field, PressableScale, Row, Txt, tap } from './ui';
import { Sheet } from './Sheet';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { LIVE } from '@/services/config';

const GOOGLE_READY = !LIVE || Platform.OS === 'web' || !!process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const APPLE_READY = Platform.OS === 'ios' && !LIVE;

/** Accounts offered by the Google-style picker in test builds (no real Google account is touched). */
const DEMO_GOOGLE = [{ name: 'Jordan Ellis', email: 'jordan.ellis@gmail.com' }];

export function SocialButtons() {
  const { c, isDark } = useTheme();
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState(false);
  const [err, setErr] = useState('');
  if (!GOOGLE_READY && !APPLE_READY) return null;

  const google = async () => {
    setErr('');
    if (!LIVE) { setPicker(true); return; }
    setBusy(true);
    const auth = await import('@/services/auth');
    const r = await auth.signInWithGoogle();
    if (!r.ok) { setBusy(false); if (!r.cancelled) { setErr(r.error); tap('warning'); } return; }
    tap('success');
    const { finishLiveSignIn } = await import('@/services/session');
    await finishLiveSignIn(true);
    setBusy(false);
  };

  const demoPick = (account: { name: string; email: string }) => {
    const r = useApp.getState().signInWithProvider('google', account);
    if (!r.ok) return r.error;
    setPicker(false); tap('success'); router.replace('/');
    return '';
  };

  return (
    <View style={{ gap: 10 }}>
      {GOOGLE_READY && <Button kind="secondary" title="Continue with Google" icon="logo-google" loading={busy} onPress={google} />}
      {APPLE_READY && (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={isDark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={27}
          style={{ height: 54 }}
          onPress={() => { const r = useApp.getState().signInWithProvider('apple'); if (r.ok) { tap('success'); router.replace('/'); } }}
        />
      )}
      {!!err && <Txt v="small" color={c.danger} center>{err}</Txt>}
      {!LIVE && <GooglePicker visible={picker} onClose={() => setPicker(false)} onPick={demoPick} />}
    </View>
  );
}

/** Test builds: looks and behaves like Google's account chooser, so the flow can be tried without a real account. */
function GooglePicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (a: { name: string; email: string }) => string }) {
  const { c } = useTheme();
  const [other, setOther] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [err, setErr] = useState('');
  const close = () => { setOther(false); setErr(''); onClose(); };
  const submit = () => {
    if (!name.trim()) { setErr('Enter your name.'); return; }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErr('Enter a valid email address.'); return; }
    const e = onPick({ name, email });
    if (e) setErr(e); else { setOther(false); setName(''); setEmail(''); }
  };
  return (
    <Sheet visible={visible} onClose={close} title="Choose an account" sub="to continue to The Cookout">
      {!other ? (
        <View style={{ gap: 8 }}>
          {DEMO_GOOGLE.map((a) => (
            <PressableScale key={a.email} onPress={() => onPick(a)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`Continue as ${a.name}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, backgroundColor: c.surface }}>
              <Avatar name={a.name} size={38} />
              <View style={{ flex: 1 }}>
                <Txt v="bodyStrong">{a.name}</Txt>
                <Txt v="small" muted>{a.email}</Txt>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.muted} />
            </PressableScale>
          ))}
          <PressableScale onPress={() => setOther(true)} scaleTo={0.98} accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, backgroundColor: c.surface }}>
            <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceAlt }}>
              <Ionicons name="person-add-outline" size={18} color={c.ink} />
            </View>
            <Txt v="bodyStrong">Use another account</Txt>
          </PressableScale>
          <Txt v="small" muted>Test build: no real Google account is used. In the live app this opens Google’s own account picker.</Txt>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Field label="Name" value={name} onChangeText={(t) => { setName(t); setErr(''); }} placeholder="Your name" autoComplete="name" />
          <Field label="Google email" value={email} onChangeText={(t) => { setEmail(t); setErr(''); }} placeholder="you@gmail.com" keyboardType="email-address" autoCapitalize="none" error={err} onSubmitEditing={submit} />
          <Row gap={10}>
            <Button kind="secondary" title="Back" onPress={() => { setOther(false); setErr(''); }} style={{ flex: 1 }} />
            <Button title="Continue" onPress={submit} style={{ flex: 1 }} />
          </Row>
        </View>
      )}
    </Sheet>
  );
}

export function OrLine() {
  const { c } = useTheme();
  if (!GOOGLE_READY && !APPLE_READY) return null;
  return (
    <Row gap={12} style={{ marginVertical: 4 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
      <Txt v="small" muted>or with email</Txt>
      <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
    </Row>
  );
}
