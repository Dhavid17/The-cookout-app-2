/** The host's team for one event: co-hosts who can edit, and door help who can scan tickets. */
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Card, Empty, Field, Header, Pill, Row, Screen, Segmented, Txt } from '@/components/ui';
import { useApp, useEvent, useMe } from '@/store/app';
import { useMore } from '@/store/more';
import type { CohostRole } from '@/data/types';

export default function Team() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = useEvent(id);
  const me = useMe();
  const users = useApp((s) => s.users);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<CohostRole>('door');
  const [busy, setBusy] = useState(false);
  if (!e || !me) return null;
  const isHost = e.hostId === me.id;
  const team = e.cohosts ?? [];

  const add = async () => {
    setBusy(true);
    const ok = await useMore.getState().addCohost(e.id, email, role);
    setBusy(false);
    if (ok) setEmail('');
  };

  return (
    <Screen>
      <Header title="Team" sub={e.title} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 16 }} keyboardShouldPersistTaps="handled">
        {isHost && (
          <Card style={{ gap: 10 }}>
            <Txt v="h3">Add someone</Txt>
            <Txt v="small" muted>They need a Cookout account. Use the email they signed up with.</Txt>
            <Field value={email} onChangeText={setEmail} placeholder="Email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
            <Segmented<CohostRole> value={role} onChange={setRole} options={[{ value: 'door', label: 'Door help', icon: 'qr-code-outline' }, { value: 'manager', label: 'Co-host', icon: 'create-outline' }]} />
            <Txt v="small" muted>{role === 'door' ? 'Can scan tickets and see the guest list. Can’t change the event or see money.' : 'Can edit the event and scan tickets. Payouts stay with you.'}</Txt>
            <Button title="Add to team" icon="person-add-outline" loading={busy} disabled={!/^\S+@\S+\.\S+$/.test(email.trim())} onPress={add} />
          </Card>
        )}

        <View style={{ gap: 8 }}>
          <Txt v="h2">On the team{team.length ? ` · ${team.length}` : ''}</Txt>
          {team.length === 0 ? (
            <Empty icon="people-outline" title="Just you so far" body="Add a friend to help at the door. Everyone scans with their own phone, and it works with no signal." />
          ) : team.map((m) => {
            const u = users.find((x) => x.id === m.uid);
            return (
              <Card key={m.uid} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Avatar name={u?.name ?? m.name ?? 'Helper'} uri={u?.avatarUri} size={44} />
                <View style={{ flex: 1 }}><Txt v="bodyStrong" numberOfLines={1}>{u?.name ?? m.name ?? 'Helper'}</Txt></View>
                <Pill tone={m.role === 'manager' ? 'accent' : 'soft'} label={m.role === 'manager' ? 'Co-host' : 'Door'} />
                {(isHost || m.uid === me.id) && <Button small kind="ghost" title={m.uid === me.id ? 'Leave' : 'Remove'} onPress={() => { void useMore.getState().removeCohost(e.id, m.uid); if (m.uid === me.id) router.back(); }} />}
              </Card>
            );
          })}
        </View>
        <Row><Button style={{ flex: 1 }} kind="ink" title="Open the scanner" icon="qr-code-outline" onPress={() => router.push(`/hosting/scan/${e.id}`)} /></Row>
      </ScrollView>
    </Screen>
  );
}
