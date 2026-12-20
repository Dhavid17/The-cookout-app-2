import { useT } from '@/lib/i18n';
import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, ZoomIn, useAnimatedStyle, withSequence, withSpring } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Chip, Divider, IconBtn, Row, Txt, tap } from '@/components/ui';
import { EmberField } from '@/components/motion';
import { useApp, useEvent } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';
import { money2, SERVICE_FEE, fullDate, clock, allIn, salePrice, lastCallPct } from '@/lib/format';
import { useLoyalty, useMore } from '@/store/more';
import { ToggleRow } from '@/components/ui';
import { usePay } from '@/services/payments';
import { localAlert } from '@/services/notifications';
import { addToCalendar } from '@/services/calendar';
import { DietChips, SlotPicker } from '@/components/Extras';
import type { CookoutEvent, Ticket } from '@/data/types';

export default function Checkout() {
  const { id, group } = useLocalSearchParams<{ id: string; group?: string }>();
  const e = useEvent(id);
  const card = useLoyalty(e?.hostId);
  const [useReward, setUseReward] = useState(false);
  const groupInfo = useMore((s) => s.groups.find((g) => g.id === group));
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const pay = usePay();
  const t = useT();
  const [qty, setQty] = useState<Record<string, number>>(() => (e?.items[0] ? { [e.items[0].id]: 1 } : {}));
  const [donation, setDonation] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<Ticket | null>(null);
  const [pendingTicketId, setPendingTicketId] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | undefined>(() => e?.pickupSlots?.find((s) => s.taken < s.capacity)?.id);
  if (!e) return null;
  const hasSlots = !!e.pickupSlots?.some((s) => s.taken < s.capacity);

  const count = Object.values(qty).reduce((a, b) => a + b, 0);
  const lc = lastCallPct(e);
  const picked = e.items.filter((i) => (qty[i.id] ?? 0) > 0);
  const rewarding = useReward && !!card?.ready && picked.length > 0;
  const reward = rewarding ? Math.min(...picked.map((i) => salePrice(i.price, e))) : 0;
  const subtotal = e.items.reduce((a, i) => a + (qty[i.id] ?? 0) * salePrice(i.price, e), 0) + donation - reward;
  const me = useApp.getState().users.find((u) => u.id === useApp.getState().meId);
  const credit = (me?.feeCredits ?? 0) > 0 && count > 0 ? SERVICE_FEE : 0;
  const fee = count * SERVICE_FEE - credit;
  const total = subtotal + fee;

  const submit = async () => {
    setBusy(true); setErr('');
    if (hasSlots && !slot) { setErr('Pick a pickup time first.'); setBusy(false); return; }
    const lines = Object.entries(qty).filter(([, q]) => q > 0).map(([itemId, q]) => ({ itemId, qty: q }));
    const r = await pay({ kind: 'order', amount: total, label: e.title, eventId: e.id, lines, donation, ...(hasSlots && slot ? { slotId: slot } : {}), ...(rewarding ? { useReward: true } : {}), ...(groupInfo ? { groupId: groupInfo.id } : {}) });
    setBusy(false);
    if (!r.ok) { if (!r.cancelled) setErr(r.error); return; }
    if (!r.demo) {
      // Live: Stripe confirmed the charge; the server webhook creates the ticket (id pi_<payment id>) in a moment.
      tap('success');
      setPendingTicketId(`pi_${r.paymentIntentId}`);
      return;
    }
    const t = useApp.getState().purchase(e.id, Object.entries(qty).map(([itemId, q]) => ({ itemId, qty: q })), donation, hasSlots ? slot : undefined, { useReward: rewarding, groupId: groupInfo?.id });
    if (!t) { setErr('That pickup time just filled up. Pick another one.'); return; }
    if (t) { tap('success'); setDone(t); localAlert('You’re all set 🔥', `${count} item${count > 1 ? 's' : ''} for ${e.title}. Show your QR at the door.`, `/ticket/${t.id}`); }
  };

  if (pendingTicketId) return <PendingSuccess ticketId={pendingTicketId} event={e} />;
  if (done) return <Success ticket={done} event={e} />;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Row style={{ padding: 20, paddingTop: insets.top + 10, justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Txt v="label" muted>{t('Checkout')}</Txt>
          <Txt v="h1" numberOfLines={1}>{e.title}</Txt>
          <Txt v="small" muted>{fullDate(e.start)} · {clock(e.start)}</Txt>
        </View>
        <IconBtn name="close" label="Close" onPress={() => router.back()} />
      </Row>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}>
        {e.items.map((it) => {
          const left = it.qty - it.sold;
          const q = qty[it.id] ?? 0;
          const set = (n: number) => { tap(); setQty({ ...qty, [it.id]: Math.max(0, Math.min(left, Math.min(10, n))) }); };
          return (
            <Card key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: left === 0 ? 0.5 : 1 }}>
              <View style={{ flex: 1 }}>
                <Txt v="h3">{it.name}</Txt>
                <Txt v="small" muted>{money2(allIn(salePrice(it.price, e)))} incl. fees{lc ? ` (${lc}% off)` : ''} · {left === 0 ? 'Sold out' : `${left} left`}</Txt>
                <View style={{ marginTop: 6 }}><DietChips item={it} small /></View>
              </View>
              <Row gap={4} style={{ backgroundColor: c.surfaceAlt, borderRadius: 999, padding: 4 }}>
                <Stepper icon="remove" onPress={() => set(q - 1)} disabled={q === 0} label={`Fewer ${it.name}`} />
                <Animated.View key={q} entering={ZoomIn.springify()}><Txt v="h3" style={{ minWidth: 26, textAlign: 'center' }}>{q}</Txt></Animated.View>
                <Stepper icon="add" onPress={() => set(q + 1)} disabled={q >= left || q >= 10} label={`More ${it.name}`} />
              </Row>
            </Card>
          );
        })}

        {!!e.pickupSlots?.length && (
          <Card style={{ gap: 10 }}>
            <Row gap={8}><Ionicons name="time-outline" size={18} color={c.accent} /><Txt v="h3">{t('Pickup time')}</Txt></Row>
            <Txt v="small" muted>Your order is packed and waiting for you in this window.</Txt>
            <SlotPicker slots={e.pickupSlots} value={slot} onChange={setSlot} />
          </Card>
        )}

        {groupInfo && (
          <Card tone="alt" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Ionicons name="people" size={20} color={c.accent} />
            <Txt style={{ flex: 1 }}>Paying for your plates in <Txt v="bodyStrong">{groupInfo.name}</Txt>. Everyone picks up together.</Txt>
          </Card>
        )}

        {card?.ready && (
          <Card style={{ gap: 4 }}>
            <ToggleRow icon="gift-outline" title={t('Use my free plate')} sub="Your loyalty card is full. The cheapest plate in this order is on the house." value={useReward} onChange={setUseReward} />
          </Card>
        )}

        {e.donations && (
          <Card style={{ gap: 10 }}>
            <Row gap={8}><Ionicons name="heart" size={18} color={c.accent} /><Txt v="h3">{t('Add a donation')}</Txt></Row>
            <Txt v="small" muted>100% goes to the host’s cause.</Txt>
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              {[0, 5, 10, 25].map((d) => <Chip key={d} label={d === 0 ? 'None' : `$${d}`} active={donation === d} onPress={() => setDonation(d)} />)}
            </Row>
          </Card>
        )}

        <Card tone="alt" style={{ gap: 10 }}>
          <Line label={t('Subtotal')} value={money2(subtotal + reward)} />
          {reward > 0 && <Line label={t('Loyalty reward')} value={`−${money2(reward)}`} />}
          {credit > 0 && <Line label={t('Bring-a-friend credit')} value="1 fee waived" />}
          <Line label={`Service fee (${count} × ${money2(SERVICE_FEE)})`} value={money2(fee + credit)} />
          <Divider />
          <Line label={t('Total')} value={money2(total)} bold />
        </Card>
        <Row gap={8} style={{ justifyContent: 'center' }}>
          <Ionicons name="lock-closed" size={13} color={c.muted} />
          <Txt v="small" muted>Secure card payment by Stripe. Apple Pay & Google Pay supported.</Txt>
        </Row>
        {!!err && <Txt color={c.danger} center>{err}</Txt>}
      </ScrollView>
      <View style={{ padding: 20, paddingBottom: insets.bottom + 16, borderTopWidth: 1, borderColor: c.line }}>
        <Button title={count === 0 && !donation ? t('Pick at least one') : `${t('Pay')} ${money2(total)}`} icon="card-outline" disabled={count === 0 && !donation} loading={busy} onPress={submit} />
      </View>
    </View>
  );
}

