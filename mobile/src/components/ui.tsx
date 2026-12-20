import { trChildren, useLang, useTx } from '@/lib/i18n';
import React, { forwardRef, useState } from 'react';
import {
  ActivityIndicator, Platform, Pressable, type PressableProps, StyleSheet, Switch, Text, TextInput, type TextInputProps,
  type TextProps, View, type ViewProps, type ViewStyle, type StyleProp,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, palette, radius, space } from '@/theme/tokens';

export type ViewRef = React.ComponentRef<typeof View>;

export const tap = (style: 'light' | 'medium' | 'success' | 'warning' = 'light') => {
  if (Platform.OS === 'web') return;
  try {
    if (style === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (style === 'warning') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    else Haptics.impactAsync(style === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
  } catch {}
};

/** The brand gradient (pink → coral) from the original Cookout logo. */
export function BrandGradient({ style, radius: r = 0 }: { style?: StyleProp<ViewStyle>; radius?: number }) {
  const { c } = useTheme();
  return <LinearGradient pointerEvents="none" colors={[c.accent, c.accentEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: r }, style]} />;
}

/** The Cookout logo mark (grill in a map pin) with the wordmark. */
export function BrandMark({ color = '#FFF9F0', size = 26, label = 'The Cookout' }: { color?: string; size?: number; label?: string | null }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="header" accessibilityLabel="The Cookout">
      <Image source={require('../../assets/brand/logo-mark-white.png')} style={{ width: size, height: size, tintColor: color }} contentFit="contain" />
      {label ? <Text style={{ fontFamily: fonts.display, fontSize: size * 0.9, color, letterSpacing: 0.6, textTransform: 'uppercase' }}>{label}</Text> : null}
    </View>
  );
}

// ---------- Typography ----------
type Variant = 'hero' | 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'small' | 'label' | 'mono';
const variants: Record<Variant, object> = {
  hero: { fontFamily: fonts.display, fontSize: 62, lineHeight: 58, letterSpacing: 0.2, textTransform: 'uppercase' },
  display: { fontFamily: fonts.display, fontSize: 42, lineHeight: 42, letterSpacing: 0.2 },
  h1: { fontFamily: fonts.displayBold, fontSize: 25, lineHeight: 30, letterSpacing: -0.4 },
  h2: { fontFamily: fonts.displayBold, fontSize: 19, lineHeight: 24, letterSpacing: -0.2 },
  h3: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fonts.bodySemi, fontSize: 11, lineHeight: 14, letterSpacing: 1.4, textTransform: 'uppercase' },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 14, letterSpacing: 1 },
};

export function Txt({ v = 'body', color, muted, center, style, ...p }: TextProps & { v?: Variant; color?: string; muted?: boolean; center?: boolean }) {
  const { c } = useTheme();
  const lang = useLang((s) => s.lang);
  return <Text {...p} style={[variants[v], { color: color ?? (muted ? c.muted : c.ink) }, center && { textAlign: 'center' }, style]}>{trChildren(p.children, lang) as React.ReactNode}</Text>;
}

// ---------- Layout ----------
export function Screen({ children, style, edges = ['top'], padded = false }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; edges?: ('top' | 'bottom')[]; padded?: boolean }) {
  const { c } = useTheme();
  const i = useSafeAreaInsets();
  return (
    <View style={[{ flex: 1, backgroundColor: c.bg, paddingTop: edges.includes('top') ? i.top : 0, paddingBottom: edges.includes('bottom') ? i.bottom : 0 }, padded && { paddingHorizontal: space.xl }, style]}>
      {children}
    </View>
  );
}

export const Row = ({ style, gap = 8, ...p }: ViewProps & { gap?: number }) => <View {...p} style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]} />;
export const Gap = ({ h = 12 }: { h?: number }) => <View style={{ height: h }} />;

export function Card({ style, children, tone = 'surface', ...p }: ViewProps & { tone?: 'surface' | 'alt' | 'ink' }) {
  const { c } = useTheme();
  const bg = tone === 'alt' ? c.surfaceAlt : tone === 'ink' ? c.ink : c.surface;
  return <View {...p} style={[{ backgroundColor: bg, borderRadius: radius.lg, padding: space.lg, borderWidth: tone === 'surface' ? StyleSheet.hairlineWidth : 0, borderColor: c.line }, style]}>{children}</View>;
}

