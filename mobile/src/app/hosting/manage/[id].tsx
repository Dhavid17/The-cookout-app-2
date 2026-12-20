import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, Share, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { format } from 'date-fns';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, Card, Chip, Empty, Field, Header, IconBtn, Pill, PressableScale, Row, Screen, Stat, Txt, tap } from '@/components/ui';
import { Flyer } from '@/components/Flyer';
import { ConfirmSheet, Sheet, SheetAction } from '@/components/Sheet';
import { Body, Headline, Kicker, OnTopCard, OnTopStamp, Pill as PosterPill, POSTER, PosterBar, RoundIcon, usePoster } from '@/components/poster';
import { boostProgress } from '@/lib/boost';
import { statusPill } from '@/components/HostDashboard';
import { LiveDot } from '@/components/motion';
import { HostVolunteers } from '@/components/Volunteers';
import { EventTeam } from '@/components/Pros';
import { BOOST_OPTIONS, isFeatured, isTruckOut, planAllows, useApp, useEvent, useMe } from '@/store/app';
import { useMore } from '@/store/more';
import { useCommunity } from '@/store/community';
import { useTheme } from '@/theme/ThemeProvider';
import { clock, fullDate, money2, relTime, revenue, shortClock, sinceWords, sold, timeRange, ago } from '@/lib/format';

