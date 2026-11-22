import React from 'react';
import { ScrollView, View } from 'react-native';
import { Avatar, Button, Empty, Header, Row, Screen, Txt } from '@/components/ui';
import { useApp, useMe } from '@/store/app';

export default function Blocked() {
  const me = useMe()!;
  const users = useApp((s) => s.users.filter((u) => me.blocked.includes(u.id)));
  return (
    <Screen>
      <Header title="Blocked people" />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
        <Txt muted>Blocked people can’t message you and their events won’t show up for you.</Txt>
        {users.length === 0 ? <Empty icon="happy-outline" title="Nobody blocked" body="Block someone from their profile or a chat." /> : users.map((u) => (
          <Row key={u.id} gap={12} style={{ paddingVertical: 8 }}>
            <Avatar name={u.name} uri={u.avatarUri} size={44} />
            <View style={{ flex: 1 }}><Txt v="h3">{u.name}</Txt><Txt v="small" muted>{u.area}</Txt></View>
            <Button small kind="secondary" title="Unblock" onPress={() => useApp.getState().toggleBlock(u.id)} />
          </Row>
        ))}
      </ScrollView>
    </Screen>
  );
}
