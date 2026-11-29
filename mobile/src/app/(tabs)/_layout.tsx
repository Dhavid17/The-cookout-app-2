import React from 'react';
import { Pressable, View, Text } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, palette } from '@/theme/tokens';
import { BrandGradient, tap } from '@/components/ui';
import { useTourTarget } from '@/components/Tour';

type IconName = keyof typeof Ionicons.glyphMap;
const META: Record<string, { label: string; icon: IconName; active: IconName }> = {
  discover: { label: 'Discover', icon: 'compass-outline', active: 'compass' },
  search: { label: 'Search', icon: 'search-outline', active: 'search' },
  tickets: { label: 'Tickets', icon: 'ticket-outline', active: 'ticket' },
  hostboard: { label: 'Host', icon: 'flame-outline', active: 'flame' },
  console: { label: 'Admin', icon: 'shield-checkmark-outline', active: 'shield-checkmark' },
  inbox: { label: 'Inbox', icon: 'chatbubbles-outline', active: 'chatbubbles' },
  me: { label: 'Me', icon: 'person-circle-outline', active: 'person-circle' },
};
const CENTER = ['tickets', 'hostboard', 'console'];

function TabBar({ state, emitter, navigateToTab, center }: BottomTabBarProps & { center: string }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const tourRef = useTourTarget('tabbar');
  const centerRef = useTourTarget('tab-center');
  const meId = useApp((s) => s.meId);
  const unread = useApp((s) => s.threads.filter((t) => t.members.includes(meId ?? '') && t.messages.length && t.messages[t.messages.length - 1].from !== meId && (t.readBy[meId ?? ''] ?? '') < t.messages[t.messages.length - 1].at).length);
  const routes = state.routes.filter((r) => META[r.name] && (!CENTER.includes(r.name) || r.name === center));
  return (
    <View style={{ position: 'absolute', left: 14, right: 14, bottom: Math.max(insets.bottom, 12) + 2 }} pointerEvents="box-none">
      <View ref={tourRef} collapsable={false} style={{ flexDirection: 'row', backgroundColor: c.tabBar, borderRadius: 30, height: 68, alignItems: 'center', paddingHorizontal: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 14 }}>
        {routes.map((r) => {
          const focused = state.routes[state.index]?.key === r.key;
          const m = META[r.name];
          const center = CENTER.includes(r.name);
          const onPress = () => {
            tap();
            const e = emitter.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
            if (!focused && !e.defaultPrevented) navigateToTab(r.key);
          };
          if (center) {
            return (
              <Pressable key={r.key} onPress={onPress} style={{ flex: 1, alignItems: 'center' }} accessibilityRole="tab" accessibilityLabel={m.label} accessibilityState={{ selected: focused }}>
                <View ref={centerRef} collapsable={false} style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', marginTop: -26, borderWidth: 4, borderColor: c.bg, overflow: 'hidden', transform: [{ rotate: focused ? '0deg' : '-8deg' }] }}>
                  <BrandGradient />
                  <Ionicons name={focused ? m.active : m.icon} size={26} color={palette.cream} />
                </View>
                <Text style={{ color: focused ? palette.cream : 'rgba(244,236,223,0.55)', fontFamily: fonts.bodyMedium, fontSize: 10.5, marginTop: 2 }}>{m.label}</Text>
              </Pressable>
            );
          }
          return <TabItem key={r.key} focused={focused} m={m} onPress={onPress} badge={r.name === 'inbox' ? unread : 0} />;
        })}
      </View>
    </View>
  );
}

function TabItem({ focused, m, onPress, badge }: { focused: boolean; m: (typeof META)[string]; onPress: () => void; badge: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: withSpring(focused ? -3 : 0, { damping: 14 }) }, { scale: withSpring(focused ? 1.08 : 1) }] }), [focused]);
  const dot = useAnimatedStyle(() => ({ opacity: withSpring(focused ? 1 : 0), transform: [{ scale: withSpring(focused ? 1 : 0) }] }), [focused]);
  return (
    <Pressable onPress={onPress} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', height: 68 }} accessibilityRole="tab" accessibilityLabel={m.label} accessibilityState={{ selected: focused }}>
      <Animated.View style={[{ alignItems: 'center' }, a]}>
        <Ionicons name={focused ? m.active : m.icon} size={23} color={focused ? palette.mustard : 'rgba(244,236,223,0.6)'} />
        <Text style={{ color: focused ? palette.cream : 'rgba(244,236,223,0.55)', fontFamily: fonts.bodyMedium, fontSize: 10.5, marginTop: 2 }}>{m.label}</Text>
        {badge > 0 && <View style={{ position: 'absolute', top: -3, right: -6, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: palette.ember, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.cream, fontSize: 9.5, fontFamily: fonts.bodySemi }}>{badge}</Text></View>}
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', bottom: 7, width: 4, height: 4, borderRadius: 2, backgroundColor: palette.mustard }, dot]} />
    </Pressable>
  );
}

export default function TabsLayout() {
  const me = useMe();
  const { c } = useTheme();
  if (!me) return <Redirect href="/" />;
  // No way round the email code by opening a link straight into the app.
  if (me.emailVerified === false) return <Redirect href="/verify-email" />;
  const center = me.role === 'admin' ? 'console' : me.role === 'host' ? 'hostboard' : 'tickets';
  return (
    <Tabs tabBar={(p) => <TabBar {...p} center={center} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, animation: 'shift' }}>
      <Tabs.Screen name="discover" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="tickets" options={{ href: center === 'tickets' ? undefined : null }} />
      <Tabs.Screen name="hostboard" options={{ href: center === 'hostboard' ? undefined : null }} />
      <Tabs.Screen name="console" options={{ href: center === 'console' ? undefined : null }} />
      <Tabs.Screen name="inbox" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}