// ---------- Interaction ----------
export const PressableScale = forwardRef<ViewRef, PressableProps & { scaleTo?: number; style?: StyleProp<ViewStyle>; haptic?: boolean }>(
  function PressableScale({ scaleTo = 0.96, style, onPressIn, onPressOut, onPress, haptic = true, children, ...p }, ref) {
    const s = useSharedValue(1);
    const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
    // Layout props (flex, width, margins, alignSelf) belong on the outer pressable so rows of buttons share space.
    const flat = (StyleSheet.flatten(style) ?? {}) as ViewStyle;
    const { flex, flexGrow, alignSelf, width, margin, marginTop, marginBottom, marginHorizontal, marginVertical, ...inner } = flat;
    const outer = { flex, flexGrow, alignSelf, width, margin, marginTop, marginBottom, marginHorizontal, marginVertical };
    return (
      <Pressable
        ref={ref}
        style={outer}
        {...p}
        onPressIn={(e) => { s.value = withSpring(scaleTo, { damping: 15, stiffness: 400 }); onPressIn?.(e); }}
        onPressOut={(e) => { s.value = withSpring(1, { damping: 12, stiffness: 300 }); onPressOut?.(e); }}
        onPress={(e) => { if (haptic) tap(); onPress?.(e); }}
      >
        <Animated.View style={[inner, flex || width ? { width: '100%' } : null, a]}>{children as React.ReactNode}</Animated.View>
      </Pressable>
    );
  },
);

type BtnKind = 'primary' | 'ink' | 'secondary' | 'ghost' | 'danger';
export function Button({ title, onPress, kind = 'primary', icon, loading, disabled, style, small }: {
  title: string; onPress?: () => void; kind?: BtnKind; icon?: keyof typeof Ionicons.glyphMap; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean;
}) {
  const { c } = useTheme();
  const tx = useTx();
  const bg = { primary: c.accent, ink: c.ink, secondary: c.surfaceAlt, ghost: 'transparent', danger: c.danger }[kind];
  const fg = { primary: palette.cream, ink: c.bg, secondary: c.ink, ghost: c.ink, danger: palette.cream }[kind];
  return (
    <PressableScale
      onPress={disabled || loading ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={[{
        backgroundColor: kind === 'primary' ? undefined : bg, height: small ? 40 : 54, borderRadius: radius.pill, paddingHorizontal: small ? 16 : 24,
        alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, opacity: disabled ? 0.45 : 1,
        borderWidth: kind === 'ghost' ? 1.5 : 0, borderColor: c.line, overflow: 'hidden',
      }, kind === 'primary' && { shadowColor: c.accent, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4 }, style]}
    >
      {kind === 'primary' && <BrandGradient />}
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon && <Ionicons name={icon} size={small ? 16 : 19} color={fg} />}
          <Text style={{ color: fg, fontFamily: fonts.bodySemi, fontSize: small ? 14 : 16 }}>{tx(title)}</Text>
        </>
      )}
    </PressableScale>
  );
}

export function IconBtn({ name, onPress, tone = 'surface', size = 44, color, label, badge }: {
  name: keyof typeof Ionicons.glyphMap; onPress?: () => void; tone?: 'surface' | 'glass' | 'ink' | 'none'; size?: number; color?: string; label: string; badge?: number;
}) {
  const { c } = useTheme();
  const bg = { surface: c.surface, glass: 'rgba(255,249,240,0.88)', ink: c.ink, none: 'transparent' }[tone];
  const fg = color ?? (tone === 'ink' ? c.bg : tone === 'glass' ? palette.charcoal : c.ink);
  return (
    <PressableScale onPress={onPress} accessibilityLabel={label} accessibilityRole="button" hitSlop={6}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: tone === 'surface' ? StyleSheet.hairlineWidth : 0, borderColor: c.line }}>
      <Ionicons name={name} size={size * 0.46} color={fg} />
      {!!badge && (
        <View style={{ position: 'absolute', top: 4, right: 4, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text style={{ color: palette.cream, fontSize: 10, fontFamily: fonts.bodySemi }}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      )}
    </PressableScale>
  );
}

export function Chip({ label, active, onPress, icon, style }: { label: string; active?: boolean; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const tx = useTx();
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }} scaleTo={0.93}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderRadius: radius.pill, backgroundColor: active ? c.ink : c.surface, borderWidth: 1, borderColor: active ? c.ink : c.line }, style]}>
      {icon && <Ionicons name={icon} size={15} color={active ? c.bg : c.ink} />}
      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13.5, color: active ? c.bg : c.ink }}>{tx(label)}</Text>
    </PressableScale>
  );
}

