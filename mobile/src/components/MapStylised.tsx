/** Stylised map (web, and Android builds without a Google Maps key): a stylised street grid with positioned markers (react-native-maps has no web target). */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import type { MapBlockProps } from './MapBlock.types';

const MAP_LIGHT = { land: '#EDE4D3', road: '#FFF9F0', water: '#B9D3C2', park: '#CFE0C5' };
const MAP_DARK = { land: '#211A15', road: '#3A2F27', water: '#1F3A36', park: '#263826' };

export function MapStylised({ center, markers = [], height = 220, radius = 20, pin, onPinChange, onMarkerPress, zoom = 0.03 }: MapBlockProps) {
  const { isDark } = useTheme();
  const m$ = isDark ? MAP_DARK : MAP_LIGHT;
  const [w, setW] = React.useState(320);
  const project = (lat: number, lng: number) => ({
    x: w / 2 + ((lng - center.lng) / zoom) * w * 0.9,
    y: height / 2 - ((lat - center.lat) / zoom) * height * 0.9,
  });
  const all = pin ? [...markers, { id: '__pin', ...pin, title: 'Venue', color: '#1B1410' }] : markers;
  return (
    <Pressable accessibilityLabel="Map. Tap to drop the pin."
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onPress={pin ? (e) => {
        const { locationX, locationY } = e.nativeEvent;
        onPinChange?.({ lat: center.lat - ((locationY - height / 2) / (height * 0.9)) * zoom, lng: center.lng + ((locationX - w / 2) / (w * 0.9)) * zoom });
      } : undefined}
      style={{ height, borderRadius: radius, overflow: 'hidden', backgroundColor: m$.land }}
    >
      <Svg width={w} height={height} style={{ position: 'absolute' }}>
        <Rect width={w} height={height} fill={m$.land} />
        {Array.from({ length: 9 }).map((_, i) => <Rect key={`h${i}`} x={0} y={i * 34 - 8} width={w} height={i % 3 === 0 ? 7 : 3} fill={m$.road} />)}
        {Array.from({ length: 14 }).map((_, i) => <Rect key={`v${i}`} x={i * 40 - 10} y={0} width={i % 4 === 0 ? 7 : 3} height={height} fill={m$.road} />)}
        <Path d={`M0,${height * 0.75} C${w * 0.3},${height * 0.55} ${w * 0.6},${height * 0.95} ${w},${height * 0.6}`} stroke={m$.water} strokeWidth={16} fill="none" />
        <Rect x={w * 0.62} y={height * 0.1} width={w * 0.2} height={height * 0.22} rx={10} fill={m$.park} />
      </Svg>
      {all.map((m) => {
        const p = project(m.lat, m.lng);
        return (
          <Pressable accessibilityRole="button" accessibilityLabel={m.title} key={m.id} onPress={() => onMarkerPress?.(m.id)} style={{ position: 'absolute', left: p.x - 50, top: p.y - 34, width: 100, alignItems: 'center' }}>
            <View style={{ backgroundColor: m.color ?? '#F5267F', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 13, flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 2, borderColor: '#FFF9F0' }}>
              <Ionicons name={('icon' in m && m.icon) || 'flame'} size={12} color="#FFF9F0" />
              {!!m.title && <Text style={{ color: '#FFF9F0', fontFamily: fonts.bodySemi, fontSize: 11 }} numberOfLines={1}>{m.title}</Text>}
            </View>
            <View style={{ width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: m.color ?? '#F5267F' }} />
          </Pressable>
        );
      })}
    </Pressable>
  );
}
