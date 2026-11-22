import React from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Avatar, Empty, IconBtn, PressableScale, Row, Screen, Txt } from '@/components/ui';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { relTime } from '@/lib/format';

export default function Inbox() {
  const { c } = useTheme();
  const meId = useApp((s) => s.meId)!;
  const threads = useApp((s) => s.threads.filter((t) => t.members.includes(meId) && t.messages.length > 0));
  const users = useApp((s) => s.users);
  const blocked = users.find((u) => u.id === meId)?.blocked ?? [];
  const unreadN = useApp((s) => s.notifications.filter((n) => n.userId === meId && !n.read).length);
  const sorted = [...threads].sort((a, b) => +new Date(b.messages[b.messages.length - 1].at) - +new Date(a.messages[a.messages.length - 1].at));
  return (
    <Screen>
      <Row style={{ paddingHorizontal: 20, paddingTop: 12, justifyContent: 'space-between' }}>
        <Txt v="display">Inbox</Txt>
        <IconBtn name="notifications-outline" label="Notifications" onPress={() => router.push('/notifications')} badge={unreadN} />
      </Row>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 130, gap: 4 }}>
        {sorted.length === 0 ? (
          <Empty icon="chatbubbles-outline" title="No messages yet" body="Message a host from any event page — ask about the menu, parking or saving you a plate." />
        ) : sorted.map((t, i) => {
          const otherId = t.members.find((m) => m !== meId)!;
          const other = users.find((u) => u.id === otherId);
          const last = t.messages[t.messages.length - 1];
          const unread = last.from !== meId && (t.readBy[meId] ?? '') < last.at;
          const isBlocked = blocked.includes(otherId);
          return (
            <Animated.View key={t.id} entering={FadeInDown.delay(i * 50)}>
              <PressableScale scaleTo={0.98} onPress={() => router.push(`/chat/${t.id}`)} style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 12, opacity: isBlocked ? 0.5 : 1 }}>
                <Avatar name={other?.name ?? 'Deleted user'} uri={other?.avatarUri} size={54} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt v="h3" numberOfLines={1} style={{ flex: 1 }}>{other?.groupName ?? other?.name ?? 'Deleted user'}</Txt>
                    <Txt v="small" color={unread ? c.accent : c.muted}>{relTime(last.at)}</Txt>
                  </Row>
                  <Row gap={8}>
                    <Txt v={unread ? 'bodyStrong' : 'small'} muted={!unread} numberOfLines={1} style={{ flex: 1 }}>{isBlocked ? 'Blocked' : `${last.from === meId ? 'You: ' : ''}${last.text}`}</Txt>
                    {unread && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent }} />}
                  </Row>
                </View>
              </PressableScale>
            </Animated.View>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