export function Field({ label, error, hint, right, style, ...p }: TextInputProps & { label?: string; error?: string; hint?: string; right?: React.ReactNode }) {
  const { c } = useTheme();
  const [focus, setFocus] = useState(false);
  const tx = useTx();
  const f = useSharedValue(0);
  const a = useAnimatedStyle(() => ({ borderColor: f.value ? c.ink : error ? c.danger : c.line }));
  return (
    <View style={{ gap: 6 }}>
      {label && <Txt v="label" muted>{label}</Txt>}
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderRadius: radius.md, borderWidth: 1.5, paddingHorizontal: 14, minHeight: 52 }, a]}>
        <TextInput
          placeholderTextColor={c.muted}
          {...p}
          placeholder={tx(p.placeholder)}
          onFocus={(e) => { setFocus(true); f.value = withTiming(1); p.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); f.value = withTiming(0); p.onBlur?.(e); }}
          style={[{ flex: 1, color: c.ink, fontFamily: fonts.body, fontSize: 15.5, paddingVertical: p.multiline ? 14 : 0, minHeight: p.multiline ? 100 : undefined, textAlignVertical: p.multiline ? 'top' : 'center' }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object), style]}
          accessibilityLabel={tx(label ?? p.placeholder)}
        />
        {right}
      </Animated.View>
      {!!error && <Txt v="small" color={c.danger}>{error}</Txt>}
      {!error && !!hint && !focus && <Txt v="small" muted>{hint}</Txt>}
    </View>
  );
}

export function Header({ title, right, onBack, transparent, sub }: { title?: string; right?: React.ReactNode; onBack?: () => void; transparent?: boolean; sub?: string }) {
  const { c } = useTheme();
  return (
    <Row style={{ paddingHorizontal: space.lg, paddingVertical: space.sm, minHeight: 56, backgroundColor: transparent ? 'transparent' : c.bg }} gap={12}>
      <IconBtn name="chevron-back" label="Go back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} />
      <View style={{ flex: 1 }}>
        {!!title && <Txt v="h2" numberOfLines={1}>{title}</Txt>}
        {!!sub && <Txt v="small" muted numberOfLines={1}>{sub}</Txt>}
      </View>
      {right}
    </Row>
  );
}

const avatarColors = [palette.ember, palette.collard, palette.sky, palette.plum, palette.mustard, palette.emberDeep];
export function Avatar({ name, uri, size = 40, ring }: { name: string; uri?: string; size?: number; ring?: boolean }) {
  const { c } = useTheme();
  const initials = name.split(' ').map((w) => w[0]).filter((ch) => /[A-Za-z]/.test(ch ?? '')).slice(0, 2).join('').toUpperCase();
  const color = avatarColors[name.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0) % avatarColors.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: ring ? 3 : 0, borderColor: c.bg }}>
      {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : (
        <Text style={{ color: palette.cream, fontFamily: fonts.displayBold, fontSize: size * 0.38 }}>{initials || '•'}</Text>
      )}
    </View>
  );
}

export function Stars({ value, size = 14, onChange }: { value: number; size?: number; onChange?: (n: number) => void }) {
  const { c } = useTheme();
  return (
    <Row gap={size > 20 ? 10 : 2}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} disabled={!onChange} onPress={() => { tap(); onChange?.(n); }} accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} hitSlop={4}>
          <Ionicons name={value >= n ? 'star' : value >= n - 0.5 ? 'star-half' : 'star-outline'} size={size} color={c.accent2} />
        </Pressable>
      ))}
    </Row>
  );
}

export function ToggleRow({ title, sub, value, onChange, icon }: { title: string; sub?: string; value: boolean; onChange: (v: boolean) => void; icon?: keyof typeof Ionicons.glyphMap }) {
  const { c } = useTheme();
  return (
    <Row gap={14} style={{ paddingVertical: 14 }}>
      {icon && <Ionicons name={icon} size={20} color={c.ink} />}
      <View style={{ flex: 1 }}>
        <Txt v="bodyStrong">{title}</Txt>
        {!!sub && <Txt v="small" muted>{sub}</Txt>}
      </View>
      <Switch value={value} onValueChange={(v) => { tap(); onChange(v); }} trackColor={{ true: c.accent, false: c.line }} thumbColor={palette.cream} accessibilityLabel={title} />
    </Row>
  );
}

