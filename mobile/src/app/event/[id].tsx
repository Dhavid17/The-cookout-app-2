import { useT } from '@/lib/i18n';
import { VolunteerSection } from '@/components/Volunteers';
import { EventTeam } from '@/components/Pros';
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, Share, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, FadeInDown, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, Card, Divider, Empty, Field, IconBtn, Pill, PressableScale, Row, Stars, Txt, tap } from '@/components/ui';
import { Flyer } from '@/components/Flyer';
import { MapBlock } from '@/components/MapBlock';
import { LiveDot } from '@/components/motion';
import { useSaved } from '@/components/EventBits';
import { useApp, useEvent, useMe, useUser } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';
import { fullDate, money, platesLeft, relTime, timeRange, ago, allIn, lastCallPct, salePrice } from '@/lib/format';
import { directionsUrl } from '@/services/location';
import { addToCalendar } from '@/services/calendar';
import { DietChips, FollowButton, PromoVideo, SlotPicker } from '@/components/Extras';
import { TruckPage } from '@/components/TruckPage';
import { AlbumStrip, EventComments } from '@/components/Community';
import { useEventPostsLive } from '@/services/livePosts';
import { areaOf } from '@/lib/areas';
import { FriendsGoing, LoyaltyCardView, TrustBadges } from '@/components/Trust';
import { usePay } from '@/services/payments';
import { LIVE } from '@/services/config';
import { Sheet } from '@/components/Sheet';
import { useFriendIds, useFriendsGoing, useLoyalty, useMore } from '@/store/more';

