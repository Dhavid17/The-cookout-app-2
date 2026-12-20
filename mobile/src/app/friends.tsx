/** Friends on Cookout: requests, your list, and whether friends can see where you're going. */
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Avatar, Button, Card, Empty, Field, Header, IconBtn, Row, Screen, ToggleRow, Txt } from '@/components/ui';
import { useApp, useMe } from '@/store/app';
import { useMore } from '@/store/more';

export default function Friends() {
  const me = useMe();
  const users = useApp((s) => s.users);
  const friends = useMore((s) => s.friends);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  if (!me) return null;
  const mine = friends.filter((f) => f.members.includes(me.id));
  const other = (f: (typeof mine)[number]) => users.find((u) => u.id === f.members.find((m) => m !== me.id));
  const incoming = mine.filter((f) => f.status === 'pending' && f.to === me.id);
  const sent = mine.filter((f) => f.status === 'pending' && f.from === me.id);
  const accepted = mine.filter((f) => f.status === 'accepted');

  const add = async () => {
    setBusy(true);
    const r = await useMore.getState().addFriend({ email });
    setBusy(false);
    if (r) setEmail('');
  };

  return (
    <Screen>
      <Header title="Friends" sub="See who’s going and bring your people" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: 10 }}>
          <Txt v="h3">Add a friend</Txt>
          <Field value={email} onChangeText={setEmail} placeholder="Their email address" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          <Button title="Send request" icon="person-add-outline" loading={busy} disabled={!/^\S+@\S+\.\S+$/.test(email.trim())} onPress={add} />
        </Card>

        {incoming.length > 0 && (
          <View style={{ gap: 8 }}>
            <Txt v="h2">Requests</Txt>
            {incoming.map((f) => {
              const u = other(f);
              return (
                <Card key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Avatar name={u?.name ?? 'Cookout member'} uri={u?.avatarUri} size={44} />
                  <Txt v="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>{u?.name ?? 'Cookout member'}</Txt>
                  <IconBtn name="close" label={`Decline ${u?.name ?? ''}`} onPress={() => useMore.getState().respondFriend(u?.id ?? f.from, false)} />
                  <Button small title="Accept" onPress={() => useMore.getState().respondFriend(u?.id ?? f.from, true)} />
                </Card>
              );
            })}
          </View>
        )}

        <View style={{ gap: 8 }}>
          <Txt v="h2">Your friends{accepted.length ? ` · ${accepted.length}` : ''}</Txt>
          {accepted.length === 0 ? (
            <Empty icon="people-outline" title="No friends yet" body="Add people by email. You’ll see when they’re going somewhere, and you can invite them to events." />
          ) : accepted.map((f) => {
            const u = other(f);
            return (
              <Card key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Avatar name={u?.name ?? 'Cookout member'} uri={u?.avatarUri} size={44} />
                <View style={{ flex: 1 }}><Txt v="bodyStrong" numberOfLines={1}>{u?.name ?? 'Cookout member'}</Txt>{!!u?.area && <Txt v="small" muted numberOfLines={1}>{u.area}</Txt>}</View>
                <IconBtn name="chatbubble-outline" label={`Message ${u?.name ?? ''}`} onPress={() => u && router.push(`/chat/${useApp.getState().openThread(u.id)}`)} />
                <IconBtn name="person-remove-outline" label={`Remove ${u?.name ?? ''}`} onPress={() => u && useMore.getState().removeFriend(u.id)} />
              </Card>
            );
          })}
          {sent.length > 0 && <Txt v="small" muted>Waiting on {sent.length} {sent.length === 1 ? 'request' : 'requests'} you sent.</Txt>}
        </View>

        <Card>
          <ToggleRow icon="eye-outline" title="Show friends where I’m going" sub="Friends see events you have a plate, ticket or RSVP for. Private events are never shown." value={me.showGoing !== false} onChange={(v) => useMore.getState().setShowGoing(v)} />
        </Card>
        <Row />
      </ScrollView>
    </Screen>
  );
}
