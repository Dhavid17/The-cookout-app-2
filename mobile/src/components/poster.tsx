import { trChildren, useLang } from '@/lib/i18n';
import { allIn, money } from '@/lib/format';
/**
 * The Cookout look: calm white pages (warm night in dark mode), one Cookout pink for actions and pins, Big
 * Shoulders headlines and numbers, full-colour food photos, a light street map with lettered pins, and the round
 * "ON TOP" stamp. Used by the trucks map, truck pages, the host's truck screen and "Pin it on top".
 */
import React, { memo, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, Path, Text as SvgText, TextPath } from 'react-native-svg';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { FlyerArt } from './Flyer';
import type { CookoutEvent } from '@/data/types';

// ---------- Colours ----------
export const POSTER = {
  pink: '#D6286F',
  mapPink: '#FF8AB8',
  ink: '#170E11',
  burgundy: '#3A1424',
  mapBurgundy: '#1A1416',
  blush: '#F7EFF2',
  hot: '#A51C55',
  soft: '#FCE4EE',
  white: '#FFFFFF',
};

export type PosterTone = 'pink' | 'white';
/** Page colours. Both tones share the calm look now: white pages and a light map, or warm night in dark mode. */
export function usePoster(tone: PosterTone = 'pink') {
  const { isDark } = useTheme();
  return useMemo(() => {
    void tone;
    return isDark
      ? { bg: '#110C0E', ink: '#F7EFF2', muted: '#B3A4AA', map: '#1A1416', road: '#2E2428', label: '#8F7F86', park: '#1C2A1F', line: '#2E2529', card: '#1D1619', cardInk: '#F7EFF2', accent: '#FF4F93', accentInk: '#1A0A10', isDark }
      : { bg: '#FFFFFF', ink: POSTER.ink, muted: '#6A5F63', map: '#F4F1EE', road: '#FFFFFF', label: '#9A8F93', park: '#DCEBD5', line: '#EEE7E4', card: '#FFFFFF', cardInk: POSTER.ink, accent: POSTER.pink, accentInk: '#FFFFFF', isDark };
  }, [tone, isDark]);
}

// ---------- Type ----------
export function Headline({ children, color, size = 64, style, lines }: { children: React.ReactNode; color: string; size?: number; style?: StyleProp<TextStyle>; lines?: number }) {
  return (
    <Text numberOfLines={lines} adjustsFontSizeToFit={!!lines} minimumFontScale={0.6} accessibilityRole="header"
      style={[{ fontFamily: fonts.display, fontSize: size, lineHeight: size * 0.9, color, textTransform: 'uppercase', includeFontPadding: false }, style]}>
      {children}
    </Text>
  );
}

export function Kicker({ children, color, size = 13, style, lines }: { children: React.ReactNode; color: string; size?: number; style?: StyleProp<TextStyle>; lines?: number }) {
  return <Text numberOfLines={lines} adjustsFontSizeToFit={!!lines} minimumFontScale={0.75} style={[{ fontFamily: fonts.displayBold, fontSize: size, letterSpacing: size * 0.14, color, textTransform: 'uppercase' }, style]}>{children}</Text>;
}

export function Body({ children, color, size = 16, style, bold }: { children: React.ReactNode; color: string; size?: number; style?: StyleProp<TextStyle>; bold?: boolean }) {
  const lang = useLang((st) => st.lang);
  return <Text style={[{ fontFamily: bold ? fonts.bodySemi : fonts.body, fontSize: size, lineHeight: size * 1.4, color }, style]}>{trChildren(children, lang) as React.ReactNode}</Text>;
}

