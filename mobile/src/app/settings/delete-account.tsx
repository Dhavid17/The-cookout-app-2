import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Field, Header, Row, Screen, Txt } from '@/components/ui';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { LIVE } from '@/services/config';

export default function DeleteAccount() {
  const { c } = useTheme();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const items = ['Your profile, photo and interests', 'Your tickets and RSVP history', 'Your messages and reviews', 'Events you host (upcoming ones are cancelled and refunded)'];
  return (
    <Screen>
      <Header title="Delete account" />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="warning-outline" size={30} color={c.danger} /></View>
        <Txt v="h1">This can’t be undone.</Txt>
        <Txt muted>Deleting your account permanently removes:</Txt>
        {items.map((i) => <Row key={i} gap={10}><Ionicons name="close-circle" size={18} color={c.danger} /><Txt style={{ flex: 1 }}>{i}</Txt></Row>)}
        <Field label='Type "DELETE" to confirm' value={confirm} onChangeText={setConfirm} autoCapitalize="characters" />
        {!!err && <Txt color={c.danger}>{err}</Txt>}
        <Button kind="danger" title="Delete my account" loading={busy} disabled={confirm.trim() !== 'DELETE'} onPress={async () => {
          if (LIVE) {
            setBusy(true); setErr('');
            try {
              const { api } = await import('@/services/api');
              await api.deleteAccount({ confirm: 'DELETE' });
              await (await import('@/services/auth')).signOut();
            } catch (e) {
              setBusy(false);
              setErr((e as { code?: string }).code === 'functions/unauthenticated' ? 'For your safety, sign out and back in, then delete within 5 minutes.' : 'We couldn’t delete your account. Try again or contact support.');
              return;
            }
          }
          useApp.getState().deleteAccount(); router.replace('/');
        }} />
      </ScrollView>
    </Screen>
  );
}
