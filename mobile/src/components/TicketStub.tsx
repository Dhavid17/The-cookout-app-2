import React from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Flyer } from './Flyer';
import { PressableScale, Pill, Row, Txt } from './ui';
import { useTheme } from '@/theme/ThemeProvider';
import { flyerPalettes } from '@/theme/tokens';
import { clock, dayLabel } from '@/lib/format';
import type { CookoutEvent, Ticket } from '@/data/types';

/** A torn-stub ticket card with perforation notches. */
export function TicketStub({ t, e, onPress }: { t: Ticket; e: CookoutEvent; onPress: () => void }) {
  const { c } = useTheme();
  const p = flyerPalettes[e.flyer.palette % flyerPalettes.length];
  const items = t.kind === 'rsvp' ? 'RSVP · Free' : t.lines.map((l) => `${l.qty}× ${l.name}`).join(', ');
  return (
    <PressableScale onPress={onPress} scaleTo={0.97} style={{ flexDirection: 'row', backgroundColor: c.surface, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
      <View style={{ padding: 10 }}><Flyer event={e} width={84} height={112} compact /></View>
      <View style={{ flex: 1, paddingVertical: 14, paddingRight: 8, gap: 4 }}>
        <Txt v="label" color={c.accent}>{dayLabel(e.start)} · {clock(e.start)}</Txt>
        <Txt v="h3" numberOfLines={2}>{e.title}</Txt>
        <Txt v="small" muted numberOfLines={1}>{items}</Txt>
        <Row gap={6} style={{ marginTop: 4 }}>
          {t.checkedInAt ? <Pill tone="green" icon="checkmark" label="Checked in" /> : e.status === 'cancelled' ? <Pill tone="ink" label="Cancelled · refunded" /> : <Pill tone="soft" icon="qr-code-outline" label="Tap for QR" />}
        </Row>
      </View>
      {/* perforation */}
      <View style={{ width: 54, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 2, borderStyle: 'dashed', borderColor: c.bg }}>
        <View style={{ position: 'absolute', top: -12, left: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: c.bg }} />
        <View style={{ position: 'absolute', bottom: -12, left: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: c.bg }} />
        <Ionicons name="qr-code" size={24} color={p.ink} />
      </View>
    </PressableScale>
  );
}
