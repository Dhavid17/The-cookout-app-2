import React, { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AuthShell } from '@/components/AuthShell';
import { Button, Row, Txt, tap } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { useApp, useMe } from '@/store/app';
import { LIVE } from '@/services/config';
import { finishLiveSignIn } from '@/services/session';

/**
 * Every new account confirms its email with a 6-digit code before it can use the app.
 * Live: the code is emailed by the server (hashed, 10-minute expiry, 5 tries); the database rules and every
 * function also refuse unverified accounts. Demo builds have no mail server, so the code arrives as a notification.
 */
export default function VerifyEmail() {
  const { c } = useTheme();
  const me = useMe();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [linkSent, setLinkSent] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const email = me?.email ?? '';

  useEffect(() => { if (!cooldown) return; const t = setTimeout(() => setCooldown(cooldown - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  const send = async (first = false) => {
    setMsg(null);
    if (!LIVE) {
      const k = useApp.getState().sendDemoCode();
      setDemoCode(k); setCooldown(30);
      if (!first) setMsg({ text: 'New code sent.' });
      return;
    }
    try {
      const { sendCode } = await import('@/services/auth');
      const r = await sendCode();
      if (r.alreadyVerified) { await finishLiveSignIn(true); return; }
      setCooldown(60);
      if (!first) setMsg({ text: 'New code sent. Check spam if you don’t see it.' });
    } catch (e) {
      const { friendlyError } = await import('@/services/remote');
      setCooldown(first ? 0 : 30);
      if (!first) setMsg({ text: friendlyError(e), bad: true });
    }
  };
  // Live sign-up already sent one; demo sends the first code when the screen opens.
  useEffect(() => { if (!LIVE) void send(true); else setCooldown(60); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setBusy(true); setMsg(null);
    if (!LIVE) {
      const r = useApp.getState().verifyDemoCode(value);
      setBusy(false);
      if (!r.ok) { tap('warning'); setMsg({ text: r.error, bad: true }); setCode(''); return; }
      tap('success'); router.replace('/');
      return;
    }
    const { confirmCode } = await import('@/services/auth');
    const r = await confirmCode(value);
    setBusy(false);
    if (!r.ok) { tap('warning'); setMsg({ text: r.error, bad: true }); setCode(''); return; }
    tap('success');
    await finishLiveSignIn(true);
  };

  const leave = async () => {
    if (LIVE) { const { signOut } = await import('@/services/auth'); await signOut(); }
    useApp.getState().signOut();
    router.replace('/sign-in');
  };

  return (
    <AuthShell kicker="Verify your email" title={'Check your\ninbox.'}>
      <Txt muted>We sent a 6-digit code to <Txt v="bodyStrong">{email || 'your email'}</Txt>. Enter it below — it expires in 10 minutes.</Txt>

      {!LIVE && demoCode && (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: c.surfaceAlt }}>
          <Ionicons name="flask-outline" size={18} color={c.accent} />
          <Txt v="small" style={{ flex: 1 }}>Test build: there’s no real email here, so your code is <Txt v="bodyStrong">{demoCode}</Txt> (also sent as a notification).</Txt>
        </View>
      )}

      <Pressable onPress={() => input.current?.focus()} accessibilityRole="none" accessibilityLabel="Verification code">
        <Row gap={8} style={{ justifyContent: 'space-between' }}>
          {Array.from({ length: 6 }).map((_, i) => {
            const filled = code[i];
            const active = i === Math.min(code.length, 5);
            return (
              <View key={i} style={{ flex: 1, height: 58, borderRadius: 14, borderWidth: 2, borderColor: msg?.bad ? c.danger : active ? c.accent : c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Txt style={{ fontFamily: fonts.display, fontSize: 30, color: c.ink }}>{filled ?? ''}</Txt>
              </View>
            );
          })}
        </Row>
      </Pressable>
      <TextInput
        ref={input}
        value={code}
        onChangeText={(t) => { const v = t.replace(/\D/g, '').slice(0, 6); setCode(v); setMsg(null); if (v.length === 6) void submit(v); }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={6}
        autoFocus
        style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
        accessibilityLabel="6-digit verification code"
      />
      {!!msg && <Txt v="small" color={msg.bad ? c.danger : c.muted} center>{msg.text}</Txt>}

      <Button title="Verify email" icon="checkmark" loading={busy} disabled={code.length !== 6} onPress={() => submit()} />
      <Button kind="secondary" title={cooldown ? `Send a new code in ${cooldown}s` : 'Send a new code'} disabled={cooldown > 0} onPress={() => send()} />
      {LIVE && (
        <Pressable accessibilityRole="button" disabled={linkSent} onPress={async () => {
          const { resendVerification } = await import('@/services/auth');
          await resendVerification().catch(() => undefined);
          setLinkSent(true); setMsg({ text: 'We emailed you a link instead. Tap it, then come back and sign in.' });
        }} style={{ alignSelf: 'center', padding: 6 }}>
          <Txt v="small" color={c.muted}>{linkSent ? 'Link sent' : 'No code? Email me a link instead'}</Txt>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" onPress={leave} style={{ alignSelf: 'center', padding: 8 }}>
        <Txt v="bodyStrong" color={c.accent}>Use a different account</Txt>
      </Pressable>
    </AuthShell>
  );
}