// ---------- Header ----------
/** Back control: a round outline button on iPhone, a plain arrow on Android (as in the designs). */
export function PosterBar({ title, color, right, onBack, centered }: { title: string; color: string; right?: React.ReactNode; onBack?: () => void; centered?: boolean }) {
  const insets = useSafeAreaInsets();
  const ios = Platform.OS === 'ios';
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));
  return (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: insets.top + 64 }}>
      <Pressable onPress={back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back"
        style={ios ? { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: color, alignItems: 'center', justifyContent: 'center' } : { paddingVertical: 8 }}>
        <Ionicons name={ios ? 'chevron-back' : 'arrow-back'} size={ios ? 22 : 26} color={color} />
      </Pressable>
      <Kicker color={color} size={12} style={{ flex: 1, textAlign: ios || centered ? 'center' : 'left' }}>{title}</Kicker>
      <View style={{ minWidth: 44, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

export function RoundIcon({ name, color, onPress, label }: { name: keyof typeof Ionicons.glyphMap; color: string; onPress: () => void; label: string }) {
  const ios = Platform.OS === 'ios';
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label}
      style={ios ? { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: color, alignItems: 'center', justifyContent: 'center' } : { padding: 6 }}>
      <Ionicons name={name} size={22} color={color} />
    </Pressable>
  );
}

// ---------- Buttons ----------
type PillKind = 'ink' | 'outline' | 'pink';
export function Pill({ title, onPress, kind = 'ink', icon, style, small, disabled, accent = POSTER.pink, ink = POSTER.ink, loading }: {
  title: string; onPress?: () => void; kind?: PillKind; icon?: keyof typeof Ionicons.glyphMap; style?: StyleProp<ViewStyle>; small?: boolean; disabled?: boolean; accent?: string; ink?: string; loading?: boolean;
}) {
  const { isDark } = useTheme();
  // A black pill would vanish on the night background, so in dark mode it turns Cookout pink.
  const night = isDark && kind === 'ink' && ink === POSTER.ink;
  const bg = night ? '#FF4F93' : kind === 'ink' ? ink : kind === 'pink' ? accent : 'transparent';
  const fg = night ? '#1A0A10' : kind === 'ink' ? (accent === POSTER.pink ? '#FFFFFF' : accent) : kind === 'pink' ? (accent === POSTER.pink ? '#FFFFFF' : ink) : ink;
  return (
    <Pressable onPress={disabled || loading ? undefined : onPress} accessibilityRole="button" accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={({ pressed }) => [{
        height: small ? 46 : 58, paddingHorizontal: small ? 20 : 26, borderRadius: 999, backgroundColor: bg, borderWidth: kind === 'outline' ? 2 : 0, borderColor: ink,
        alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, opacity: disabled ? 0.4 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }],
      }, style]}>
      {icon && <Ionicons name={icon} size={small ? 17 : 20} color={fg} />}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontFamily: fonts.bodySemi, fontSize: small ? 16 : 18, color: fg, flexShrink: 1 }}>{loading ? 'One moment…' : title}</Text>
    </Pressable>
  );
}

// ---------- Tag ----------
/** The black label with pink caps and a little pointer underneath. */
export function Tag({ text, pointer = 'down', bg = POSTER.ink, color = '#FF8AB8', style }: { text: string; pointer?: 'down' | 'up' | 'none'; bg?: string; color?: string; style?: StyleProp<ViewStyle> }) {
  const tri = (dir: 'down' | 'up') => (
    <View style={{ alignSelf: 'center', width: 0, height: 0, borderLeftWidth: 7, borderRightWidth: 7, borderLeftColor: 'transparent', borderRightColor: 'transparent',
      ...(dir === 'down' ? { borderTopWidth: 8, borderTopColor: bg } : { borderBottomWidth: 8, borderBottomColor: bg }) }} />
  );
  return (
    <View style={[{ alignItems: 'center' }, style]} pointerEvents="none">
      {pointer === 'up' && tri('up')}
      <View style={{ backgroundColor: bg, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 }}>
        <Kicker color={color} size={12}>{text}</Kicker>
      </View>
      {pointer === 'down' && tri('down')}
    </View>
  );
}

// ---------- Duotone photo ----------
/** The event's photo in full colour; events without a photo get their generated flyer art in Cookout tones. */
export const DuoPhoto = memo(function DuoPhoto({ event, width, height, style }: { event: Pick<CookoutEvent, 'coverUri' | 'flyer'>; width: number | `${number}%`; height: number; style?: StyleProp<ViewStyle> }) {
  const [w, setW] = useState(typeof width === 'number' ? width : 0);
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={[{ width, height, overflow: 'hidden', backgroundColor: POSTER.ink }, style]}>
      {event.coverUri ? (
        <>
          <Image source={{ uri: event.coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} accessibilityIgnoresInvertColors />
        </>
      ) : (
        w > 0 && <FlyerArt motif={event.flyer.motif} bg={POSTER.ink} ink={POSTER.pink} accent={POSTER.mapPink} w={w} h={height} />
      )}
    </View>
  );
});

