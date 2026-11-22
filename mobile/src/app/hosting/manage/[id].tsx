import React, { useState } from 'react';
import { Platform, ScrollView, Share, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, Card, Chip, Empty, Field, Header, IconBtn, Pill, PressableScale, Row, Screen, Stat, Txt, tap } from '@/components/ui';
import { Flyer } from '@/components/Flyer';
import { ConfirmSheet, Sheet } from '@/components/Sheet';
import { statusPill } from '@/components/HostDashboard';
import { LiveDot } from '@/components/motion';
import { isFeatured, planAllows, useApp, useEvent, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { clock, fullDate, money2, relTime, revenue, sold, timeRange, ago } from '@/lib/format';

type Tab = 'overview' | 'guests' | 'requests' | 'volunteers' | 'orders';

export default function ManageEvent() {
  const { id, tab: initialTab, submitted } = useLocalSearchParams<{ id: string; tab?: Tab; submitted?: string }>();
  const e = useEvent(id);
  const me = useMe()!;
  const { c } = useTheme();
  const [tab, setTab] = useState<Tab>(initialTab ?? 'overview');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const [roleTitle, setRoleTitle] = useState('');
  const [roleShift, setRoleShift] = useState('');
  const [roleSlots, setRoleSlots] = useState('3');
  const [showSubmitted, setShowSubmitted] = useState(submitted === '1');
  const tickets = useApp((s) => s.tickets.filter((t) => t.eventId === id));
  const requests = useApp((s) => s.requests.filter((r) => r.eventId === id));
  const users = useApp((s) => s.users);
  if (!e) return null;

  const pendingReq = requests.filter((r) => r.status === 'pending');
  const checkedIn = tickets.filter((t) => t.checkedInAt).length;
  const ended = new Date(e.end).getTime() < Date.now();
  const canGuestList = planAllows(me.plan, 'guestList');
  const canVolunteers = planAllows(me.plan, 'volunteers');
  const canLiveRsvp = planAllows(me.plan, 'liveRsvp');
  const name = (uid: string) => users.find((u) => u.id === uid)?.name ?? 'Guest';

  const TABS: { key: Tab; label: string; badge?: number }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'guests', label: 'Guests' },
    ...(e.isPrivate || requests.length ? [{ key: 'requests' as Tab, label: 'Requests', badge: pendingReq.length }] : []),
    { key: 'volunteers', label: 'Volunteers' },
    ...(e.items.length ? [{ key: 'orders' as Tab, label: 'Orders' }] : []),
  ];

  const Locked = ({ what, plan }: { what: string; plan: string }) => (
    <Card tone="alt" style={{ gap: 8, alignItems: 'flex-start' }}>
      <Row gap={8}><Ionicons name="lock-closed" size={18} color={c.accent} /><Txt v="h3">{what} is on {plan}</Txt></Row>
      <Button small title="See plans" onPress={() => router.push('/hosting/plans')} />
    </Card>
  );

  return (
    <Screen>
      <Header title={e.title} sub={`${fullDate(e.start)} · ${timeRange(e.start, e.end)}`} right={<IconBtn name="eye-outline" label="View event page" onPress={() => router.push(`/event/${e.id}`)} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <View style={{ paddingHorizontal: 20, gap: 14 }}>
          <Row gap={14}>
            <Flyer event={e} width={92} height={120} compact />
            <View style={{ flex: 1, gap: 8 }}>
              <Row gap={6} style={{ flexWrap: 'wrap' }}>{statusPill(e.status)}{isFeatured(e) && <Pill tone="gold" icon="sparkles" label="Featured" />}{e.truck?.live && <Row gap={4}><LiveDot size={7} /><Txt v="small">Live GPS</Txt></Row>}</Row>
              {e.adminNote && e.status !== 'approved' && <Txt v="small" color={c.accent}>{e.adminNote}</Txt>}
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {e.status === 'approved' && !ended && <Button small kind="ink" title="Scan guests" icon="scan-outline" onPress={() => router.push(`/hosting/scan/${e.id}`)} />}
                {e.status !== 'cancelled' && !ended && <Button small kind="secondary" title="Edit" icon="create-outline" onPress={() => router.push(`/hosting/create?id=${e.id}`)} />}
              </Row>
            </View>
          </Row>
          {e.status !== 'cancelled' && !ended && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {e.category === 'Food Truck' && <Chip icon="radio-outline" label={e.truck?.live ? 'Sharing location' : 'Share live location'} active={e.truck?.live} onPress={() => router.push(`/hosting/live/${e.id}`)} />}
              {Platform.OS !== 'ios' && e.status === 'approved' && <Chip icon="rocket-outline" label={isFeatured(e) ? 'Boost active' : 'Promote'} onPress={() => router.push(`/hosting/promote/${e.id}`)} />}
              <Chip icon="share-outline" label="Share" onPress={() => Share.share({ message: `Come through! ${e.title} — https://the-cookout-92ffe.web.app/e/${e.id}` })} />
              <Chip icon="close-circle-outline" label="Cancel event" onPress={() => setCancelOpen(true)} />
            </ScrollView>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingVertical: 16 }}>
          {TABS.map((t) => <Chip key={t.key} label={t.badge ? `${t.label} · ${t.badge}` : t.label} active={tab === t.key} onPress={() => setTab(t.key)} />)}
        </ScrollView>

        <Animated.View key={tab} entering={FadeIn.duration(250)} style={{ paddingHorizontal: 20, gap: 12 }}>
          {tab === 'overview' && (
            <>
              <Row gap={10}>
                <Stat tone="accent" label={e.items.length ? 'Sales' : 'RSVPs'} value={e.items.length ? `$${revenue(e).toFixed(0)}` : String(e.rsvps.length)} sub={e.items.length ? `${sold(e)} sold` : `of ${e.capacity}`} />
                <Stat label="Checked in" value={`${checkedIn}`} sub={`of ${tickets.length} tickets`} />
              </Row>
              {e.items.map((it) => (
                <Card key={it.id} style={{ gap: 8 }}>
                  <Row style={{ justifyContent: 'space-between' }}><Txt v="h3">{it.name}</Txt><Txt v="bodyStrong">{money2(it.price)}</Txt></Row>
                  <View style={{ height: 10, backgroundColor: c.surfaceAlt, borderRadius: 5, overflow: 'hidden' }}>
                    <Animated.View entering={FadeIn.delay(200)} style={{ width: `${Math.min(100, (it.sold / Math.max(1, it.qty)) * 100)}%`, height: 10, backgroundColor: c.accent, borderRadius: 5 }} />
                  </View>
                  <Txt v="small" muted>{it.sold} of {it.qty} sold · {money2(it.sold * it.price)}</Txt>
                </Card>
              ))}
              {e.items.length === 0 && (canLiveRsvp ? (
                <Card style={{ gap: 6 }}>
                  <Row gap={8}><LiveDot size={8} /><Txt v="h3">Live RSVPs</Txt></Row>
                  {e.rsvps.length === 0 ? <Txt muted>No RSVPs yet. Share your flyer to get the word out.</Txt> : e.rsvps.map((u) => <Row key={u} gap={10} style={{ paddingVertical: 4 }}><Avatar name={name(u)} size={30} /><Txt>{name(u)}</Txt></Row>)}
                </Card>
              ) : <Locked what="Live RSVP tracking" plan="Silver" />)}
              {e.items.length > 0 && <Txt v="small" muted>Money from plate sales is paid out to your bank after the event{me.stripeConnected ? '.' : ' — connect your bank in Payouts.'}</Txt>}
            </>
          )}

          {tab === 'guests' && (canGuestList ? (
            tickets.length === 0 ? <Empty icon="people-outline" title="No guests yet" body="People who buy plates or RSVP will show up here." /> : (
              <>
                <Txt v="label" muted>{checkedIn}/{tickets.length} checked in</Txt>
                {tickets.map((t, i) => (
                  <Animated.View key={t.id} entering={FadeInDown.delay(i * 30)}>
                    <Row gap={12} style={{ paddingVertical: 8 }}>
                      <Avatar name={name(t.userId)} size={40} />
                      <View style={{ flex: 1 }}>
                        <Txt v="h3">{name(t.userId)}</Txt>
                        <Txt v="small" muted>{t.kind === 'rsvp' ? 'RSVP' : t.lines.map((l) => `${l.qty}× ${l.name}`).join(', ')}</Txt>
                      </View>
                      {t.checkedInAt ? <Pill tone="green" icon="checkmark" label={clock(t.checkedInAt)} /> : (
                        <Button small kind="secondary" title="Check in" onPress={() => { useApp.getState().checkIn(e.id, t.code); tap('success'); }} />
                      )}
                    </Row>
                  </Animated.View>
                ))}
              </>
            )
          ) : <Locked what="The guest list" plan="Platinum" />)}

          {tab === 'requests' && (
            requests.length === 0 ? <Empty icon="hand-left-outline" title="No requests" body="When someone asks to come, you’ll get a notification." /> : requests.map((r) => (
              <Card key={r.id} style={{ gap: 10 }}>
                <Row gap={10}>
                  <Avatar name={name(r.userId)} size={40} />
                  <View style={{ flex: 1 }}><Txt v="h3">{name(r.userId)}</Txt><Txt v="small" muted>{ago(r.createdAt)}</Txt></View>
                  {r.status !== 'pending' && <Pill tone={r.status === 'accepted' ? 'green' : 'ink'} label={r.status === 'accepted' ? 'Accepted' : 'Declined'} />}
                </Row>
                {!!r.note && <Txt>“{r.note}”</Txt>}
                {r.status === 'pending' && (
                  <Row gap={10}>
                    <Button style={{ flex: 1 }} small title="Accept" icon="checkmark" onPress={() => { tap('success'); useApp.getState().respondRequest(r.id, true); }} />
                    <Button style={{ flex: 1 }} small kind="secondary" title="Decline" onPress={() => useApp.getState().respondRequest(r.id, false)} />
                  </Row>
                )}
              </Card>
            ))
          )}

          {tab === 'volunteers' && (canVolunteers ? (
            <>
              {e.volunteerRoles.length === 0 && <Empty icon="hand-right-outline" title="No volunteer roles yet" body="Post roles and shifts — guests can offer to lend a hand from your event page." />}
              {e.volunteerRoles.map((r) => (
                <Card key={r.id} style={{ gap: 8 }}>
                  <Row style={{ justifyContent: 'space-between' }}><Txt v="h3">{r.title}</Txt><Pill tone={r.takenBy.length >= r.slots ? 'green' : 'soft'} label={`${r.takenBy.length}/${r.slots}`} /></Row>
                  <Txt v="small" muted>{r.shift}</Txt>
                  {r.takenBy.map((u) => <Row key={u} gap={8}><Avatar name={name(u)} size={26} /><Txt>{name(u)}</Txt><View style={{ flex: 1 }} /><IconBtn name="chatbubble-outline" size={32} label={`Message ${name(u)}`} onPress={() => router.push(`/chat/${useApp.getState().openThread(u)}`)} /></Row>)}
                </Card>
              ))}
              {!ended && <Button kind="ghost" icon="add" title="Add a volunteer role" onPress={() => setRoleOpen(true)} />}
            </>
          ) : <Locked what="Volunteer roles" plan="Platinum" />)}

          {tab === 'orders' && (
            tickets.filter((t) => t.kind === 'paid').length === 0 ? <Empty icon="receipt-outline" title="No orders yet" body="Orders appear here the moment a guest pays." /> :
              tickets.filter((t) => t.kind === 'paid').map((t) => (
                <Card key={t.id} style={{ gap: 6 }}>
                  <Row style={{ justifyContent: 'space-between' }}><Txt v="h3">{name(t.userId)}</Txt><Txt v="bodyStrong">{money2(t.subtotal)}</Txt></Row>
                  <Txt v="small" muted>{t.lines.map((l) => `${l.qty}× ${l.name}`).join(', ')} · {ago(t.createdAt)}</Txt>
                  <Txt v="mono" style={{ fontSize: 12 }}>{t.code}</Txt>
                </Card>
              ))
          )}
        </Animated.View>
      </ScrollView>

      <ConfirmSheet visible={cancelOpen} onClose={() => setCancelOpen(false)} danger title="Cancel this event?" body={`Everyone with a ticket or RSVP gets notified${e.items.length ? ' and paid plates are refunded automatically' : ''}. This can’t be undone.`} confirm="Cancel event" onConfirm={() => { useApp.getState().cancelEvent(e.id); tap('warning'); }} />
      <Sheet visible={roleOpen} onClose={() => setRoleOpen(false)} title="New volunteer role">
        <Field label="Role" value={roleTitle} onChangeText={setRoleTitle} placeholder="e.g. Fry station" />
        <Field label="Shift" value={roleShift} onChangeText={setRoleShift} placeholder="e.g. 3:00 – 6:00 PM" />
        <Field label="How many people" value={roleSlots} onChangeText={(t) => setRoleSlots(t.replace(/\D/g, ''))} keyboardType="number-pad" />
        <Button title="Post role" disabled={!roleTitle.trim() || !roleShift.trim() || !Number(roleSlots)} onPress={() => { useApp.getState().addVolunteerRole(e.id, { title: roleTitle.trim(), shift: roleShift.trim(), slots: Number(roleSlots) }); setRoleOpen(false); setRoleTitle(''); setRoleShift(''); tap('success'); }} />
      </Sheet>
      <Sheet visible={showSubmitted} onClose={() => setShowSubmitted(false)}>
        <Animated.View entering={ZoomIn.springify()} style={{ alignItems: 'center', gap: 10, paddingVertical: 10 }}>
          <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="paper-plane" size={34} color="#FFF9F0" /></View>
          <Txt v="h1" center>Sent for review</Txt>
          <Txt muted center>We’ll check your flyer and let you know — usually within a few hours. You can keep editing in the meantime.</Txt>
        </Animated.View>
        <Button title="Got it" kind="ink" onPress={() => setShowSubmitted(false)} />
      </Sheet>
    </Screen>
  );
}
