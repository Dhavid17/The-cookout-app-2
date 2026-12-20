import { LoyaltyCardView, TrustBadges } from '@/components/Trust';
import { useLoyalty } from '@/store/more';
import React, { useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, FadeInDown, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, Card, Empty, IconBtn, Pill, Row, Segmented, Stars, Txt } from '@/components/ui';
import { FlyerArt } from '@/components/Flyer';
import { EventRow } from '@/components/EventBits';
import { Sheet, SheetAction } from '@/components/Sheet';
import { isLive, useApp, useMe, useUser } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';
import { relTime } from '@/lib/format';
import { FollowButton } from '@/components/Extras';

export default function HostProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const host = useUser(id);
  const loyalty = useLoyalty(id);
  const me = useMe()!;
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const events = useApp((s) => s.events.filter((e) => e.hostId === id));
  const reviews = useApp((s) => s.reviews.filter((r) => r.hostId === id && r.status === 'approved'));
  const users = useApp((s) => s.users);
  const followers = useApp((s) => s.users.filter((u) => u.following?.includes(id ?? '')).length);
  const [tab, setTab] = useState<'events' | 'reviews'>('events');
  const [menu, setMenu] = useState(false);
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({ onScroll: (e) => { y.value = e.contentOffset.y; } });
  const art = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(y.value, [-100, 0, 200], [-50, 0, 100], Extrapolation.CLAMP) }, { scale: interpolate(y.value, [-150, 0], [1.4, 1], Extrapolation.CLAMP) }] }));
  const ava = useAnimatedStyle(() => ({ transform: [{ perspective: 600 }, { rotateY: `${interpolate(y.value, [0, 160], [0, 360], Extrapolation.CLAMP)}deg` }, { scale: interpolate(y.value, [0, 160], [1, 0.7], Extrapolation.CLAMP) }] }));
  if (!host) return null;

  const upcoming = events.filter(isLive).sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;
  const blocked = me.blocked.includes(host.id);
  const isMe = host.id === me.id;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 60 }}>
        <View style={{ height: 220 + insets.top, overflow: 'hidden' }}>
          <Animated.View style={[{ position: 'absolute', inset: 0 }, art]}>
            <FlyerArt motif="stripes" bg={palette.charcoal} ink={palette.paper} accent={palette.mustard} w={width} h={300 + insets.top} />
          </Animated.View>
        </View>
        <View style={{ marginTop: -60, paddingHorizontal: 20, gap: 14 }}>
          <Animated.View style={ava}><Avatar name={host.name} uri={host.avatarUri} size={112} ring /></Animated.View>
          <View style={{ gap: 6 }}>
            <Txt v="display">{host.groupName ?? host.name}</Txt>
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              <Pill tone="soft" label={host.hostType === 'group' ? 'Group host' : host.hostType === 'commercial' ? 'Business' : 'Home cook'} />
              <Pill tone="soft" icon="location-outline" label={host.area} />
              {reviews.length > 0 && <Row gap={4}><Stars value={avg} size={13} /><Txt v="small" muted>{avg.toFixed(1)} ({reviews.length})</Txt></Row>}
              <TrustBadges user={host} />
            </Row>
            {!!host.bio && <Txt muted>{host.bio}</Txt>}
          </View>
          {loyalty && <LoyaltyCardView {...loyalty} hostName={host.groupName ?? host.name} />}
          <Row gap={10}>
            <Card style={{ flex: 1, alignItems: 'center', padding: 12 }}><Txt v="h1">{upcoming.length}</Txt><Txt v="small" muted>Upcoming</Txt></Card>
            <Card style={{ flex: 1, alignItems: 'center', padding: 12 }}><Txt v="h1">{followers}</Txt><Txt v="small" muted>Followers</Txt></Card>
            <Card style={{ flex: 1, alignItems: 'center', padding: 12 }}><Txt v="h1">{avg ? avg.toFixed(1) : '—'}</Txt><Txt v="small" muted>Rating</Txt></Card>
          </Row>
          {!isMe && (
            <Row gap={10}>
              <View style={{ flex: 1 }}><FollowButton hostId={host.id} small={false} /></View>
              <Button style={{ flex: 1 }} kind="secondary" title="Message" icon="chatbubble-outline" disabled={blocked} onPress={() => router.push(`/chat/${useApp.getState().openThread(host.id)}`)} />
              <IconBtn name="ellipsis-horizontal" label="More" onPress={() => setMenu(true)} size={54} />
            </Row>
          )}
          <Segmented value={tab} onChange={setTab} options={[{ value: 'events', label: 'Events' }, { value: 'reviews', label: `Reviews (${reviews.length})` }]} />
          {tab === 'events' ? (
            upcoming.length === 0 ? <Empty icon="calendar-outline" title="No upcoming events" body="Save this host’s next flyer when it goes up." /> : upcoming.map((e, i) => <Animated.View key={e.id} entering={FadeInDown.delay(i * 50)}><EventRow e={e} /></Animated.View>)
          ) : reviews.length === 0 ? <Empty icon="star-outline" title="No reviews yet" body="Guests can review after they attend." /> : reviews.map((r) => {
            const u = users.find((x) => x.id === r.userId);
            const ev = events.find((x) => x.id === r.eventId);
            return (
              <Card key={r.id} style={{ gap: 8 }}>
                <Row gap={10}><Avatar name={u?.name ?? 'Guest'} size={32} /><View style={{ flex: 1 }}><Txt v="bodyStrong">{u?.name ?? 'Guest'}</Txt><Txt v="small" muted>{ev?.title} · {relTime(r.createdAt)}</Txt></View><Stars value={r.rating} size={12} /></Row>
                <Txt>{r.text}</Txt>
              </Card>
            );
          })}
        </View>
      </Animated.ScrollView>
      <View style={{ position: 'absolute', top: insets.top + 8, left: 16 }}><IconBtn name="chevron-back" tone="glass" label="Back" onPress={() => router.back()} /></View>
      <Sheet visible={menu} onClose={() => setMenu(false)} title={host.name}>
        <SheetAction icon={blocked ? 'lock-open-outline' : 'ban-outline'} label={blocked ? 'Unblock' : 'Block this host'} danger={!blocked} onPress={() => { setMenu(false); useApp.getState().toggleBlock(host.id); }} />
        <SheetAction icon="flag-outline" label="Report" onPress={() => { setMenu(false); router.push({ pathname: '/report', params: { type: 'user', id: host.id } }); }} />
      </Sheet>
    </View>
  );
}