type Tab = 'overview' | 'prep' | 'insights' | 'guests' | 'requests' | 'volunteers' | 'orders';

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
  const [restockId, setRestockId] = useState<string | null>(null);
  const [restockQty, setRestockQty] = useState('20');
  const [menuOpen, setMenuOpen] = useState(false);
  const [lcOpen, setLcOpen] = useState(false);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [weeks, setWeeks] = useState(4);
  const P = usePoster('white');
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const saves = useApp((s) => Object.values(s.saved).filter((l) => l.includes(id ?? '')).length);
  const followers = useApp((s) => s.users.filter((u) => u.following?.includes(s.meId ?? '')).length);
  const tickets = useApp((s) => s.tickets.filter((t) => t.eventId === id));
  const requests = useApp((s) => s.requests.filter((r) => r.eventId === id));
  const users = useApp((s) => s.users);
  if (!e) return null;

  const pendingReq = requests.filter((r) => r.status === 'pending');
  const waiting = e.waitlistCount ?? e.waitlist?.length ?? 0;
  const checkedIn = tickets.filter((t) => t.checkedInAt).length;
  const ended = new Date(e.end).getTime() < Date.now();
  const canGuestList = planAllows(me.plan, 'guestList');
  const canVolunteers = planAllows(me.plan, 'volunteers');
  const canLiveRsvp = planAllows(me.plan, 'liveRsvp');
  const name = (uid: string) => users.find((u) => u.id === uid)?.name ?? 'Guest';

  const TABS: { key: Tab; label: string; badge?: number }[] = [
    { key: 'overview', label: 'Overview' },
    ...(e.pickupSlots?.length ? [{ key: 'prep' as Tab, label: 'Prep schedule' }] : []),
    { key: 'insights', label: 'Insights' },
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

  const featured = isFeatured(e);
  const live = e.status === 'approved' && !ended;
  const pinProgress = featured ? boostProgress(Date.now(), new Date(e.featuredFrom ?? e.createdAt).getTime(), new Date(e.featuredUntil!).getTime()) : null;
  const pinThroughEvent = featured && new Date(e.featuredUntil!).getTime() >= new Date(e.end).getTime() - 60_000;
  const totalPlates = e.items.reduce((a, i) => a + i.qty, 0);
  const cheapestBoost = Math.min(...BOOST_OPTIONS.map((o) => o.price));
  const truckOut = isTruckOut(e);
  const kicker = `${(e.venue.name || 'Venue TBA').split(/[,·]/)[0]} · ${format(new Date(e.start), 'EEE, MMM d')} · ${shortClock(e.start)} to ${shortClock(e.end)}`;

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + (live ? 120 : 40) }}>
        <PosterBar title="Your event" color={P.ink} right={<RoundIcon name={Platform.OS === 'ios' ? 'ellipsis-horizontal' : 'ellipsis-vertical'} color={P.ink} onPress={() => setMenuOpen(true)} label="More" />} />
        <View style={{ paddingHorizontal: 20, gap: 8 }}>
          <Kicker color={P.muted} size={12}>{kicker}</Kicker>
          <Headline color={P.ink} size={64}>{e.title}</Headline>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>{e.status !== 'approved' && statusPill(e.status)}{ended && <Pill tone="soft" label="Ended" />}</Row>
          {e.adminNote && e.status !== 'approved' && <Txt v="small" color={c.accent}>{e.adminNote}</Txt>}
          <View style={{ flexDirection: 'row', gap: 44, marginTop: 6 }}>
            <View>
              <Headline color={P.ink} size={68}>{e.items.length ? sold(e) : e.rsvps.length}</Headline>
              <Body color={P.muted} size={15}>{e.items.length ? `of ${totalPlates} plates sold` : `of ${e.capacity} going`}</Body>
            </View>
            {e.items.length > 0 && (
              <View>
                <Headline color={P.ink} size={68}>${revenue(e).toFixed(0)}</Headline>
                <Body color={P.muted} size={15}>in sales</Body>
              </View>
            )}
          </View>
        </View>

        <View style={{ padding: 20, gap: 14 }}>
          {e.category === 'Food Truck' && !ended && e.status === 'approved' && (
            <Pressable onPress={() => router.push(`/hosting/live/${e.id}`)} accessibilityRole="button"
              style={{ borderWidth: 1, borderColor: P.line, borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {truckOut ? <LiveDot size={11} color={POSTER.hot} /> : <Ionicons name="radio-outline" size={22} color={P.ink} />}
              <View style={{ flex: 1 }}>
                <Body color={P.ink} bold size={17}>{truckOut ? 'You’re on the map' : 'Show people where you are'}</Body>
                <Body color={P.muted} size={14}>{truckOut ? `${e.truck!.mode === 'gps' ? 'Live' : 'Pinned'} · updated ${sinceWords(e.truck!.updatedAt)}` : 'Share where the truck is, or drop a pin'}</Body>
              </View>
              <Ionicons name="chevron-forward" size={20} color={P.ink} />
            </Pressable>
          )}
          {featured && pinProgress && (
            <View style={{ borderWidth: 1, borderColor: P.line, borderRadius: 22, padding: 16, gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <OnTopStamp size={64} rotate={-8} />
                <View style={{ flex: 1 }}>
                  <Body color={P.ink} bold size={18}>On top of Discover</Body>
                  <Body color={P.muted} size={15}>Day {pinProgress.day} of {pinProgress.total}{pinThroughEvent ? ' · through your event' : ''}</Body>
                </View>
              </View>
              <View accessibilityLabel={`${Math.round(pinProgress.fraction * 100)} percent done`} style={{ height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: P.line, flexDirection: 'row' }}>
                <View style={{ width: `${pinProgress.fraction * 100}%`, backgroundColor: P.accent, borderRadius: 6 }} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <Body color={P.muted} size={15}>Ends {format(new Date(e.featuredUntil!), 'EEE d')} at {format(new Date(e.featuredUntil!), 'h a')}</Body>
                {Platform.OS !== 'ios' && live && !pinThroughEvent && <PosterPill small accent={P.bg} ink={P.ink} title="Add days" onPress={() => router.push(`/hosting/promote/${e.id}`)} />}
              </View>
            </View>
          )}
          {!featured && live && Platform.OS !== 'ios' && (
            <View style={{ borderRadius: 22, backgroundColor: POSTER.soft, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Body color={POSTER.ink} bold size={18}>Advertise this event</Body>
                <Body color={POSTER.ink} size={14}>Shown first on Discover and in search · from ${cheapestBoost.toFixed(2)}, once</Body>
              </View>
              <PosterPill small title="Advertise" onPress={() => router.push(`/hosting/promote/${e.id}`)} />
            </View>
          )}
        </View>

        {e.status !== 'cancelled' && (
          <View style={{ backgroundColor: POSTER.soft, marginHorizontal: 16, borderRadius: 26, padding: 20, gap: 12 }}>
            <Kicker color={POSTER.ink} size={12}>What guests see</Kicker>
            <OnTopCard event={e} width={Math.min(width - 72, 440)} stamp={featured} onPress={() => router.push(`/event/${e.id}`)} />
            <Body color={POSTER.ink} size={15}>{featured ? 'First on Discover, for everyone browsing.' : 'How your flyer shows up on Discover. Tap to see the full page.'}</Body>
          </View>
        )}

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
              <Card style={{ gap: 10 }}><EventTeam e={e} host /></Card>
              {waiting > 0 && !ended && (
                <Card tone="alt" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <Ionicons name="notifications" size={20} color={c.accent} />
                  <Txt style={{ flex: 1 }}><Txt v="bodyStrong">{waiting} {waiting === 1 ? 'person is' : 'people are'} waiting.</Txt> Add more and they’re notified right away.</Txt>
                </Card>
              )}
              {e.items.map((it) => (
                <Card key={it.id} style={{ gap: 8 }}>
                  <Row style={{ justifyContent: 'space-between' }}><Txt v="h3">{it.name}</Txt><Txt v="bodyStrong">{money2(it.price)}</Txt></Row>
                  <View style={{ height: 10, backgroundColor: c.surfaceAlt, borderRadius: 5, overflow: 'hidden' }}>
                    <Animated.View entering={FadeIn.delay(200)} style={{ width: `${Math.min(100, (it.sold / Math.max(1, it.qty)) * 100)}%`, height: 10, backgroundColor: c.accent, borderRadius: 5 }} />
                  </View>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt v="small" muted>{it.sold} of {it.qty} sold · {money2(it.sold * it.price)}</Txt>
                    {!ended && e.status !== 'cancelled' && <Button small kind={it.sold >= it.qty ? 'primary' : 'ghost'} icon="add" title="Add more" onPress={() => { setRestockQty('20'); setRestockId(it.id); }} />}
                  </Row>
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

          {tab === 'prep' && !!e.pickupSlots?.length && (
            <>
              <Txt muted>What to have packed for each pickup window.</Txt>
              {e.pickupSlots.map((sl) => {
                const orders = tickets.filter((t) => t.slotId === sl.id);
                const plates = new Map<string, number>();
                orders.forEach((t) => t.lines.forEach((l) => plates.set(l.name, (plates.get(l.name) ?? 0) + l.qty)));
                const pct = sl.taken / Math.max(1, sl.capacity);
                return (
                  <Card key={sl.id} style={{ gap: 8 }}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Txt v="h3">{clock(sl.start)}</Txt>
                      <Pill tone={pct >= 1 ? 'accent' : 'soft'} label={`${sl.taken}/${sl.capacity} orders`} />
                    </Row>
                    <View style={{ height: 8, backgroundColor: c.surfaceAlt, borderRadius: 4, overflow: 'hidden' }}>
                      <View style={{ width: `${Math.min(100, pct * 100)}%`, height: 8, backgroundColor: pct >= 1 ? c.accent : c.success }} />
                    </View>
                    {plates.size > 0 ? (
                      <Txt v="small">{[...plates].map(([n, q]) => `${q}× ${n}`).join('  ·  ')}</Txt>
                    ) : <Txt v="small" muted>{sl.taken ? `${sl.taken} order${sl.taken > 1 ? 's' : ''} booked — see Orders for names.` : 'Nothing booked yet.'}</Txt>}
                  </Card>
                );
              })}
            </>
          )}

          {tab === 'insights' && (() => {
            const paid = tickets.filter((t) => t.kind === 'paid');
            const units = sold(e);
            const stock = e.items.reduce((a, i) => a + i.qty, 0);
            const top = [...e.items].sort((a, b) => b.sold * b.price - a.sold * a.price)[0];
            const peak = [...(e.pickupSlots ?? [])].sort((a, b) => b.taken - a.taken)[0];
            const repeat = new Set(useApp.getState().tickets.filter((t) => t.eventId !== e.id && paid.some((p) => p.userId === t.userId) && useApp.getState().events.find((x) => x.id === t.eventId)?.hostId === e.hostId).map((t) => t.userId)).size;
            const avgOrder = paid.length ? paid.reduce((a, t) => a + t.subtotal, 0) / paid.length : 0;
            return (
              <>
                <Row gap={10}>
                  <Stat tone="accent" label="Sell-through" value={stock ? `${Math.round((units / stock) * 100)}%` : '—'} sub={`${units} of ${stock}`} />
                  <Stat label="Avg order" value={paid.length ? money2(avgOrder) : '—'} sub={`${paid.length} orders here`} />
                </Row>
                <Row gap={10}>
                  <Stat label="Saves" value={String(saves)} sub="bookmarked it" />
                  <Stat label="Followers" value={String(followers)} sub="hear about new flyers" />
                </Row>
                {top && (
                  <Card style={{ gap: 10 }}>
                    <Txt v="label" muted>Revenue by item</Txt>
                    {e.items.map((it) => {
                      const r = it.sold * it.price; const max = Math.max(1, ...e.items.map((x) => x.sold * x.price));
                      return (
                        <View key={it.id} style={{ gap: 4 }}>
                          <Row style={{ justifyContent: 'space-between' }}><Txt v="bodyStrong">{it.name}{it.id === top.id ? '  🔥' : ''}</Txt><Txt>{money2(r)}</Txt></Row>
                          <View style={{ height: 8, backgroundColor: c.surfaceAlt, borderRadius: 4, overflow: 'hidden' }}>
                            <Animated.View entering={FadeIn.delay(150)} style={{ width: `${(r / max) * 100}%`, height: 8, backgroundColor: it.id === top.id ? c.accent : c.ink, borderRadius: 4 }} />
                          </View>
                        </View>
                      );
                    })}
                  </Card>
                )}
                <Card tone="alt" style={{ gap: 6 }}>
                  <Txt v="label" muted>What this tells you</Txt>
                  {top && <Txt>• <Txt v="bodyStrong">{top.name}</Txt> is your best seller — lead your next flyer with it.</Txt>}
                  {peak && peak.taken > 0 && <Txt>• Busiest pickup is <Txt v="bodyStrong">{clock(peak.start)}</Txt> — have extra hands ready then.</Txt>}
                  {stock > 0 && units / stock > 0.85 && <Txt>• You’re close to selling out. Next time, cook a little more.</Txt>}
                  {repeat > 0 && <Txt>• {repeat} guest{repeat > 1 ? 's' : ''} came back from an earlier event.</Txt>}
                  {e.items.length === 0 && <Txt>• {e.rsvps.length} RSVPs so far. Share your flyer in local groups to grow it.</Txt>}
                </Card>
              </>
            );
          })()}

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
                        <Button small kind="secondary" title="Check in" onPress={async () => { const r = await useApp.getState().checkIn(e.id, t.code); tap(r.status === 'ok' ? 'success' : 'warning'); }} />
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
            <HostVolunteers e={e} onAddRole={() => setRoleOpen(true)} />
          ) : <Locked what="Volunteer roles" plan="Platinum" />)}

          {tab === 'orders' && (
            tickets.filter((t) => t.kind === 'paid').length === 0 ? <Empty icon="receipt-outline" title="No orders yet" body="Orders appear here the moment a guest pays." /> :
              tickets.filter((t) => t.kind === 'paid').map((t) => (
                <Card key={t.id} style={{ gap: 6 }}>
                  <Row style={{ justifyContent: 'space-between' }}><Txt v="h3">{name(t.userId)}</Txt><Txt v="bodyStrong">{money2(t.subtotal)}</Txt></Row>
                  <Txt v="small" muted>{t.lines.map((l) => `${l.qty}× ${l.name}`).join(', ')}{t.slotStart ? ` · pickup ${clock(t.slotStart)}` : ''} · {ago(t.createdAt)}</Txt>
                  <Txt v="mono" style={{ fontSize: 12 }}>{t.code}</Txt>
                  {live && !t.refundedAt && (
                    <Row gap={6} accessibilityLabel={`Order status: ${t.prepStatus ?? 'not started'}`}>
                      {(['preparing', 'ready', 'collected'] as const).map((st) => (
                        <Chip key={st} label={st === 'preparing' ? 'Making it' : st === 'ready' ? 'Ready' : 'Picked up'} active={t.prepStatus === st} onPress={() => { tap(st === 'ready' ? 'success' : 'light'); void useCommunity.getState().setOrderStatus(t.id, st); }} />
                      ))}
                    </Row>
                  )}
                </Card>
              ))
          )}
        </Animated.View>
      </ScrollView>

      {live && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 14, paddingBottom: insets.bottom + 14, backgroundColor: P.bg, borderTopWidth: 2, borderColor: P.ink }}>
          <PosterPill kind="outline" ink={P.ink} style={{ flex: 1, paddingHorizontal: 8 }} title="Edit event" onPress={() => router.push(`/hosting/create?id=${e.id}`)} />
          <PosterPill kind="ink" accent={P.bg} ink={P.ink} style={{ flex: 1, paddingHorizontal: 8 }} title="Check people in" onPress={() => router.push(`/hosting/scan/${e.id}`)} />
        </View>
      )}

      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)} title={e.title}>
        <SheetAction icon="eye-outline" label="See the event page" onPress={() => { setMenuOpen(false); router.push(`/event/${e.id}`); }} />
        <SheetAction icon="share-outline" label="Share" onPress={() => { setMenuOpen(false); void Share.share({ message: `Come through! ${e.title} — https://the-cookout-92ffe.web.app/e/${e.id}?ref=host` }); }} />
        <SheetAction icon="people-outline" label={`Team${e.cohosts?.length ? ` · ${e.cohosts.length}` : ''}`} onPress={() => { setMenuOpen(false); router.push(`/hosting/team/${e.id}`); }} />
        <SheetAction icon="stats-chart-outline" label="Insights" onPress={() => { setMenuOpen(false); router.push(`/hosting/insights/${e.id}`); }} />
        {live && !e.isFree && e.items.length > 0 && <SheetAction icon="flame-outline" label={e.lastCall ? `Last call · ${e.lastCall.pct}% off` : 'Last call discount'} onPress={() => { setMenuOpen(false); setLcOpen(true); }} />}
        {e.hostId === useApp.getState().meId && ['approved', 'pending', 'draft'].includes(e.status) && !ended && <SheetAction icon="repeat-outline" label="Repeat weekly" onPress={() => { setMenuOpen(false); setRepeatOpen(true); }} />}
        {e.status !== 'cancelled' && !ended && <SheetAction icon="close-circle-outline" label="Cancel event" danger onPress={() => { setMenuOpen(false); setCancelOpen(true); }} />}
      </Sheet>
      <Sheet visible={lcOpen} onClose={() => setLcOpen(false)} title="Last call" sub="Sell the last plates before you pack up">
        <Txt muted>Guests see the lower price right away. Your followers and anyone on the waitlist get a push the first time you switch it on. It ends when the event ends.</Txt>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>{[0, 20, 30, 50].map((n) => <Chip key={n} label={n ? `${n}% off` : 'Off'} active={(e.lastCall?.pct ?? 0) === n} onPress={() => { void useMore.getState().setLastCall(e.id, n); setLcOpen(false); tap('success'); }} />)}</Row>
      </Sheet>
      <Sheet visible={repeatOpen} onClose={() => setRepeatOpen(false)} title="Repeat weekly" sub="Same day and time, same menu">
        <Txt muted>We copy this event to the following weeks. Each copy has its own plates and guest list, and you can edit or cancel any of them.</Txt>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>{[2, 4, 8, 12].map((n) => <Chip key={n} label={`${n} more weeks`} active={weeks === n} onPress={() => setWeeks(n)} />)}</Row>
        <Button title={`Add ${weeks} weeks`} icon="repeat" onPress={async () => { const ids = await useMore.getState().repeatEvent(e.id, weeks); setRepeatOpen(false); if (ids.length) tap('success'); }} />
      </Sheet>
      <ConfirmSheet visible={cancelOpen} onClose={() => setCancelOpen(false)} danger title="Cancel this event?" body={`Everyone with a ticket or RSVP gets notified${e.items.length ? ' and paid plates are refunded automatically' : ''}. This can’t be undone.`} confirm="Cancel event" onConfirm={() => { useApp.getState().cancelEvent(e.id); tap('warning'); }} />
      <Sheet visible={roleOpen} onClose={() => setRoleOpen(false)} title="New volunteer role">
        <Field label="Role" value={roleTitle} onChangeText={setRoleTitle} placeholder="e.g. Fry station" />
        <Field label="Shift" value={roleShift} onChangeText={setRoleShift} placeholder="e.g. 3:00 – 6:00 PM" />
        <Field label="How many people" value={roleSlots} onChangeText={(t) => setRoleSlots(t.replace(/\D/g, ''))} keyboardType="number-pad" />
        <Button title="Post role" disabled={!roleTitle.trim() || !roleShift.trim() || !Number(roleSlots)} onPress={() => { useApp.getState().addVolunteerRole(e.id, { title: roleTitle.trim(), shift: roleShift.trim(), slots: Number(roleSlots) }); setRoleOpen(false); setRoleTitle(''); setRoleShift(''); tap('success'); }} />
      </Sheet>
      <Sheet visible={!!restockId} onClose={() => setRestockId(null)} title="Add more">
        <Txt muted>{e.items.find((i) => i.id === restockId)?.name}{waiting ? ` — ${waiting} waiting will be notified.` : ''}</Txt>
        <Row gap={8}>{['10', '20', '50'].map((n) => <Chip key={n} label={`+${n}`} active={restockQty === n} onPress={() => setRestockQty(n)} />)}</Row>
        <Field label="How many more" value={restockQty} onChangeText={(t) => setRestockQty(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" />
        <Button title="Add to menu" icon="add" disabled={!Number(restockQty)} onPress={() => { if (restockId) useApp.getState().restock(e.id, restockId, Number(restockQty)); setRestockId(null); tap('success'); }} />
      </Sheet>
      <Sheet visible={showSubmitted} onClose={() => setShowSubmitted(false)}>
        <Animated.View entering={ZoomIn.springify()} style={{ alignItems: 'center', gap: 10, paddingVertical: 10 }}>
          <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="paper-plane" size={34} color="#FFF9F0" /></View>
          <Txt v="h1" center>Sent for review</Txt>
          <Txt muted center>We’ll check your flyer and let you know — usually within a few hours. You can keep editing in the meantime.</Txt>
        </Animated.View>
        <Button title="Got it" kind="ink" onPress={() => setShowSubmitted(false)} />
      </Sheet>
    </View>
  );
}
