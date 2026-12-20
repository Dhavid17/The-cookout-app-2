import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Flyer } from './Flyer';
import { IconBtn, Pill, PressableScale, Row, Txt } from './ui';
import { LiveDot } from './motion';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { clock, dayLabel, lowestPrice, money, platesLeft, allIn } from '@/lib/format';
import type { CookoutEvent } from '@/data/types';

export function useSaved(eventId: string) {
  const saved = useApp((s) => (s.saved[s.meId ?? ''] ?? []).includes(eventId));
  return [saved, () => useApp.getState().toggleSave(eventId)] as const;
}

export function SaveBtn({ eventId, tone = 'glass' }: { eventId: string; tone?: 'glass' | 'surface' }) {
  const [saved, toggle] = useSaved(eventId);
  const { c } = useTheme();
  return <IconBtn name={saved ? 'bookmark' : 'bookmark-outline'} color={saved ? c.accent : undefined} tone={tone} label={saved ? 'Remove from saved' : 'Save event'} onPress={toggle} />;
}

/** Compact row used in Board view, Search, Saved and host lists. */
export function EventRow({ e, right, onPress }: { e: CookoutEvent; right?: React.ReactNode; onPress?: () => void }) {
  const { c } = useTheme();
  const host = useApp((s) => s.users.find((u) => u.id === e.hostId));
  const left = platesLeft(e);
  return (
    <PressableScale onPress={onPress ?? (() => router.push(`/event/${e.id}`))} scaleTo={0.98} style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 10 }}>
      <View style={{ transform: [{ rotate: '-3deg' }] }}>
        <Flyer event={e} width={74} height={96} compact />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Row gap={6}>
          <Txt v="label" color={c.accent}>{dayLabel(e.start)} · {clock(e.start)}</Txt>
          {e.truck?.live && <LiveDot size={7} />}
        </Row>
        <Txt v="h3" numberOfLines={1}>{e.title}</Txt>
        <Txt v="small" muted numberOfLines={1}>{host?.groupName ?? host?.name} · {e.venue.name}</Txt>
        <Row gap={6} style={{ marginTop: 2 }}>
          <Pill tone="soft" label={lowestPrice(e) === 0 ? 'Free' : `From ${money(allIn(lowestPrice(e)))}`} />
          {e.items.length > 0 && left > 0 && left < 25 && <Pill tone="accent" label={`${left} left`} />}
          {e.items.length > 0 && left === 0 && <Pill tone="ink" label="Sold out" />}
          {e.isPrivate && <Pill tone="soft" icon="lock-closed" label="Private" />}
        </Row>
      </View>
      {right ?? <Ionicons name="chevron-forward" size={18} color={c.muted} />}
    </PressableScale>
  );
}
