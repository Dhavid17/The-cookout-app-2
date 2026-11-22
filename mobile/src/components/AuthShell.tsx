import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Row, Txt } from './ui';
import { EmberField } from './motion';
import { FlyerArt } from './Flyer';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';

/** Shared frame for sign in / sign up / reset: a poster header over a paper sheet. */
export function AuthShell({ kicker, title, children, back }: { kicker: string; title: string; children: React.ReactNode; back?: React.ReactNode }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const headH = 250 + insets.top;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: palette.charcoal }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
        <View style={{ height: headH, overflow: 'hidden' }}>
          <FlyerArt motif="sun" bg={palette.charcoal} ink={palette.paper} accent={palette.ember} w={width} h={headH + 80} />
          <EmberField count={12} height={headH} />
          <View style={{ position: 'absolute', top: insets.top + 12, left: 20, right: 20 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              {back ?? <Row gap={8}><Ionicons name="flame" size={22} color={palette.ember} /><Txt v="h3" color={palette.paper}>The Cookout</Txt></Row>}
            </Row>
          </View>
          <Animated.View entering={FadeInDown.duration(500)} style={{ position: 'absolute', left: 24, right: 24, bottom: 34, gap: 6 }}>
            <Txt v="label" color={palette.mustard}>{kicker}</Txt>
            <Txt v="display" color={palette.paper}>{title}</Txt>
          </Animated.View>
        </View>
        <Animated.View entering={FadeInDown.delay(120).springify().damping(18)} style={{ flex: 1, backgroundColor: c.bg, borderTopLeftRadius: 30, borderTopRightRadius: 30, marginTop: -22, padding: 24, paddingBottom: insets.bottom + 24, gap: 14 }}>
          {children}
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
