import { useT } from '@/lib/i18n';
import React from 'react';
import { Platform, Pressable, View, Text } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { tap } from '@/components/ui';
import { useTourTarget } from '@/components/Tour';

type IconName = keyof typeof Ionicons.glyphMap;
/** Discover · Tickets (Host / Admin for those accounts) · Inbox · You. Search lives on Discover's search button. */
const META: Record<string, { label: string; icon: IconName; active: IconName }> = {
  discover: { label: 'Discover', icon: 'compass-outline', active: 'compass' },
  tickets: { label: 'Tickets', icon: 'ticket-outline', active: 'ticket' },
  hostboard: { label: 'Host', icon: 'flame-outline', active: 'flame' },
  console: { label: 'Admin', icon: 'shield-checkmark-outline', active: 'shield-checkmark' },
  inbox: { label: 'Inbox', icon: 'chatbox-outline', active: 'chatbox' },
  me: { label: 'You', icon: 'person-outline', active: 'person' },
};
const CENTER = ['tickets', 'hostboard', 'console'];

function TabBar({ state, emitter, navigateToTab, center }: BottomTabBarProps & { center: string }) {
  const { c, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const tourRef = useTourTarget('tabbar');
  const centerRef = useTourTarget('tab-center');
  const meId = useApp((s) => s.meId);
  const unread = useApp((s) => s.threads.filter((t) => t.members.includes(meId ?? '') && t.messages.length && t.messages[t.messages.length - 1].from !== meId && (t.readBy[meId ?? ''] ?? '') < t.messages[t.messages.length - 1].at).length);
  const routes = state.routes.filter((r) => META[r.name] && (!CENTER.includes(r.name) || r.name === center));
  const ios = Platform.OS === 'ios';
  return (
    <View pointerEvents="box-none" style={ios
      ? { position: 'absolute', left: 16, right: 16, bottom: Math.max(insets.bottom, 12) }
      : { position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      <View ref={tourRef} collapsable={false} style={[
        { flexDirection: 'row', backgroundColor: isDark ? c.surface : c.tabBar, alignItems: 'center' },
        ios
          ? { borderRadius: 34, height: 72, paddingHorizontal: 6, borderWidth: isDark ? 1 : 0, borderColor: c.line, shadowColor: '#000', shadowOpacity: isDark ? 0.4 : 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } }
          : { height: 80 + insets.bottom, paddingBottom: insets.bottom, borderTopWidth: 1, borderTopColor: c.line, elevation: 0 },
      ]}>
        {routes.map((r) => {
          const focused = state.routes[state.index]?.key === r.key;
          const m = META[r.name];
          const onPress = () => {
            tap();
            const e = emitter.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
            if (!focused && !e.defaultPrevented) navigateToTab(r.key);
          };
          return (
            <View key={r.key} style={{ flex: 1 }} ref={CENTER.includes(r.name) ? centerRef : undefined} collapsable={false}>
              <TabItem focused={focused} m={m} onPress={onPress} badge={r.name === 'inbox' ? unread : 0} pill={!ios} />
            </View>
          );
        })}
      </View>
    </View>
  );
}

function TabItem({ focused, m, onPress, badge, pill }: { focused: boolean; m: (typeof META)[string]; onPress: () => void; badge: number; pill: boolean }) {
  const { c, isDark } = useTheme();
  const on = isDark ? c.accentEnd : '#A51C55';
  const t = useT();
  const tint = isDark ? 'rgba(255,79,147,0.18)' : '#FCE4EE';
  const a = useAnimatedStyle(() => ({ transform: [{ scale: withSpring(focused ? 1.04 : 1, { damping: 14 }) }] }), [focused]);
  return (
    <Pressable onPress={onPress} style={{ alignItems: 'center', justifyContent: 'center', height: pill ? 80 : 72 }} accessibilityRole="tab" accessibilityLabel={badge ? `${t(m.label)}, ${badge} unread` : t(m.label)} accessibilityState={{ selected: focused }}>
      <Animated.View style={[{ alignItems: 'center' }, a]}>
        <View style={{ width: pill ? 64 : 52, height: pill ? 34 : 30, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? tint : 'transparent' }}>
          <Ionicons name={focused ? m.active : m.icon} size={23} color={focused ? on : c.muted} />
        </View>
        <Text style={{ color: focused ? on : c.muted, fontFamily: focused ? fonts.bodyBold : fonts.bodyMedium, fontSize: 12, marginTop: 4 }}>{t(m.label)}</Text>
        {badge > 0 && <View style={{ position: 'absolute', top: -2, right: pill ? 6 : -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Text style={{ color: c.accentInk, fontSize: 10.5, fontFamily: fonts.bodySemi }}>{badge}</Text></View>}
      </Animated.View>
    </Pressable>
  );
}

export default function TabsLayout() {
  const me = useMe();
  const { c } = useTheme();
  // Go straight to sign-in (not back to the start screen, which would send us here again).
  if (!me) return <Redirect href="/sign-in" />;
  // No way round the email code by opening a link straight into the app.
  if (me.emailVerified === false) return <Redirect href="/verify-email" />;
  const center = me.role === 'admin' ? 'console' : me.role === 'host' ? 'hostboard' : 'tickets';
  return (
    <Tabs tabBar={(p) => <TabBar {...p} center={center} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, animation: 'shift' }}>
      <Tabs.Screen name="discover" />
      <Tabs.Screen name="tickets" options={{ href: center === 'tickets' ? undefined : null }} />
      <Tabs.Screen name="hostboard" options={{ href: center === 'hostboard' ? undefined : null }} />
      <Tabs.Screen name="console" options={{ href: center === 'console' ? undefined : null }} />
      <Tabs.Screen name="inbox" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}
