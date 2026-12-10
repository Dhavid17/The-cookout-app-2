import React, { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Empty, IconBtn, Pill, PressableScale, Row, Stat, Txt } from './ui';
import { Flyer } from './Flyer';
import { LiveDot, useCountUp } from './motion';
import { useTour, useTourTarget } from './Tour';
import { PLAN_FEATURES, useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';
import { clock, dayLabel, revenue, sold } from '@/lib/format';
import type { CookoutEvent, EventStatus } from '@/data/types';
import { FREE_EVENT_LIMIT, freeEventsUsed } from '@/lib/limits';

const STATUS: Record<EventStatus, { label: string; tone: 'ink' | 'accent' | 'gold' | 'green' | 'soft' }> = {
  draft: { label: 'Draft', tone: 'soft' }, pending: { label: 'In review', tone: 'gold' }, changes: { label: 'Needs changes', tone: 'accent' },
  approved: { label: 'Live', tone: 'green' }, rejected: { label: 'Not approved', tone: 'ink' }, cancelled: { label: 'Cancelled', tone: 'ink' },
};
export const statusPill = (s: EventStatus) => <Pill tone={STATUS[s].tone} label={STATUS[s].label} />;

export function HostDashboard({ showBack }: { showBack?: boolean }) {
  const me = useMe()!;
  const { c } = useTheme();
  const events = useApp((s) => s.events.filter((e) => e.hostId === s.meId));
  const used = freeEventsUsed(events, me.id);
  const requests = useApp((s) => s.requests.filter((r) => r.status === 'pending' && events.some((e) => e.id === r.eventId)));
  const onboarded = useApp((s) => !!s.hostOnboarded[me.id]);
  const { startTour } = useTour();
  const createRef = useTourTarget('host-create');
  const statsRef = useTourTarget('host-stats');

  useEffect(() => {
    if (!onboarded) { router.replace('/hosting/onboarding'); return; }
    startTour('host', [
      { key: 'host-create', title: 'Post a new flyer', body: 'Step-by-step: name, date, place, plates and prices. We check it, then it goes live on Discover.' },
      { key: 'host-stats', title: 'Your numbers', body: 'Plates sold, money in, and what’s coming up — updated as guests buy.' },
    ]);
  }, [onboarded, startTour]);

  const now = Date.now();
  const liveNow = events.find((e) => e.status === 'approved' && new Date(e.start).getTime() <= now && new Date(e.end).getTime() > now);
  const attention = events.filter((e) => ['changes', 'rejected', 'draft'].includes(e.status));
  const upcoming = events.filter((e) => new Date(e.end).getTime() > now && e.status !== 'cancelled').sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const past = events.filter((e) => new Date(e.end).getTime() <= now).sort((a, b) => +new Date(b.start) - +new Date(a.start));
  const totalSales = events.reduce((a, e) => a + revenue(e), 0);
  const totalSold = events.reduce((a, e) => a + sold(e) + e.rsvps.length, 0);
  const sales = useCountUp(totalSales);
  const plates = useCountUp(totalSold);

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 130 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={10} style={{ flex: 1 }}>
          {showBack && <IconBtn name="chevron-back" label="Back" onPress={() => router.back()} />}
          <View style={{ flex: 1 }}>
            <Txt v="label" color={c.accent}>Host dashboard</Txt>
            <Txt v="h1" numberOfLines={1}>{me.groupName ?? me.name}</Txt>
          </View>
        </Row>
        <View ref={createRef} collapsable={false}>
          <IconBtn name="add" tone="ink" size={52} label="Create an event" onPress={() => router.push('/hosting/create')} />
        </View>
      </Row>

      <PressableScale onPress={() => router.push('/hosting/plans')} scaleTo={0.98} style={{ backgroundColor: c.ink, borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: palette.mustard, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="diamond" size={22} color={palette.charcoal} /></View>
        <View style={{ flex: 1 }}>
          <Txt v="h3" color={c.bg}>{PLAN_FEATURES[me.plan].label} plan{me.trialEndsAt ? ' · free month' : ''}</Txt>
          <Txt v="small" color={c.bg} style={{ opacity: 0.75 }}>
            {me.trialEndsAt ? `Ends ${dayLabel(me.trialEndsAt)} — then back to Free` : me.plan === 'free' ? `${Math.min(used, FREE_EVENT_LIMIT)} of ${FREE_EVENT_LIMIT} free events used · upgrade for more` : PLAN_FEATURES[me.plan].perks.slice(-1)[0]}
          </Txt>
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.bg} />
      </PressableScale>

      <Row gap={10}>
        <PressableScale onPress={() => router.push('/pros')} scaleTo={0.97} accessibilityRole="button" style={{ flex: 1, backgroundColor: c.surfaceAlt, borderRadius: 20, padding: 14, gap: 6 }}>
          <Ionicons name="people" size={22} color={c.accent} />
          <Txt v="bodyStrong">Find a pro</Txt>
          <Txt v="small" muted numberOfLines={2}>DJs, planners, caterers, photographers</Txt>
        </PressableScale>
        <PressableScale onPress={() => { const next = upcoming.find((e) => e.status === 'approved'); router.push(next ? `/hosting/promote/${next.id}` : '/hosting/create'); }} scaleTo={0.97} accessibilityRole="button" style={{ flex: 1, backgroundColor: c.surfaceAlt, borderRadius: 20, padding: 14, gap: 6 }}>
          <Ionicons name="megaphone" size={22} color={c.accent} />
          <Txt v="bodyStrong">Advertise</Txt>
          <Txt v="small" muted numberOfLines={2}>Show your next event first on Discover</Txt>
        </PressableScale>
      </Row>

      <View ref={statsRef} collapsable={false} style={{ flexDirection: 'row', gap: 10 }}>
        <Stat tone="accent" label="Sales" value={`$${Math.round(sales).toLocaleString()}`} sub="All time" />
        <Stat label="Plates & RSVPs" value={Math.round(plates).toString()} sub={`${upcoming.length} upcoming`} />
      </View>

      {!me.stripeConnected && me.plan !== 'free' && me.plan !== 'silver' && (
        <Card tone="alt" style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Ionicons name="cash-outline" size={24} color={c.accent} />
          <View style={{ flex: 1 }}><Txt v="h3">Connect your bank</Txt><Txt v="small" muted>So plate money can be paid out after your events.</Txt></View>
          <Button small title="Connect" onPress={() => router.push('/hosting/payouts')} />
        </Card>
      )}

      {liveNow && (
        <Animated.View entering={FadeInDown}>
          <Row gap={8} style={{ marginBottom: 10 }}><LiveDot /><Txt v="h2">Happening now</Txt></Row>
          <PressableScale onPress={() => router.push(`/hosting/manage/${liveNow.id}`)} scaleTo={0.98} style={{ flexDirection: 'row', gap: 14, backgroundColor: c.surface, borderRadius: 22, padding: 12, borderWidth: 1, borderColor: c.line }}>
            <Flyer event={liveNow} width={90} height={118} compact />
            <View style={{ flex: 1, gap: 6, justifyContent: 'center' }}>
              <Txt v="h3">{liveNow.title}</Txt>
              <Txt v="small" muted>{sold(liveNow)} sold · ${revenue(liveNow).toFixed(0)} · till {clock(liveNow.end)}</Txt>
              <Row gap={8}>
                <Button small kind="ink" title="Scan" icon="scan-outline" onPress={() => router.push(`/hosting/scan/${liveNow.id}`)} />
                {liveNow.category === 'Food Truck' && <Button small kind="secondary" title={liveNow.truck?.live ? 'Sharing' : 'Go live'} icon="radio-outline" onPress={() => router.push(`/hosting/live/${liveNow.id}`)} />}
              </Row>
            </View>
          </PressableScale>
        </Animated.View>
      )}

      {(attention.length > 0 || requests.length > 0) && (
        <View style={{ gap: 10 }}>
          <Txt v="h2">Needs your attention</Txt>
          {requests.length > 0 && (
            <AttentionRow icon="hand-left-outline" title={`${requests.length} request${requests.length > 1 ? 's' : ''} to join`} sub="Accept or decline" onPress={() => router.push(`/hosting/manage/${requests[0].eventId}?tab=requests`)} />
          )}
          {attention.map((e) => (
            <AttentionRow key={e.id} icon={e.status === 'draft' ? 'create-outline' : 'alert-circle-outline'} title={e.title} sub={e.status === 'draft' ? 'Draft — finish and send for review' : e.adminNote ?? STATUS[e.status].label} onPress={() => router.push(`/hosting/create?id=${e.id}`)} />
          ))}
        </View>
      )}

      <View style={{ gap: 10 }}>
        <Txt v="h2">Your events</Txt>
        {upcoming.length === 0 && past.length === 0 ? (
          <Empty icon="flame-outline" title="Fire up your first flyer" body="It takes about three minutes. We’ll review it and put it on Discover." action={<Button small title="Create an event" icon="add" onPress={() => router.push('/hosting/create')} />} />
        ) : (
          <>
            {upcoming.map((e, i) => <HostEventRow key={e.id} e={e} i={i} />)}
            {past.length > 0 && <Txt v="label" muted style={{ marginTop: 10 }}>Past</Txt>}
            {past.map((e, i) => <HostEventRow key={e.id} e={e} i={i} />)}
          </>
        )}
      </View>
    </ScrollView>
  );
}

function AttentionRow({ icon, title, sub, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; sub: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.surface, borderLeftWidth: 4, borderLeftColor: c.accent }}>
      <Ionicons name={icon} size={22} color={c.accent} />
      <View style={{ flex: 1 }}><Txt v="h3" numberOfLines={1}>{title}</Txt><Txt v="small" muted numberOfLines={2}>{sub}</Txt></View>
      <Ionicons name="chevron-forward" size={18} color={c.muted} />
    </PressableScale>
  );
}

function HostEventRow({ e, i }: { e: CookoutEvent; i: number }) {
  const { c } = useTheme();
  return (
    <Animated.View entering={FadeInDown.delay(i * 50)}>
      <PressableScale onPress={() => router.push(`/hosting/manage/${e.id}`)} scaleTo={0.98} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 8 }}>
        <Flyer event={e} width={60} height={78} compact />
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="h3" numberOfLines={1}>{e.title}</Txt>
          <Txt v="small" muted>{dayLabel(e.start)} · {clock(e.start)}</Txt>
          <Row gap={6}>{statusPill(e.status)}<Txt v="small" muted>{e.items.length ? `${sold(e)} sold · $${revenue(e).toFixed(0)}` : `${e.rsvps.length} RSVPs`}</Txt></Row>
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.muted} />
      </PressableScale>
    </Animated.View>
  );
}
