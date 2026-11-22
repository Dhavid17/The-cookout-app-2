import React from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Button, Row, Txt, tap } from './ui';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { LIVE } from '@/services/config';

export function SocialButtons() {
  const { c } = useTheme();
  // Live builds: Google/Apple appear once their OAuth client IDs are configured (see README).
  if (LIVE) return null;
  const go = (p: 'google' | 'apple') => {
    const r = useApp.getState().signInWithProvider(p);
    if (r.ok) { tap('success'); router.replace('/'); }
  };
  return (
    <View style={{ gap: 10 }}>
      <Button kind="secondary" title="Continue with Google" icon="logo-google" onPress={() => go('google')} />
      {Platform.OS === 'ios' && (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={c.bg === '#110D0A' ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={27}
          style={{ height: 54 }}
          onPress={() => go('apple')}
        />
      )}
    </View>
  );
}

export function OrLine() {
  const { c } = useTheme();
  if (LIVE) return null;
  return (
    <Row gap={12} style={{ marginVertical: 4 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
      <Txt v="small" muted>or with email</Txt>
      <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
    </Row>
  );
}