// ---------- ON TOP stamp ----------
export function OnTopStamp({ size = 96, rotate = 0 }: { size?: number; rotate?: number }) {
  const r = size / 2;
  const tr = r * 0.72;
  return (
    <View style={{ width: size, height: size, transform: [{ rotate: `${rotate}deg` }] }} accessibilityLabel="On top">
      <View style={{ position: 'absolute', left: 3, top: 5, width: size, height: size, borderRadius: r, backgroundColor: 'rgba(0,0,0,0.22)' }} />
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          <Path id="ring" d={`M ${r},${r} m -${tr},0 a ${tr},${tr} 0 1,1 ${tr * 2},0 a ${tr},${tr} 0 1,1 -${tr * 2},0`} />
        </Defs>
        <Circle cx={r} cy={r} r={r - 1} fill={POSTER.ink} />
        <SvgText fill={POSTER.pink} fontSize={size * 0.15} fontFamily={fonts.display} letterSpacing={size * 0.012}>
          <TextPath href="#ring" startOffset="0">ON TOP · ON TOP ·</TextPath>
        </SvgText>
        <Circle cx={r} cy={r} r={r * 0.4} fill="none" stroke={POSTER.pink} strokeWidth={size * 0.025} />
        <G transform={`translate(${r - size * 0.12}, ${r - size * 0.14}) scale(${size / 100})`}>
          <Path d="M7 2 h10 l-2 7 l4 4 h-7 v9 l-1 2 l-1 -2 v-9 h-7 l4 -4 z" fill={POSTER.pink} />
        </G>
        <Circle cx={r - size * 0.16} cy={r + size * 0.32} r={size * 0.025} fill={POSTER.pink} />
        <Circle cx={r + size * 0.16} cy={r + size * 0.32} r={size * 0.025} fill={POSTER.pink} />
      </Svg>
    </View>
  );
}

// ---------- Street map ----------
export type MapPin = {
  id: string; lat: number; lng: number;
  letter: string;
  /** Text for the black tag above the pin. */
  label?: string;
  /** The highlighted truck: pulsing rings and its tag. */
  focus?: boolean;
  /** Pins of trucks that aren't out yet are drawn plainer. */
  muted?: boolean;
  /** Text for a tag under the pin ("MOVED 2 MIN AGO"). */
  note?: string;
};

type LatLng = { lat: number; lng: number };
const MI_PER_LAT = 69;

/** Picks a view that fits every point with some margin (miles across the map's width). */
export function fitSpan(center: LatLng, points: LatLng[], aspect: number, min = 0.8) {
  let span = min;
  const cos = Math.cos((center.lat * Math.PI) / 180);
  for (const p of points) {
    const dx = Math.abs(p.lng - center.lng) * MI_PER_LAT * cos;
    const dy = Math.abs(p.lat - center.lat) * MI_PER_LAT;
    span = Math.max(span, dx * 2.5, dy * 2.5 / aspect);
  }
  return span;
}

/** Hand-drawn streets in 0..1 space, as in the designs. */
const ROADS: { d: string; w: number }[] = [
  { d: 'M0,0.08 L1,0.2', w: 6 },
  { d: 'M0.36,0 L0.4,1', w: 6.5 },
  { d: 'M0,0.62 Q0.55,0.56 1,0.52', w: 6 },
  { d: 'M0,0.27 L1,0.35', w: 2 },
  { d: 'M0,0.88 L1,0.82', w: 2 },
  { d: 'M0.15,0 L0.18,1', w: 2 },
  { d: 'M0.62,0 L0.6,1', w: 2 },
  { d: 'M0.84,0 L0.86,1', w: 2 },
  { d: 'M0,0.45 L0.32,0', w: 2 },
  { d: 'M0,0.99 L1,0.95', w: 2 },
];

/** Turns the 0..1 "x,y" pairs of a road into pixels. */
const scalePath = (d: string, w: number, h: number) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x: string, y: string) => `${(+x * w).toFixed(1)},${(+y * h).toFixed(1)}`);

function Rings({ color }: { color: string }) {
  return (
    <>
      {[0, 1, 2].map((i) => <Ring key={i} i={i} color={color} />)}
    </>
  );
}
function Ring({ i, color }: { i: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withDelay(i * 500, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false)); }, [i, t]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: 0.45 + t.value * 0.75 }], opacity: 0.9 * (1 - t.value) }));
  const s = 220;
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: s, height: s, left: -s / 2, top: -s / 2, borderRadius: s / 2, borderWidth: 2, borderColor: color }, st]} />;
}