function Stepper({ icon, onPress, disabled, label }: { icon: 'add' | 'remove'; onPress: () => void; disabled?: boolean; label: string }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityLabel={label} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: disabled ? 'transparent' : c.ink, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={18} color={disabled ? c.muted : c.bg} />
    </Pressable>
  );
}

function Line({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return <Row style={{ justifyContent: 'space-between' }}><Txt v={bold ? 'h3' : 'body'} muted={!bold}>{label}</Txt><Txt v={bold ? 'h2' : 'bodyStrong'}>{value}</Txt></Row>;
}

/** Live payments: wait for the webhook to issue the ticket, then show the normal success screen. */
function PendingSuccess({ ticketId, event }: { ticketId: string; event: CookoutEvent }) {
  const ticket = useApp((s) => s.tickets.find((t) => t.id === ticketId));
  const { c } = useTheme();
  if (ticket) return <Success ticket={ticket} event={event} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>
      <Animated.View entering={ZoomIn.springify()}><Ionicons name="card" size={64} color={c.success} /></Animated.View>
      <Txt v="h1" center>Payment received</Txt>
      <Txt muted center>Issuing your QR code… this takes a few seconds. You’ll also get a notification when it’s ready.</Txt>
      <Button kind="ghost" title="I’ll check Tickets later" onPress={() => router.replace('/tickets')} />
    </View>
  );
}