export default function EventPage() {
  const { id, ref } = useLocalSearchParams<{ id: string; ref?: string }>();
  const t = useT();
  const pay = usePay();
  useEventPostsLive(id);
  const [swapBusy, setSwapBusy] = useState(false);
  useEffect(() => { if (id) useMore.getState().logView(id, typeof ref === 'string' && /^[a-z0-9_-]{1,20}$/.test(ref) ? ref : 'app'); }, [id, ref]);
  const e = useEvent(id);
  const me = useMe()!;
  const host = useUser(e?.hostId);
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [saved, toggleSave] = useSaved(id);
  const reviews = useApp((s) => s.reviews.filter((r) => r.hostId === e?.hostId && r.status === 'approved'));
  const myTickets = useApp((s) => s.tickets.filter((t) => t.eventId === id && t.userId === s.meId));
  const myRequest = useApp((s) => s.requests.find((r) => r.eventId === id && r.userId === s.meId));
  const myReview = useApp((s) => s.reviews.find((r) => r.eventId === id && r.userId === s.meId));
  const users = useApp((s) => s.users);
  const [askOpen, setAskOpen] = useState(false);
  const [note, setNote] = useState('');
  const friendsGoing = useFriendsGoing(id);
  const friendIds = useFriendIds();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const loyalty = useLoyalty(useEvent(id)?.hostId);

  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({ onScroll: (ev) => { y.value = ev.contentOffset.y; } });
  const heroH = width * 1.2;
  const hero = useAnimatedStyle(() => ({
    transform: [
      { perspective: 1200 },
      { translateY: interpolate(y.value, [-heroH, 0, heroH], [-heroH / 2, 0, heroH * 0.55], Extrapolation.CLAMP) },
      { scale: interpolate(y.value, [-heroH, 0], [1.6, 1], Extrapolation.CLAMP) },
      { rotateX: `${interpolate(y.value, [0, heroH], [0, 18], Extrapolation.CLAMP)}deg` },
    ],
    opacity: interpolate(y.value, [0, heroH * 0.9], [1, 0.3], Extrapolation.CLAMP),
  }));
  const bar = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [heroH - 160, heroH - 90], [0, 1], Extrapolation.CLAMP) }));

  const avg = useMemo(() => (reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0), [reviews]);

  if (!e || !host) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}><Empty icon="alert-circle-outline" title="Event not found" body="It may have been removed by the host." action={<Button title="Back" onPress={() => router.back()} small />} /></View>;

  const isOwner = e.hostId === me.id;
  const ended = new Date(e.end).getTime() < Date.now();
  const left = platesLeft(e);
  const going = e.rsvps.includes(me.id);
  const accepted = myRequest?.status === 'accepted';
  const gated = e.isPrivate && !accepted && !isOwner;
  const attended = myTickets.length > 0;
  const truckLive = e.category === 'Food Truck' && e.truck?.live;

  const lc = lastCallPct(e);
  const area = areaOf(e, host);
  const buySwap = async () => {
    setSwapBusy(true);
    const r = await pay({ kind: 'swap', amount: 0, label: e.title, eventId: e.id });
    setSwapBusy(false);
    if (!r.ok) { if (!r.cancelled) useApp.getState().showToast(r.error, 'error'); return; }
    tap('success');
    if (!LIVE) { const t = useMore.getState().buySwapDemo(e.id); if (t) router.push(`/ticket/${t.id}`); return; }
    useApp.getState().showToast('Paid. Your plate shows up in Tickets in a moment.');
    router.push('/tickets');
  };
  const startGroup = async () => {
    const gid = await useMore.getState().createGroup(e.id, `${me.name.split(' ')[0]}’s group`);
    if (gid) router.push(`/group/${gid}`);
  };

  const toCalendar = async () => {
    const r = await addToCalendar({ title: e.title, start: e.start, end: e.end, location: gated ? undefined : `${e.venue.name}, ${e.venue.address}`, notes: `${host.groupName ?? host.name} on The Cookout App` });
    if (r === 'saved') tap('success');
  };

  const share = () => Share.share({ message: `${e.title} — ${fullDate(e.start)}, ${timeRange(e.start, e.end)} at ${e.venue.name}. Find it on The Cookout App: https://the-cookout-92ffe.web.app/e/${e.id}?ref=share` });

  // Food trucks get the live "where it is now" page (private ones still go through Ask to come first).
  if (e.category === 'Food Truck' && !gated && e.status !== 'cancelled') return <TruckPage e={e} host={host} saved={saved} toggleSave={toggleSave} share={share} />;

  const cta = (() => {
    if (e.status === 'cancelled') return <Button title={t('This event was cancelled')} kind="secondary" disabled />;
    if (isOwner) return <Button title={t('Manage event')} kind="ink" icon="settings-outline" onPress={() => router.push(`/hosting/manage/${e.id}`)} />;
    if (ended) {
      if (attended && !myReview) return <Button title="Rate this event" icon="star-outline" onPress={() => router.push(`/review/${e.id}`)} />;
      return <Button title={myReview ? 'Thanks for your review' : 'This event has ended'} kind="secondary" disabled />;
    }
    if (gated) {
      if (myRequest?.status === 'pending') return <Button title="Request sent — waiting on host" kind="secondary" icon="time-outline" disabled />;
      if (myRequest?.status === 'declined') return <Button title="The host couldn’t fit you this time" kind="secondary" disabled />;
      return <Button title="Ask to come" icon="hand-left-outline" onPress={() => setAskOpen(true)} />;
    }
    if (e.isFree || e.items.length === 0) {
      return <Button title={going ? 'You’re going ✓  ·  Cancel RSVP' : 'RSVP — it’s free'} kind={going ? 'secondary' : 'primary'} onPress={() => { tap(going ? 'light' : 'success'); useApp.getState().toggleRsvp(e.id); }} />;
    }
    if (left === 0 && (e.swapsOpen ?? 0) > 0) {
      const face = Math.min(...e.items.map((i) => allIn(i.price)));
      return <Button title={`Get a swapped plate · from ${money(face)}`} icon="swap-horizontal" loading={swapBusy} onPress={buySwap} />;
    }
    if (left === 0) {
      const waiting = !!e.waitlist?.includes(me.id);
      return <Button title={waiting ? 'On the waitlist ✓  ·  Leave' : 'Sold out — notify me if more drop'} kind={waiting ? 'secondary' : 'ink'} icon={waiting ? undefined : 'notifications-outline'} onPress={() => { tap(waiting ? 'light' : 'success'); useApp.getState().toggleWaitlist(e.id); }} />;
    }
    return <Button title={attended ? t('Get more plates') : t('Get plates & tickets')} icon="restaurant-outline" onPress={() => router.push(`/checkout/${e.id}`)} />;
  })();

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        <View style={{ height: heroH, overflow: 'hidden', backgroundColor: c.ink }}>
          <Animated.View style={hero}>
            <Flyer event={e} width={width} height={heroH + 30} hostName={host.groupName ?? host.name} insetTop={insets.top + 44} />
          </Animated.View>
        </View>

        <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -26, padding: 20, gap: 20 }}>
          {e.status !== 'approved' && (
            <Card tone="alt" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Ionicons name={e.status === 'cancelled' ? 'close-circle' : 'hourglass-outline'} size={22} color={c.accent} />
              <Txt style={{ flex: 1 }}>
                {e.status === 'cancelled' ? 'Cancelled by the host. Paid plates are refunded to your card.' : e.status === 'pending' ? 'Waiting for review — only you can see this.' : e.status === 'changes' ? `Changes requested: ${e.adminNote}` : e.status === 'rejected' ? `Not approved: ${e.adminNote}` : 'Draft — not visible to guests yet.'}
              </Txt>
            </Card>
          )}

          <Animated.View entering={FadeInDown.delay(80)} style={{ gap: 8 }}>
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              <Pill tone="accent" label={e.category} />
              {e.isPrivate && <Pill tone="ink" icon="lock-closed" label="Private" />}
              {e.donations && <Pill tone="gold" icon="heart" label="Donations welcome" />}
              {truckLive && <Pill tone="green" icon="radio" label="Live location" />}
            </Row>
            <Txt v="h1">{e.title}</Txt>
          </Animated.View>

          <PressableScale onPress={() => router.push(`/hosts/${host.id}`)} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={host.name} uri={host.avatarUri} size={48} />
            <View style={{ flex: 1 }}>
              <Txt v="label" muted>Hosted by</Txt>
              <Txt v="h3">{host.groupName ?? host.name}</Txt>
              {reviews.length > 0 && <Row gap={6}><Stars value={avg} size={12} /><Txt v="small" muted>{avg.toFixed(1)} · {reviews.length} reviews</Txt></Row>}
              <View style={{ marginTop: 6 }}><TrustBadges user={host} compact /></View>
            </View>
            {!isOwner && <FollowButton hostId={host.id} />}
          </PressableScale>
          {!isOwner && (
            <Button small kind="secondary" title={`Message ${host.groupName ?? host.name}`} icon="chatbubble-outline" onPress={() => router.push(`/chat/${useApp.getState().openThread(host.id)}`)} />
          )}

          {(friendsGoing.length > 0 || (friendIds.length > 0 && !e.isPrivate && e.status === 'approved')) && (
            <Card style={{ gap: 10 }}>
              <FriendsGoing friends={friendsGoing} />
              {friendIds.length > 0 && !e.isPrivate && e.status === 'approved' && (
                <Button small kind="secondary" title={t('Invite friends')} icon="paper-plane-outline" onPress={() => { setPicked([]); setInviteOpen(true); }} />
              )}
            </Card>
          )}

          {!!e.videoUri && <PromoVideo uri={e.videoUri} />}

          <Divider />

          <View style={{ gap: 14 }}>
            <InfoLine icon="calendar-outline" title={fullDate(e.start)} sub={timeRange(e.start, e.end)} />
            <InfoLine icon="location-outline" title={e.venue.name || 'Venue TBA'} sub={gated ? 'Exact address shared once the host accepts you' : e.venue.address} />
            {!!area && (
              <Pressable onPress={() => router.push(`/area/${encodeURIComponent(area)}`)} accessibilityRole="link" accessibilityLabel={`More in ${area}`}>
                <InfoLine icon="map-outline" title={area} sub="See more in this neighborhood" />
              </Pressable>
            )}
            {e.capacity > 0 && <InfoLine icon="people-outline" title={`${e.rsvps.length + e.items.reduce((a, i) => a + i.sold, 0)} going`} sub={`Capacity ${e.capacity}`} />}
          </View>

          {!gated && (
            <View style={{ gap: 10 }}>
              {truckLive && (
                <Row gap={8}><LiveDot /><Txt v="bodyStrong">Truck is here right now</Txt><Txt v="small" muted>· updated {ago(e.truck!.updatedAt)}</Txt></Row>
              )}
              <MapBlock
                center={truckLive ? { lat: e.truck!.lat, lng: e.truck!.lng } : e.venue}
                markers={[truckLive ? { id: 'truck', lat: e.truck!.lat, lng: e.truck!.lng, title: 'Truck', icon: 'bus', color: palette.ember } : { id: 'v', lat: e.venue.lat, lng: e.venue.lng, title: e.venue.name.slice(0, 18), color: palette.charcoal }]}
                height={190}
                zoom={0.015}
              />
              <Row gap={10}>
                <Button style={{ flex: 1 }} small kind="ink" title={t('Directions')} icon="navigate-outline" onPress={() => { const p = truckLive ? e.truck! : e.venue; Linking.openURL(directionsUrl(p.lat, p.lng, e.venue.name)); }} />
                <Button style={{ flex: 1 }} small kind="secondary" title={t('Calendar')} icon="calendar-outline" onPress={toCalendar} />
              </Row>
            </View>
          )}

          {lc > 0 && !ended && (
            <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: palette.ember }} accessibilityLiveRegion="polite">
              <Ionicons name="flame" size={24} color="#fff" />
              <View style={{ flex: 1 }}><Txt v="h3" color="#fff">Last call: {lc}% off</Txt><Txt v="small" color="#fff">Until {new Date(e.end).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} or until they’re gone. {left} left.</Txt></View>
            </Card>
          )}

          {loyalty && <LoyaltyCardView {...loyalty} hostName={host.groupName ?? host.name} />}

          {e.items.length > 0 && (
            <View style={{ gap: 12 }}>
              <Row style={{ justifyContent: 'space-between' }}><Txt v="h2">{t('Menu & prices')}</Txt>{left > 0 && <Txt v="small" color={c.accent}>{left} left</Txt>}</Row>
              <Card style={{ padding: 0 }}>
                {e.items.map((it, k) => {
                  const pct = it.qty ? it.sold / it.qty : 0;
                  return (
                    <View key={it.id} style={{ padding: 16, gap: 8, borderTopWidth: k ? 1 : 0, borderColor: c.line, borderStyle: 'dashed' }}>
                      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <View style={{ flex: 1 }}>
                          <Txt v="h3">{it.name}</Txt>
                          {!!it.description && <Txt v="small" muted>{it.description}</Txt>}
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          {lc > 0 && !ended && <Txt v="small" muted style={{ textDecorationLine: 'line-through' }}>{money(allIn(it.price))}</Txt>}
                          <Txt v="h2" color={lc > 0 && !ended ? palette.ember : undefined}>{money(allIn(salePrice(it.price, e)))}</Txt>
                          <Txt v="small" muted>{t('incl. fees')}</Txt>
                        </View>
                      </Row>
                      <Row gap={10}>
                        <View style={{ flex: 1, height: 6, backgroundColor: c.surfaceAlt, borderRadius: 3, overflow: 'hidden' }}>
                          <View style={{ width: `${pct * 100}%`, height: 6, backgroundColor: pct > 0.85 ? c.accent : c.success }} />
                        </View>
                        <Txt v="small" muted>{Math.max(0, it.qty - it.sold)} of {it.qty} left</Txt>
                      </Row>
                      <DietChips item={it} />
                    </View>
                  );
                })}
              </Card>
              <Txt v="small" muted>{t('Prices include the $2.50 service fee. What you see is what you pay.')}</Txt>
              {!isOwner && !ended && !gated && !e.isFree && left > 0 && e.status === 'approved' && (
                <Button small kind="secondary" title={t('Order with a group')} icon="people-outline" onPress={startGroup} />
              )}
            </View>
          )}

          {!!e.pickupSlots?.length && !ended && (
            <View style={{ gap: 10 }}>
              <Txt v="h2">Pickup times</Txt>
              <Txt muted>Pick a window at checkout and skip the line — your plate is packed when you arrive.</Txt>
              <SlotPicker slots={e.pickupSlots} />
            </View>
          )}

          <View style={{ gap: 8 }}>
            <Txt v="h2">About</Txt>
            <Txt>{e.description}</Txt>
          </View>

          <AlbumStrip e={e} />

          <EventComments e={e} />

          <EventTeam e={e} />

          {!ended && <VolunteerSection e={e} isOwner={isOwner} />}

          <View style={{ gap: 12 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt v="h2">Reviews</Txt>
              {reviews.length > 0 && <Row gap={6}><Stars value={avg} /><Txt v="bodyStrong">{avg.toFixed(1)}</Txt></Row>}
            </Row>
            {reviews.length === 0 ? <Txt muted>No reviews for this host yet.</Txt> : reviews.slice(0, 3).map((r) => {
              const u = users.find((x) => x.id === r.userId);
              return (
                <Card key={r.id} style={{ gap: 8 }}>
                  <Row gap={10}>
                    <Avatar name={u?.name ?? 'Guest'} size={32} />
                    <View style={{ flex: 1 }}><Txt v="bodyStrong">{u?.name ?? 'Guest'}</Txt><Stars value={r.rating} size={12} /></View>
                    <Txt v="small" muted>{relTime(r.createdAt)}</Txt>
                  </Row>
                  <Txt>{r.text}</Txt>
                </Card>
              );
            })}
            {reviews.length > 3 && <Button small kind="ghost" title={`See all ${reviews.length} reviews`} onPress={() => router.push(`/hosts/${host.id}`)} />}
          </View>

          {!isOwner && (
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/report', params: { type: 'event', id: e.id } })} style={{ alignSelf: 'center', padding: 8 }}>
              <Row gap={6}><Ionicons name="flag-outline" size={15} color={c.muted} /><Txt v="small" muted>Report this event</Txt></Row>
            </Pressable>
          )}
        </View>
      </Animated.ScrollView>

      {/* floating header */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 64, backgroundColor: c.bg, borderBottomWidth: 1, borderColor: c.line }, bar]} />
      <Row style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, justifyContent: 'space-between' }}>
        <IconBtn name="chevron-back" tone="glass" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} />
        <Animated.View style={[{ flex: 1, paddingHorizontal: 12 }, bar]} pointerEvents="none"><Txt v="h3" numberOfLines={1}>{e.title}</Txt></Animated.View>
        <Row gap={8}>
          <IconBtn name="share-outline" tone="glass" label="Share" onPress={share} />
          <IconBtn name={saved ? 'bookmark' : 'bookmark-outline'} color={saved ? palette.ember : undefined} tone="glass" label="Save" onPress={toggleSave} />
        </Row>
      </Row>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 14, paddingBottom: insets.bottom + 14, backgroundColor: c.bg, borderTopWidth: 1, borderColor: c.line, gap: 8 }}>
        {myTickets.length > 0 && !isOwner && (
          <Pressable accessibilityRole="button" onPress={() => router.push(`/ticket/${myTickets[0].id}`)}>
            <Row gap={6} style={{ justifyContent: 'center' }}><Ionicons name="qr-code-outline" size={15} color={c.success} /><Txt v="small" color={c.success}>You have {myTickets.length} ticket{myTickets.length > 1 ? 's' : ''} — tap to show QR</Txt></Row>
          </Pressable>
        )}
        {cta}
      </View>

      <Modal visible={askOpen} transparent animationType="slide" onRequestClose={() => setAskOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.overlay }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" style={{ flex: 1 }} onPress={() => setAskOpen(false)} />
          <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingBottom: insets.bottom + 24, gap: 14 }}>
            <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.line }} />
            <Txt v="h1">Ask to come</Txt>
            <Txt muted>{host.groupName ?? host.name} keeps this one small. Say hi and tell them a bit about you.</Txt>
            <Field value={note} onChangeText={setNote} multiline placeholder="Hi! I live around the corner and would love to join…" maxLength={300} hint={`${note.length}/300`} />
            <Button title="Send request" icon="send" onPress={() => { useApp.getState().requestJoin(e.id, note.trim()); tap('success'); setAskOpen(false); setNote(''); }} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Sheet visible={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite friends" sub={e.title}>
        {friendIds.map((fid) => {
          const f = users.find((u) => u.id === fid);
          const on = picked.includes(fid);
          const going = friendsGoing.some((g) => g.id === fid);
          return (
            <Pressable key={fid} disabled={going} onPress={() => setPicked(on ? picked.filter((x) => x !== fid) : [...picked, fid])} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: going }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, opacity: going ? 0.5 : 1 }}>
              <Avatar name={f?.name ?? 'Friend'} uri={f?.avatarUri} size={40} />
              <Txt v="bodyStrong" style={{ flex: 1 }}>{f?.name ?? 'Friend'}</Txt>
              {going ? <Txt v="small" muted>Going</Txt> : <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? c.accent : c.muted} />}
            </Pressable>
          );
        })}
        <Button title={picked.length ? `Send to ${picked.length}` : 'Pick friends'} disabled={!picked.length} icon="paper-plane-outline" onPress={async () => { await useMore.getState().inviteFriends(e.id, picked); setInviteOpen(false); }} />
      </Sheet>
    </View>
  );
}

function InfoLine({ icon, title, sub }: { icon: keyof typeof Ionicons.glyphMap; title: string; sub?: string }) {
  const { c } = useTheme();
  return (
    <Row gap={14} style={{ alignItems: 'flex-start' }}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={20} color={c.ink} />
      </View>
      <View style={{ flex: 1, paddingTop: 1 }}>
        <Txt v="h3">{title}</Txt>
        {!!sub && <Txt v="small" muted>{sub}</Txt>}
      </View>
    </Row>
  );
}
