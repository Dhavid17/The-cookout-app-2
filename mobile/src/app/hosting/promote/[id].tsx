import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { addDays, format, isSameDay, startOfDay, startOfWeek } from 'date-fns';
import { Body, Headline, Kicker, OnTopCard, OnTopStamp, Pill, POSTER, usePoster } from '@/components/poster';
import { tap } from '@/components/ui';
import { BOOST_OPTIONS, isFeatured, useApp, useEvent, useMe } from '@/store/app';
import { boostChoices, boostWindow } from '@/lib/boost';
import { usePay } from '@/services/payments';
import { fonts } from '@/theme/tokens';

/**
 * "Pin it on top": a one-time payment that puts the event's flyer first on Discover, through the event at most.
 * Android only; Apple doesn't allow this kind of purchase outside in-app purchase, so iPhone explains instead.
 */
export default function PinItOnTop() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = useEvent(id);
  const me = useMe();
  const P = usePoster('white');
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pay = usePay();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const now = useMemo(() => Date.now(), []);

  const ctx = e ? {
    now, eventStart: new Date(e.start).getTime(), eventEnd: new Date(e.end).getTime(),
    featuredFrom: e.featuredFrom ? new Date(e.featuredFrom).getTime() : null, featuredUntil: e.featuredUntil ? new Date(e.featuredUntil).getTime() : null,
  } : null;
  const choices = ctx ? boostChoices(BOOST_OPTIONS, ctx) : [];
  const firstUseful = choices.filter((o) => o.useful);
  const [days, setDays] = useState<number>(() => (firstUseful.find((o) => o.days === 7) ?? firstUseful[firstUseful.length - 1] ?? BOOST_OPTIONS[0]).days);
  const close = () => (router.canGoBack() ? router.back() : router.replace(`/hosting/manage/${id}`));

  if (!e || !me || !ctx) return null;
  const opt = BOOST_OPTIONS.find((o) => o.days === days)!;
  const w = boostWindow({ ...ctx, days });
  const eventDay = startOfDay(new Date(e.start));
  const until = new Date(w.until);
  const active = isFeatured(e);
  const ended = ctx.now >= ctx.eventEnd;
  const iphone = Platform.OS === 'ios';
  const notMine = e.hostId !== me.id;

  // Calendar: the weeks from today through the event (at most five).
  const today = startOfDay(new Date(now));
  const first = startOfWeek(today);
  const weeks = Math.min(5, Math.ceil(((eventDay.getTime() - first.getTime()) / 86_400_000 + 1) / 7));
  const cells = Array.from({ length: Math.max(1, weeks) * 7 }, (_, i) => addDays(first, i));
  const pinnedFrom = startOfDay(new Date(active && e.featuredFrom ? e.featuredFrom : now));
  const onTop = (d: Date) => d > today && d < eventDay && d <= until && d >= pinnedFrom;
  const cell = Math.min(52, (width - 40) / 7 - 6);
  // In dark mode the "your event" day and the selected option flip to light so they stay visible.
  const eventBg = P.isDark ? POSTER.blush : POSTER.ink;
  const eventFg = P.isDark ? POSTER.ink : POSTER.pink;

  const buy = async () => {
    setBusy(true);
    const r = await pay({ kind: 'boost', amount: opt.price, label: `On top for ${days} days`, eventId: e.id, days: days as 3 | 7 | 14 });
    setBusy(false);
    if (!r.ok && !r.cancelled) useApp.getState().showToast(r.error, 'error');
    if (r.ok) { useApp.getState().promote(e.id, days); tap('success'); setDone(true); }
  };

  const untilWords = w.throughEvent
    ? `On top through your event, ${format(new Date(e.end), 'EEE d')} at ${format(new Date(e.end), 'h a')}.`
    : `On top until ${format(until, 'EEE d')} at ${format(until, 'h a')}.`;

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(23,14,17,0.45)' }}>
      <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" />
      <View style={{ maxHeight: height * 0.92, backgroundColor: P.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' }}>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 20 }} bounces={false}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#C9C2C5', marginTop: 10 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14 }}>
            <Headline color={P.ink} size={Math.min(60, width * 0.15)} style={{ flex: 1 }}>{done ? 'You’re on top' : 'Pin it on top'}</Headline>
            <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close"><Ionicons name="close" size={30} color={P.ink} /></Pressable>
          </View>

          <View style={{ backgroundColor: POSTER.pink, borderTopWidth: 2, borderBottomWidth: 2, borderColor: POSTER.ink, padding: 20, gap: 10 }}>
            <Kicker color={POSTER.ink} size={12}>First thing on Discover</Kicker>
            <OnTopCard event={e} width={Math.min(width - 40, 440)} />
          </View>

          {iphone || notMine || ended ? (
            <View style={{ padding: 20, gap: 14 }}>
              <Body color={P.ink}>
                {notMine ? 'Only the host can pin this event.' : ended ? 'This event has ended.' : 'Pinning an event on top is bought in the Android app or on our website. Apple doesn’t allow this kind of purchase in iPhone apps.'}
              </Body>
              <Pill kind="outline" ink={P.ink} title="Close" onPress={close} />
            </View>
          ) : done ? (
            <View style={{ padding: 20, gap: 16, alignItems: 'center' }}>
              <OnTopStamp size={110} rotate={-8} />
              <Body color={P.ink} style={{ textAlign: 'center' }}>{untilWords} Everyone browsing Discover sees it first.</Body>
              <Pill kind="ink" accent={P.bg} ink={P.ink} title="Done" style={{ alignSelf: 'stretch' }} onPress={close} />
            </View>
          ) : (
            <View style={{ padding: 20, gap: 18 }}>
              {active && <Body color={P.ink} bold size={15}>On top until {format(new Date(e.featuredUntil!), 'EEE d, h a')}. Adding days extends it.</Body>}
              <View style={{ gap: 10 }}>
                <Kicker color={P.ink} size={13}>{format(eventDay, 'MMMM')}</Kicker>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Text key={i} style={{ width: cell, textAlign: 'center', fontFamily: fonts.displayBold, fontSize: 13, color: P.ink }}>{d}</Text>)}
                </View>
                {Array.from({ length: cells.length / 7 }, (_, r) => (
                  <View key={r} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    {cells.slice(r * 7, r * 7 + 7).map((d) => {
                      const isToday = isSameDay(d, today);
                      const isEvent = isSameDay(d, eventDay);
                      const pink = onTop(d);
                      const past = d < today;
                      const after = d > eventDay;
                      return (
                        <View key={d.toISOString()} accessibilityLabel={`${format(d, 'MMMM d')}${isToday ? ', today' : ''}${pink ? ', on top' : ''}${isEvent ? ', your event' : ''}`}
                          style={{
                            width: cell, height: cell, borderRadius: cell / 2, alignItems: 'center', justifyContent: 'center',
                            backgroundColor: isEvent ? eventBg : pink ? POSTER.pink : 'transparent',
                            borderWidth: isToday || pink || isEvent ? 2 : 0, borderColor: P.ink,
                            ...(isEvent ? { outlineWidth: 3, outlineColor: P.ink, outlineOffset: 3 } : {}),
                          }}>
                          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: isEvent ? eventFg : pink ? POSTER.ink : past || after ? '#9A9095' : P.ink, opacity: past ? 0 : 1 }}>{d.getDate()}</Text>
                        </View>
                      );
                    })}
                  </View>
                ))}
                <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 4 }}>
                  {[{ l: 'Today', s: { borderWidth: 2, borderColor: P.ink } }, { l: 'On top', s: { backgroundColor: POSTER.pink, borderWidth: 2, borderColor: P.ink } }, { l: 'Your event', s: { backgroundColor: eventBg } }].map((k) => (
                    <View key={k.l} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={[{ width: 14, height: 14, borderRadius: 7 }, k.s]} />
                      <Body color={P.ink} size={15}>{k.l}</Body>
                    </View>
                  ))}
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                {choices.map((o) => {
                  const sel = o.days === days;
                  return (
                    <Pressable key={o.days} disabled={!o.useful} onPress={() => { tap(); setDays(o.days); }} accessibilityRole="radio" accessibilityState={{ selected: sel, disabled: !o.useful }}
                      accessibilityLabel={`${o.days} days, $${o.price.toFixed(2)}${o.useful ? '' : ', after your event'}`}
                      style={{ flex: 1, minHeight: 116, borderRadius: 16, borderWidth: sel ? 3 : 2, borderColor: sel ? P.ink : P.isDark ? '#3A2230' : '#E5DDE0', backgroundColor: sel ? (P.isDark ? '#2A1A22' : '#F4EFF1') : P.bg, alignItems: 'center', justifyContent: 'center', padding: 8, opacity: o.useful ? 1 : 0.45 }}>
                      <Headline color={P.ink} size={44}>{o.days}</Headline>
                      <Kicker color={P.ink} size={12}>Days</Kicker>
                      <Body color={P.ink} bold size={17}>${o.price.toFixed(2)}</Body>
                      {!o.useful && <Body color={P.muted} size={11}>After your event</Body>}
                    </Pressable>
                  );
                })}
              </View>

              <Pill kind="ink" accent={P.bg} ink={P.ink} loading={busy} disabled={!choices.find((o) => o.days === days)?.useful} title={`Pay $${opt.price.toFixed(2)} once`} onPress={buy} />
              <View style={{ gap: 4 }}>
                <Body color={P.ink} size={15} style={{ textAlign: 'center' }}>{untilWords} No renewal.</Body>
                <Text style={{ textAlign: 'center', fontFamily: fonts.body, fontSize: 14, color: P.muted }}>
                  Paid through Stripe · <Text onPress={() => router.push('/settings/legal')} style={{ textDecorationLine: 'underline', color: P.ink }}>Terms</Text> · <Text onPress={() => router.push('/settings/legal')} style={{ textDecorationLine: 'underline', color: P.ink }}>Privacy</Text>
                </Text>
              </View>
            </View>
          )}
        </ScrollView>
      </View>
    </View>
  );
}
