/** Trust badges (ID checked, food paperwork checked) and the "friends going" strip. */
import React from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Row, Txt } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { BADGE_LABEL } from '@/store/more';
import type { Badge, User } from '@/data/types';

const BADGE_ICON: Record<Badge, keyof typeof Ionicons.glyphMap> = { cottage: 'home-outline', handler: 'restaurant-outline', truck: 'bus-outline', kitchen: 'storefront-outline' };

export function TrustBadges({ user, compact }: { user?: Pick<User, 'idVerified' | 'badges'> | null; compact?: boolean }) {
  const { c } = useTheme();
  if (!user || (!user.idVerified && !user.badges?.length)) return null;
  const items: { key: string; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
    ...(user.idVerified ? [{ key: 'id', icon: 'shield-checkmark' as const, label: 'ID verified' }] : []),
    ...(user.badges ?? []).map((b) => ({ key: b, icon: BADGE_ICON[b], label: BADGE_LABEL[b] })),
  ];
  const shown = compact ? items.slice(0, 2) : items;
  return (
    <Row gap={6} style={{ flexWrap: 'wrap' }} accessibilityLabel={`Checked by Cookout: ${items.map((i) => i.label).join(', ')}`}>
      {shown.map((i) => (
        <Row key={i.key} gap={4} style={{ paddingHorizontal: 8, height: 24, borderRadius: radius.pill, backgroundColor: 'rgba(46,125,79,0.12)' }}>
          <Ionicons name={i.icon} size={12} color={c.success} />
          <Txt v="small" style={{ fontSize: 11.5 }} color={c.success}>{i.label}</Txt>
        </Row>
      ))}
      {compact && items.length > 2 && <Txt v="small" muted>+{items.length - 2}</Txt>}
    </Row>
  );
}

export function FriendsGoing({ friends }: { friends: User[] }) {
  if (!friends.length) return null;
  const names = friends.slice(0, 2).map((f) => f.name.split(' ')[0]);
  const text = friends.length === 1 ? `${names[0]} is going` : friends.length === 2 ? `${names[0]} and ${names[1]} are going` : `${names[0]}, ${names[1]} and ${friends.length - 2} more friends are going`;
  return (
    <Row gap={10} accessibilityLabel={text}>
      <View style={{ flexDirection: 'row' }}>
        {friends.slice(0, 3).map((f, i) => <View key={f.id} style={{ marginLeft: i ? -10 : 0 }}><Avatar name={f.name} uri={f.avatarUri} size={28} ring /></View>)}
      </View>
      <Txt v="bodyStrong" style={{ flex: 1 }}>{text}</Txt>
    </Row>
  );
}

/** Stamp card: one dot per paid plate, full card = a free plate. */
export function LoyaltyCardView({ every, stamps, ready, hostName }: { every: number; stamps: number; ready: boolean; hostName: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 10, padding: 16, borderRadius: radius.lg, backgroundColor: ready ? c.accent : c.surfaceAlt }} accessibilityLabel={ready ? `Loyalty card full. Your next plate from ${hostName} is free.` : `Loyalty card: ${stamps} of ${every} plates. ${every - stamps} more for a free plate.`}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="bodyStrong" color={ready ? '#fff' : c.ink}>{ready ? 'Your next plate is free' : `Buy ${every}, get one free`}</Txt>
        <Txt v="small" color={ready ? '#fff' : c.muted}>{ready ? 'Use it at checkout' : `${stamps}/${every}`}</Txt>
      </Row>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {Array.from({ length: every }, (_, i) => (
          <View key={i} style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: ready ? '#fff' : c.accent, backgroundColor: i < stamps ? (ready ? '#fff' : c.accent) : 'transparent' }}>
            {i < stamps && <Ionicons name="checkmark" size={15} color={ready ? c.accent : '#fff'} />}
          </View>
        ))}
      </Row>
    </View>
  );
}
