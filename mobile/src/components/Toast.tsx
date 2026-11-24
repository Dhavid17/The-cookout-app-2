import React, { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Txt } from '@/components/ui';
import { useApp } from '@/store/app';
import { palette } from '@/theme/tokens';

/** One-line message at the top of the screen: server errors and confirmations. */
export function Toast() {
  const toast = useApp((s) => s.toast);
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState(toast);
  useEffect(() => {
    if (!toast) return;
    setShown(toast);
    const t = setTimeout(() => setShown(null), toast.kind === 'error' ? 4500 : 2800);
    return () => clearTimeout(t);
  }, [toast]);
  if (!shown) return null;
  const err = shown.kind === 'error';
  return (
    <Animated.View key={shown.at} entering={FadeInUp.springify().damping(18)} exiting={FadeOutUp} pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, zIndex: 1000 }}>
      <Pressable
        onPress={() => setShown(null)}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: err ? palette.charcoal : palette.collard, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 16, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 }}
      >
        <Ionicons name={err ? 'alert-circle' : 'checkmark-circle'} size={20} color={err ? palette.ember : palette.cream} />
        <Txt style={{ flex: 1 }} color={palette.cream}>{shown.text}</Txt>
      </Pressable>
    </Animated.View>
  );
}
