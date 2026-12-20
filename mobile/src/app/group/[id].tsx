/** A group order: friends each pay for their own plates and pick up together. */
import React, { useEffect, useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Card, Empty, Header, Pill, Row, Screen, Txt } from '@/components/ui';
import { useApp, useEvent } from '@/store/app';
import { useMore } from '@/store/more';
import { dayLabel } from '@/lib/format';

export default function GroupOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const meId = useApp((s) => s.meId);
  const users = useApp((s) => s.users);
  const g = useMore((s) => s.groups.find((x) => x.id === id));
  const e = useEvent(g?.eventId);
  const [joining, setJoining] = useState(false);
  const member = !!g && !!meId && g.members.includes(meId);

  // Opening someone's group link joins you.
  useEffect(() => {
    if (!id || member || joining) return;
    setJoining(true);
    void useMore.getState().joinGroup(id).finally(() => setJoining(false));
  }, [id, member]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!g || !e) return (
    <Screen><Header title="Group order" />
      <Empty icon="people-outline" title={joining ? 'Joining…' : 'Group not found'} body={joining ? '' : 'The link may be old, or the group was closed.'} />
    </Screen>
  );
  const paidCount = Object.values(g.paid).reduce((a, n) => a + n, 0);
  const invite = () => Share.share({ message: `Join my group order for ${e.title}. We each pay for our own plates and pick up together: thecookout://group/${g.id}  (group code ${g.id})` });

  return (
    <Screen>
      <Header title={g.name} sub={`${e.title} · ${dayLabel(e.start)}`} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 14 }}>
        <Card tone="alt" style={{ gap: 6 }}>
          <Txt v="h3">{g.members.length} {g.members.length === 1 ? 'person' : 'people'} · {paidCount} {paidCount === 1 ? 'plate' : 'plates'} paid</Txt>
          <Txt v="small" muted>Everyone pays with their own card. One of you can show all the QR codes at pickup.</Txt>
        </Card>
        {g.members.map((m) => {
          const u = users.find((x) => x.id === m);
          const n = g.paid[m] ?? 0;
          return (
            <Card key={m} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={u?.name ?? 'Member'} uri={u?.avatarUri} size={40} />
              <Txt v="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>{m === meId ? 'You' : u?.name ?? 'Member'}{m === g.ownerId ? ' · started it' : ''}</Txt>
              <Pill tone={n ? 'green' : 'soft'} label={n ? `${n} paid` : 'Not yet'} />
            </Card>
          );
        })}
        <Row gap={10}>
          <Button style={{ flex: 1 }} kind="secondary" title="Invite" icon="share-outline" onPress={invite} />
          <Button style={{ flex: 1 }} title={(g.paid[meId ?? ''] ?? 0) ? 'Add more plates' : 'Get my plates'} icon="restaurant-outline" onPress={() => router.push({ pathname: '/checkout/[id]', params: { id: e.id, group: g.id } })} />
        </Row>
        {member && meId !== g.ownerId && <Button small kind="ghost" title="Leave group" onPress={async () => { await useMore.getState().leaveGroup(g.id); router.back(); }} />}
        <View />
      </ScrollView>
    </Screen>
  );
}