function Success({ ticket, event }: { ticket: Ticket; event: CookoutEvent }) {
  const insets = useSafeAreaInsets();
  const start = ticket.slotStart ?? event.start;
  const end = ticket.slotStart ? new Date(new Date(ticket.slotStart).getTime() + 3600000).toISOString() : event.end;
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: withSequence(withSpring('-12deg'), withSpring('6deg'), withSpring('0deg')) }] }));
  return (
    <View style={{ flex: 1, backgroundColor: palette.collard }}>
      <EmberField count={30} color={palette.mustard} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 16 }}>
        <Animated.View entering={ZoomIn.springify().damping(9)} style={[{ width: 130, height: 130, borderRadius: 65, backgroundColor: palette.cream, alignItems: 'center', justifyContent: 'center' }, a]}>
          <Ionicons name="restaurant" size={56} color={palette.collard} />
        </Animated.View>
        <Animated.View entering={FadeIn.delay(300)} style={{ alignItems: 'center', gap: 8 }}>
          <Txt v="hero" color={palette.cream} center>Plate{'\n'}secured.</Txt>
          <Txt color={palette.cream} center style={{ opacity: 0.9 }}>
            {ticket.slotStart ? `Pick up at ${clock(ticket.slotStart)}. ` : ''}Your QR code is in Tickets. Show it at the door and they’ll check you in.
          </Txt>
        </Animated.View>
      </View>
      <View style={{ padding: 24, paddingBottom: insets.bottom + 20, gap: 10 }}>
        <Button kind="ink" title="View my ticket" icon="qr-code-outline" onPress={() => router.replace(`/ticket/${ticket.id}`)} />
        <Button kind="secondary" title="Add to calendar" icon="calendar-outline" onPress={() => addToCalendar({ title: ticket.slotStart ? `Pick up: ${event.title}` : event.title, start, end, location: `${event.venue.name}, ${event.venue.address}`, notes: `Order ${ticket.code}` })} />
        <Button kind="ghost" title="Done" onPress={() => router.back()} style={{ borderColor: 'rgba(255,249,240,0.4)' }} />
      </View>
    </View>
  );
}