export function StreetMap({ height, center, span, pins = [], you, streetLabel, onPressMap, onPinPress, finding, tone = 'pink', children }: {
  height: number; center: LatLng; span: number;
  pins?: MapPin[]; you?: LatLng | null; streetLabel?: string;
  /** Tap the map to choose a spot (drop a pin). */
  onPressMap?: (p: LatLng) => void;
  onPinPress?: (id: string) => void;
  /** "Finding you…": the pin hovers over its spot with a dashed line. */
  finding?: boolean;
  tone?: PosterTone;
  children?: React.ReactNode;
}) {
  const P = usePoster(tone);
  const [w, setW] = useState(0);
  const cos = Math.cos((center.lat * Math.PI) / 180);
  const vSpan = span * (height / Math.max(1, w));
  const project = (p: LatLng) => {
    const x = 0.5 + ((p.lng - center.lng) * MI_PER_LAT * cos) / span;
    const y = 0.5 - ((p.lat - center.lat) * MI_PER_LAT) / vSpan;
    const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
    return { x: clamp(x, 0.07, 0.93) * w, y: clamp(y, 0.1, 0.9) * height };
  };
  const unproject = (x: number, y: number): LatLng => ({
    lng: center.lng + ((x / w - 0.5) * span) / (MI_PER_LAT * cos),
    lat: center.lat - ((y / height - 0.5) * vSpan) / MI_PER_LAT,
  });
  const pinFill = P.accent;
  const pinRing = '#FFFFFF';
  const ordered = [...pins].sort((a, b) => Number(!!a.focus) - Number(!!b.focus));
  return (
    <Pressable
      disabled={!onPressMap}
      onPress={(e) => onPressMap?.(unproject(e.nativeEvent.locationX, e.nativeEvent.locationY))}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityLabel={onPressMap ? 'Map. Tap where you are parked.' : 'Map'}
      style={{ height, backgroundColor: P.map, overflow: 'hidden' }}>
      {w > 0 && (
        <>
          <Svg width={w} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Path d={scalePath('M0.64,0.23 L0.82,0.25 L0.83,0.5 L0.65,0.52 Z', w, height)} fill={P.park} />
            {ROADS.map((r, i) => <Path key={i} d={scalePath(r.d, w, height)} stroke={P.road} strokeWidth={r.w * 1.6} strokeLinecap="round" fill="none" />)}
            {!!streetLabel && (
              <SvgText x={w * 0.07} y={height * 0.86} fill={P.label} fontSize={14} fontFamily={fonts.displayBold} letterSpacing={2}
                transform={`rotate(${((Math.atan2(-0.06 * height, w) * 180) / Math.PI).toFixed(2)}, ${w * 0.07}, ${height * 0.86})`}>
                {streetLabel.toUpperCase()}
              </SvgText>
            )}
          </Svg>
          {ordered.map((p) => {
            const { x, y } = project(p);
            return (
              <View key={p.id} style={{ position: 'absolute', left: x, top: y }} pointerEvents="box-none">
                {p.focus && !finding && <Rings color={P.accent} />}
                {finding && p.focus && (
                  <View pointerEvents="none" style={{ position: 'absolute', left: -26, top: 24, width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderColor: P.accent }}>
                    <Svg width={4} height={44} style={{ position: 'absolute', left: 21, top: -22 }}><Line x1={2} y1={0} x2={2} y2={44} stroke={P.accent} strokeWidth={3} strokeDasharray="5,5" /></Svg>
                  </View>
                )}
                {p.focus && !finding && (
                  <View pointerEvents="none" style={{ position: 'absolute', left: -38, top: -38, width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: P.accent, opacity: 0.35 }} />
                )}
                <Pressable onPress={onPinPress ? () => onPinPress(p.id) : undefined} disabled={!onPinPress} hitSlop={12} accessibilityRole="button" accessibilityLabel={p.label ?? p.letter}
                  style={{ position: 'absolute', left: -21, top: finding && p.focus ? -46 : -21, alignItems: 'center' }}>
                  <View style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 3, borderColor: p.muted ? P.accent : pinRing, backgroundColor: p.muted ? P.card : pinFill, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontFamily: fonts.display, fontSize: 19, color: p.muted ? P.ink : P.accentInk }}>{p.letter.toUpperCase()}</Text>
                    </View>
                  </View>
                </Pressable>
                {!!p.label && <Tag text={p.label} style={{ position: 'absolute', left: -150, width: 300, top: (finding && p.focus ? -46 : -21) - (p.focus && !finding ? 78 : 44) }} />}
                {!!p.note && <Tag text={p.note} pointer="up" style={{ position: 'absolute', left: -150, width: 300, top: p.focus && !finding ? 92 : 36 }} />}
              </View>
            );
          })}
          {you && (() => {
            const { x, y } = project(you);
            return (
              <View pointerEvents="none" style={{ position: 'absolute', left: x - 30, top: y - 16, width: 60, alignItems: 'center' }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#2D7FF9', borderWidth: 4, borderColor: '#FFFFFF', marginTop: 5, shadowColor: '#2D7FF9', shadowOpacity: 0.5, shadowRadius: 8, elevation: 3 }} />
                <Kicker color={P.muted} size={11} style={{ marginTop: 4 }}>You</Kicker>
              </View>
            );
          })()}
          {children}
        </>
      )}
    </Pressable>
  );
}

