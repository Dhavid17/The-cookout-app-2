import React, { useEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Empty, Header, PressableScale, Row, Screen, Txt } from '@/components/ui';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { relTime } from '@/lib/format';
import type { NotifType } from '@/data/types';

const ICON: Record<NotifType, keyof typeof Ionicons.glyphMap> = {
  message: 'chatbubble', eventChange: 'time', reminder: 'alarm', order: 'receipt', nearby: 'location', request: 'hand-left', review: 'star', system: 'flame', admin: 'shield-checkmark', follow: 'heart', waitlist: 'notifications', volunteer: 'hand-right', booking: 'briefcase',
};

export default function Notifications() {
  const { c } = useTheme();
  const list = useApp((s) => s.notifications.filter((n) => n.userId === s.meId));
  const unread = list.filter((n) => !n.read).length;
  useEffect(() => () => useApp.getState().markNotifRead(), []);
  return (
    <Screen>
      <Header title="Notifications" sub={unread ? `${unread} new` : 'All caught up'} right={unread ? <Pressable accessibilityRole="button" onPress={() => useApp.getState().markNotifRead()} hitSlop={8}><Txt v="bodyStrong" color={c.accent}>Mark read</Txt></Pressable> : null} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 10, paddingBottom: 40 }}>
        {list.length === 0 ? <Empty icon="notifications-outline" title="Quiet for now" body="Messages, event changes and new cookouts nearby will show up here." /> : list.map((n, i) => (
          <Animated.View key={n.id} entering={FadeInDown.delay(i * 40)}>
            <PressableScale scaleTo={0.98} onPress={() => { useApp.getState().markNotifRead(n.id); if (n.href) router.push(n.href as never); }}
              style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 18, backgroundColor: n.read ? 'transparent' : c.surface, borderWidth: 1, borderColor: n.read ? 'transparent' : c.line }}>
              <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: n.read ? c.surfaceAlt : c.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={ICON[n.type]} size={18} color={n.read ? c.ink : '#FFF9F0'} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Row style={{ justifyContent: 'space-between' }}><Txt v="h3" style={{ flex: 1 }} numberOfLines={1}>{n.title}</Txt><Txt v="small" muted>{relTime(n.at)}</Txt></Row>
                <Txt v="small" muted>{n.body}</Txt>
              </View>
            </PressableScale>
          </Animated.View>
        ))}
      </ScrollView>
    </Screen>
  );
}