export function ListRow({ title, sub, icon, onPress, right, danger }: { title: string; sub?: string; icon?: keyof typeof Ionicons.glyphMap; onPress?: () => void; right?: React.ReactNode; danger?: boolean }) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15 }}>
      {icon && (
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={19} color={danger ? c.danger : c.ink} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Txt v="bodyStrong" color={danger ? c.danger : undefined}>{title}</Txt>
        {!!sub && <Txt v="small" muted>{sub}</Txt>}
      </View>
      {right ?? <Ionicons name="chevron-forward" size={18} color={c.muted} />}
    </PressableScale>
  );
}

export function Divider() {
  const { c } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />;
}

export function Empty({ icon, title, body, action }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string; action?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 56, paddingHorizontal: 32, gap: 10 }}>
      <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] }}>
        <Ionicons name={icon} size={34} color={c.accent} />
      </View>
      <Txt v="h2" center>{title}</Txt>
      <Txt muted center>{body}</Txt>
      {action && <View style={{ marginTop: 8 }}>{action}</View>}
    </View>
  );
}

export function Pill({ label, tone = 'ink', icon }: { label: string; tone?: 'ink' | 'accent' | 'gold' | 'green' | 'glass' | 'soft'; icon?: keyof typeof Ionicons.glyphMap }) {
  const { c } = useTheme();
  const map = {
    ink: [c.ink, c.bg], accent: [c.accent, palette.cream], gold: [palette.mustard, palette.charcoal], green: [c.success, palette.cream],
    glass: ['rgba(27,20,16,0.6)', palette.cream], soft: [c.surfaceAlt, c.ink],
  } as const;
  const [bg, fg] = map[tone];
  const tx = useTx();
  return (
    <Row gap={4} style={{ backgroundColor: bg, paddingHorizontal: 9, height: 24, borderRadius: radius.pill, alignSelf: 'flex-start' }}>
      {icon && <Ionicons name={icon} size={12} color={fg} />}
      <Text style={{ color: fg, fontFamily: fonts.bodySemi, fontSize: 11.5 }}>{tx(label)}</Text>
    </Row>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; icon?: keyof typeof Ionicons.glyphMap }[]; onChange: (v: T) => void }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const tx = useTx();
  const idx = options.findIndex((o) => o.value === value);
  const seg = w / options.length;
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: withSpring(idx * seg, { damping: 18, stiffness: 220 }) }] }), [idx, seg]);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width - 8)} style={{ flexDirection: 'row', backgroundColor: c.surfaceAlt, borderRadius: radius.pill, padding: 4 }}>
      {w > 0 && <Animated.View style={[{ position: 'absolute', top: 4, left: 4, bottom: 4, width: seg, backgroundColor: c.ink, borderRadius: radius.pill }, a]} />}
      {options.map((o) => (
        <Pressable key={o.value} onPress={() => { tap(); onChange(o.value); }} accessibilityRole="tab" accessibilityState={{ selected: o.value === value }}
          style={{ flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}>
          {o.icon && <Ionicons name={o.icon} size={15} color={o.value === value ? c.bg : c.ink} />}
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13.5, color: o.value === value ? c.bg : c.ink }}>{tx(o.label)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'accent' | 'ink' }) {
  const { c } = useTheme();
  const bg = tone === 'accent' ? c.accent : tone === 'ink' ? c.ink : c.surface;
  const fg = tone ? (tone === 'ink' ? c.bg : palette.cream) : c.ink;
  return (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: radius.lg, padding: 14, gap: 2, borderWidth: tone ? 0 : StyleSheet.hairlineWidth, borderColor: c.line }}>
      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase', color: fg, opacity: 0.75 }}>{label}</Text>
      <Text style={{ fontFamily: fonts.display, fontSize: 26, color: fg, letterSpacing: -0.5 }}>{value}</Text>
      {!!sub && <Text style={{ fontFamily: fonts.body, fontSize: 12, color: fg, opacity: 0.7 }}>{sub}</Text>}
    </View>
  );
}

export function Section({ title, action, onAction, children, style }: { title: string; action?: string; onAction?: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[{ gap: 12 }, style]}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="h2">{title}</Txt>
        {action && <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8}><Txt v="bodyStrong" color={c.accent}>{action}</Txt></Pressable>}
      </Row>
      {children}
    </View>
  );
}
