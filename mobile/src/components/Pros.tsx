import React from 'react';
import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PressableScale, Row, Stars, Txt } from './ui';
import { useTheme } from '@/theme/ThemeProvider';
import { useApp } from '@/store/app';
import type { ProCategory, ProProfile } from '@/data/types';

export const PRO_ICON: Record<ProCategory, keyof typeof Ionicons.glyphMap> = {
  'DJ': 'disc', 'Event planner': 'clipboard', 'Caterer': 'restaurant', 'Photographer': 'camera', 'Videographer': 'videocam', 'MC / Host': 'mic',
  'Live band': 'musical-notes', 'Decor & rentals': 'color-palette', 'Bartender': 'wine', 'Security': 'shield-checkmark', 'Makeup artist': 'brush', 'Sound & lighting': 'bulb',
};
const TINT: [string, string][] = [['#FCE4EE', '#D6286F'], ['#FDF1DC', '#B7791F'], ['#E3F3E8', '#2E7D4F'], ['#F1E6F7', '#7A3E9D'], ['#E2EEF8', '#2F5D7C']];
export const proTint = (cat: ProCategory) => TINT[Object.keys(PRO_ICON).indexOf(cat) % TINT.length];

export const proPrice = (p: Pick<ProProfile, 'priceFrom' | 'priceUnit'>) =>
  p.priceFrom > 0 ? `From $${p.priceFrom.toLocaleString()}${p.priceUnit === 'hour' ? '/hr' : ' per event'}` : 'Ask for a quote';

/** Cover: first portfolio photo, else a soft tile with the category icon. */
export function ProCover({ pro, height, radius = 0 }: { pro: ProProfile; height: number; radius?: number }) {
  const { isDark } = useTheme();
  const [bg, fg] = proTint(pro.category);
  if (pro.photos[0]) return <Image source={{ uri: pro.photos[0] }} style={{ height, borderRadius: radius }} contentFit="cover" transition={200} accessibilityIgnoresInvertColors />;
  return (
    <View style={{ height, borderRadius: radius, backgroundColor: isDark ? '#271E22' : bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <Ionicons name={PRO_ICON[pro.category]} size={height * 0.36} color={fg} />
    </View>
  );
}

export function ProCard({ pro, onPress }: { pro: ProProfile; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress ?? (() => router.push(`/pros/${pro.id}`))} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${pro.businessName}, ${pro.category}`}
      style={{ flexDirection: 'row', gap: 14, padding: 10, borderRadius: 22, backgroundColor: c.surfaceAlt, alignItems: 'center' }}>
      <View style={{ width: 84 }}><ProCover pro={pro} height={84} radius={16} /></View>
      <View style={{ flex: 1, gap: 3 }}>
        <Txt v="label" color={c.accent}>{pro.category}</Txt>
        <Txt v="h3" numberOfLines={1}>{pro.businessName}</Txt>
        <Row gap={6}>
          {pro.reviewCount > 0 ? <><Stars value={pro.rating} size={12} /><Txt v="small" muted>{pro.rating.toFixed(1)} ({pro.reviewCount})</Txt></> : <Txt v="small" muted>New on Cookout</Txt>}
        </Row>
        <Txt v="small" muted numberOfLines={1}>{proPrice(pro)} · {pro.area}</Txt>
      </View>
      <Ionicons name="chevron-forward" size={18} color={c.muted} />
    </PressableScale>
  );
}

/** The pros booked for an event. On the event page it's "The crew"; on the host's dashboard it adds booking tools. */
export function EventTeam({ e, host }: { e: { id: string; team?: { proId: string; businessName: string; category: ProCategory }[]; end: string }; host?: boolean }) {
  const { c } = useTheme();
  const waiting = useApp((s) => s.bookings.filter((b) => b.eventId === e.id && b.status === 'pending').length);
  const team = e.team ?? [];
  const ended = new Date(e.end).getTime() < Date.now();
  if (!host && team.length === 0) return null;
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="h2">{host ? 'Your team' : 'The crew'}</Txt>
        {host && !ended && <Pressable accessibilityRole="button" onPress={() => router.push(`/pros?event=${e.id}`)} hitSlop={8}><Txt v="bodyStrong" color={c.accent}>Find a pro</Txt></Pressable>}
      </Row>
      {team.map((m) => (
        <PressableScale key={m.proId} onPress={() => router.push(`/pros/${m.proId}`)} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, backgroundColor: c.surfaceAlt }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: proTint(m.category)[0], alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={PRO_ICON[m.category]} size={20} color={proTint(m.category)[1]} />
          </View>
          <View style={{ flex: 1 }}><Txt v="bodyStrong">{m.businessName}</Txt><Txt v="small" muted>{m.category}</Txt></View>
          <Ionicons name="chevron-forward" size={18} color={c.muted} />
        </PressableScale>
      ))}
      {host && team.length === 0 && <Txt muted>Book a DJ, planner, photographer or caterer for this event. They show on your event page once they accept.</Txt>}
      {host && waiting > 0 && <Pressable accessibilityRole="button" onPress={() => router.push('/pros/bookings?tab=sent')}><Txt v="small" color={c.accent}>{waiting} booking request{waiting === 1 ? '' : 's'} waiting for an answer</Txt></Pressable>}
    </View>
  );
}
