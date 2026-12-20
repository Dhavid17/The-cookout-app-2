import { useT } from '@/lib/i18n';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, IconBtn, Pill, Row, Txt, tap } from '@/components/ui';
import { FlyerArt } from '@/components/Flyer';
import { useApp } from '@/store/app';
import { useMore } from '@/store/more';
import { useTheme } from '@/theme/ThemeProvider';
import { flyerPalettes, fonts, palette } from '@/theme/tokens';
import { clock, fullDate, money2, timeRange } from '@/lib/format';
import { addToCalendar } from '@/services/calendar';

export default function TicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useApp((s) => s.tickets.find((x) => x.id === id));
  const e = useApp((s) => s.events.find((x) => x.id === t?.eventId));
  const me = useApp((s) => s.users.find((u) => u.id === s.meId));
  const { c } = useTheme();
  const tr = useT();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [back, setBack] = useState(true);
  const flip = useSharedValue(180);
  const sway = useSharedValue(0);
  useEffect(() => { sway.value = withRepeat(withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.sin) }), -1, true); }, [sway]);

  const cardW = Math.min(width - 48, 360);
  const cardH = cardW * 1.45;
  const front = useAnimatedStyle(() => ({ transform: [{ perspective: 1200 }, { rotateY: `${flip.value + (sway.value - 0.5) * 8}deg` }, { rotateX: `${(sway.value - 0.5) * 4}deg` }] }));
  const rear = useAnimatedStyle(() => ({ transform: [{ perspective: 1200 }, { rotateY: `${flip.value + 180 + (sway.value - 0.5) * 8}deg` }, { rotateX: `${(sway.value - 0.5) * 4}deg` }] }));
  const shadow = useAnimatedStyle(() => ({ transform: [{ scaleX: interpolate(Math.abs(Math.cos((flip.value * Math.PI) / 180)), [0, 1], [0.4, 1]) }] }));

  if (!t || !e) return null;
  const p = flyerPalettes[e.flyer.palette % flyerPalettes.length];
  const doFlip = () => { tap('medium'); const nb = !back; setBack(nb); flip.value = withSpring(nb ? 180 : 0, { damping: 14, stiffness: 90 }); };

  return (
    <View style={{ flex: 1, backgroundColor: palette.charcoal }}>
      <Row style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, justifyContent: 'space-between' }}>
        <IconBtn name="chevron-back" tone="glass" label="Back" onPress={() => router.back()} />
        <Txt v="h3" color={palette.paper}>{tr('Your ticket')}</Txt>
        <IconBtn name="information" tone="glass" label="Event details" onPress={() => router.push(`/event/${e.id}`)} />
      </Row>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Pressable onPress={doFlip} accessibilityLabel={back ? 'Show ticket details' : 'Show QR code'} style={{ width: cardW, height: cardH }}>
          {/* FRONT — event poster */}
          <Animated.View style={[styles.face, { width: cardW, height: cardH, backgroundColor: p.bg }, front]}>
            <FlyerArt motif={e.flyer.motif} bg={p.bg} ink={p.ink} accent={p.accent} w={cardW} h={cardH} />
            <View style={{ flex: 1, justifyContent: 'flex-end', padding: 24, gap: 6 }}>
              <Txt v="label" color={p.ink}>Admit · {t.kind === 'rsvp' ? 'RSVP' : 'Paid'}</Txt>
              <Txt v="display" color={p.ink} style={{ textTransform: 'uppercase' }}>{e.title}</Txt>
              <Txt v="bodyStrong" color={p.ink}>{fullDate(e.start)}</Txt>
              <Txt color={p.ink}>{timeRange(e.start, e.end)} · {e.venue.name}</Txt>
              <View style={{ height: 1, backgroundColor: p.ink, opacity: 0.3, marginVertical: 8 }} />
              {t.kind === 'paid' ? t.lines.map((l) => <Row key={l.itemId} style={{ justifyContent: 'space-between' }}><Txt color={p.ink}>{l.qty}× {l.name}</Txt><Txt v="bodyStrong" color={p.ink}>{money2(l.qty * l.unitPrice)}</Txt></Row>) : <Txt color={p.ink}>Free RSVP for {me?.name}</Txt>}
              {t.kind === 'paid' && <Row style={{ justifyContent: 'space-between' }}><Txt v="small" color={p.ink}>Paid incl. fees</Txt><Txt v="h3" color={p.ink}>{money2(t.total)}</Txt></Row>}
            </View>
          </Animated.View>
          {/* BACK — QR */}
          <Animated.View style={[styles.face, { width: cardW, height: cardH, backgroundColor: palette.cream, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 24 }, rear]}>
            <Txt v="label" color={palette.ash}>{tr('Show this at the door')}</Txt>
            <View style={{ padding: 16, backgroundColor: palette.white, borderRadius: 20 }}>
              <QRCode value={t.code} size={cardW * 0.58} color={palette.charcoal} backgroundColor={palette.white} />
            </View>
            <Txt v="mono" color={palette.charcoal} style={{ fontSize: 18, fontFamily: fonts.displayBold, letterSpacing: 3 }}>{t.code}</Txt>
            {!!t.slotStart && <Pill tone="ink" icon="time-outline" label={`Pickup at ${clock(t.slotStart)}`} />}
            {!!t.prepStatus && t.prepStatus !== 'collected' && <Pill tone={t.prepStatus === 'ready' ? 'green' : 'gold'} icon={t.prepStatus === 'ready' ? 'checkmark-circle' : 'flame-outline'} label={t.prepStatus === 'ready' ? tr('Ready for pickup') : tr('Being made')} />}
            {t.checkedInAt ? <Pill tone="green" icon="checkmark-circle" label="Checked in — enjoy!" /> : <Txt v="small" color={palette.ash} center>{e.title} · {me?.name}</Txt>}
            <View style={{ position: 'absolute', left: -14, top: cardH * 0.72, width: 28, height: 28, borderRadius: 14, backgroundColor: palette.charcoal }} />
            <View style={{ position: 'absolute', right: -14, top: cardH * 0.72, width: 28, height: 28, borderRadius: 14, backgroundColor: palette.charcoal }} />
          </Animated.View>
        </Pressable>
        <Animated.View style={[{ width: cardW * 0.8, height: 18, borderRadius: 50, backgroundColor: 'rgba(0,0,0,0.5)', marginTop: 18 }, shadow]} />
      </View>

      <View style={{ padding: 24, paddingBottom: insets.bottom + 20, gap: 10 }}>
        <Row gap={6} style={{ justifyContent: 'center' }}><Ionicons name="sync-outline" size={14} color={palette.paperDeep} /><Txt v="small" color={palette.paperDeep}>{tr('Tap the ticket to flip it')}</Txt></Row>
        {t.swap?.status === 'open' && (
          <View style={{ padding: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.08)', gap: 8 }}>
            <Txt v="small" color={palette.paper} center>Listed for swap. When someone takes it, you get {money2(t.total)} back and this QR code stops working.</Txt>
            <Button small kind="ghost" title="Keep my plate" onPress={() => useMore.getState().cancelSwap(t.id)} style={{ borderColor: 'rgba(255,255,255,0.25)' }} />
          </View>
        )}
        {t.kind === 'paid' && !t.swap && !t.refundedAt && !t.checkedInAt && !t.groupId && new Date(e.start).getTime() - Date.now() > 3600000 && (
          <Button kind="ghost" icon="swap-horizontal" title="Can’t make it? Swap at face value" onPress={() => useMore.getState().offerSwap(t.id)} style={{ borderColor: 'rgba(255,255,255,0.25)' }} />
        )}
        {!t.refundedAt && Platform.OS !== 'web' && (
          <Button kind="ghost" icon="wallet-outline" title={Platform.OS === 'ios' ? 'Add to Apple Wallet' : 'Save to Google Wallet'} onPress={() => useMore.getState().addToWallet(t.id)} style={{ borderColor: 'rgba(255,255,255,0.25)' }} />
        )}
        <Row gap={10}>
          <Button style={{ flex: 1 }} title={back ? tr('Show details') : tr('Show QR code')} kind="primary" icon={back ? 'document-text-outline' : 'qr-code-outline'} onPress={doFlip} />
          <IconBtn
            name="calendar-outline"
            tone="glass"
            size={52}
            label="Add to calendar"
            onPress={() => addToCalendar({
              title: t.slotStart ? `Pick up: ${e.title}` : e.title,
              start: t.slotStart ?? e.start,
              end: t.slotStart ? new Date(new Date(t.slotStart).getTime() + 3600000).toISOString() : e.end,
              location: `${e.venue.name}, ${e.venue.address}`,
              notes: `Ticket ${t.code}`,
            })}
          />
        </Row>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  face: { position: 'absolute', borderRadius: 28, overflow: 'hidden', backfaceVisibility: 'hidden' },
});
