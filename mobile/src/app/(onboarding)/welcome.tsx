import React, { useEffect } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withSpring, withSequence, withTiming } from 'react-native-reanimated';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Txt } from '@/components/ui';
import { EmberField } from '@/components/motion';
import { FlyerArt } from '@/components/Flyer';
import { useMe } from '@/store/app';
import { palette } from '@/theme/tokens';

export default function Welcome() {
  const me = useMe();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const s = useSharedValue(0);
  const r = useSharedValue(-30);
  useEffect(() => {
    s.value = withDelay(200, withSpring(1, { damping: 9, stiffness: 120 }));
    r.value = withDelay(200, withSequence(withSpring(8, { damping: 6 }), withTiming(-4, { duration: 400 })));
  }, [r, s]);
  const badge = useAnimatedStyle(() => ({ transform: [{ perspective: 800 }, { scale: s.value }, { rotate: `${r.value}deg` }, { rotateY: `${(1 - s.value) * 90}deg` }] }));
  const first = me?.name.split(' ')[0] ?? 'friend';
  return (
    <View style={{ flex: 1, backgroundColor: palette.ember }}>
      <FlyerArt motif="sun" bg={palette.ember} ink={palette.cream} accent={palette.mustard} w={width} h={height} />
      <EmberField count={26} color={palette.cream} />
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28, gap: 18 }}>
        <Animated.View style={[{ width: 150, height: 150, borderRadius: 75, backgroundColor: palette.charcoal, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: palette.cream }, badge]}>
          <Ionicons name="checkmark" size={72} color={palette.mustard} />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(500)} style={{ alignItems: 'center', gap: 10 }}>
          <Txt v="hero" color={palette.cream} center>You’re in,{'\n'}{first}.</Txt>
          <Txt color={palette.cream} center style={{ opacity: 0.9, maxWidth: 300 }}>Your feed is ready. Want a 30-second tour of where everything lives?</Txt>
        </Animated.View>
      </View>
      <Animated.View entering={FadeInDown.delay(750)} style={{ padding: 24, paddingBottom: insets.bottom + 24, gap: 10 }}>
        <Button kind="ink" title="Show me around" icon="compass-outline" onPress={() => router.replace({ pathname: '/discover', params: { tour: '1' } })} />
        <Button kind="ghost" title="I’ll explore on my own" onPress={() => router.replace('/discover')} style={{ borderColor: 'rgba(255,249,240,0.5)' }} />
      </Animated.View>
    </View>
  );
}