/** "Lee + White" → "WHITE ST SW" style street label from an address like "1000 White St SW, Atlanta, GA". */
export function streetFrom(address: string) {
  const first = address.split(',')[0] ?? '';
  return first.replace(/^\s*\d+[A-Za-z]?\s+/, '').trim();
}

/** "Sat, Dec 12 · East Point" */
export function whenWhere(e: Pick<CookoutEvent, 'start' | 'venue'>) {
  const d = new Date(e.start);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const parts = e.venue.address.split(',').map((x) => x.trim()).filter(Boolean);
  const place = parts.length >= 3 ? parts[parts.length - 2] : parts[0] ?? e.venue.name;
  return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}${place ? ` · ${place}` : ''}`;
}

/** The pinned flyer as it appears first on Discover: photo, title, date and place, with the ON TOP stamp. */
const FACES = ['#E9B44C', '#8FB3D9', '#C98B6B', '#9BC59D'];
/** A featured event as a big photo card: date badge, ON TOP stamp, and a dark caption with "+N going" and the price. */
export function OnTopCard({ event, width, onPress, stamp = true }: { event: CookoutEvent; width: number; onPress?: () => void; stamp?: boolean }) {
  const h = Math.round(width * 0.66);
  const d = new Date(event.start);
  const going = event.rsvps.length + event.items.reduce((a, i) => a + i.sold, 0);
  const lo = event.isFree || event.items.length === 0 ? 0 : Math.min(...event.items.map((i) => i.price));
  const price = lo === 0 ? 'Free' : money(allIn(lo));
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={`${event.title}, on top`}
      style={({ pressed }) => ({ width, height: h, borderRadius: 26, overflow: 'hidden', backgroundColor: POSTER.ink, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
      <DuoPhoto event={event} width={width} height={h} style={StyleSheet.absoluteFill} />
      <View style={{ position: 'absolute', top: 12, left: 12, width: 52, height: 58, borderRadius: 14, backgroundColor: POSTER.white, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: fonts.displayBold, fontSize: 11, letterSpacing: 1, color: POSTER.hot }}>{['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()]}</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 28, color: POSTER.ink, includeFontPadding: false }}>{d.getDate()}</Text>
      </View>
      {stamp && <View style={{ position: 'absolute', right: 8, top: 8 }}><OnTopStamp size={Math.round(width * 0.2)} rotate={-8} /></View>}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: 'rgba(17,12,14,0.86)', flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Headline color="#F7EFF2" size={Math.min(28, width * 0.08)} lines={1}>{event.title}</Headline>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {going > 0 && (
              <View style={{ flexDirection: 'row' }}>
                {FACES.slice(0, Math.min(3, going)).map((f, i) => <View key={f} style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: f, borderWidth: 2, borderColor: '#110C0E', marginLeft: i ? -6 : 0 }} />)}
              </View>
            )}
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.body, fontSize: 13, color: '#D9CDD2' }}>{going > 0 ? `+${going} going · ` : ''}{whenWhere(event)}</Text>
          </View>
        </View>
        <View style={{ height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: POSTER.pink, justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: '#FFFFFF' }}>{price}</Text>
        </View>
      </View>
    </Pressable>
  );
}
