import React, { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Headline, Pill, POSTER, PosterBar, RoundIcon, StreetMap, fitSpan, streetFrom, usePoster } from '@/components/poster';
import { Sheet } from '@/components/Sheet';
import { Empty, Txt, tap } from '@/components/ui';
import { isFeatured, isTruckOut, useApp, useEvent, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { currentPosition, watchPosition } from '@/services/location';
import { BOOST_OPTIONS } from '@/store/app';

type Step = 'start' | 'finding' | 'live' | 'choosePin' | 'pinned';
const HOLD_MS = 20 * 60_000;

/**
 * "Your truck · Today": the host shares where the truck is. Live GPS runs while this screen is open; leaving it
 * keeps the last spot on the map for 20 minutes. A dropped pin stays until "Done serving".
 */
export default function YourTruck() {
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = useEvent(id);
  const me = useMe();
  const P = usePoster('white');
  const { c } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const truck = e?.truck;
  const out = !!e && isTruckOut(e);
  const [step, setStep] = useState<Step>(out ? (truck!.mode === 'gps' ? 'live' : 'pinned') : 'start');
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(truck && out ? { lat: truck.lat, lng: truck.lng } : null);
  const [err, setErr] = useState('');
  const [menu, setMenu] = useState(false);
  const [now, setNow] = useState(Date.now());
  const stop = useRef<null | (() => void)>(null);
  const stepRef = useRef(step);
  stepRef.current = step;

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  // First guess for the map: where the truck was last, else the phone's position, else the event's address.
  useEffect(() => {
    if (spot || !e) return;
    currentPosition().then((p) => setSpot(p.real ? { lat: p.lat, lng: p.lng } : { lat: e.venue.lat, lng: e.venue.lng }));
  }, [e, spot]);

  const update = (p: { lat: number; lng: number }, mode: 'gps' | 'pin', holdUntil: string | null = null) =>
    useApp.getState().setTruck(id, { live: true, mode, lat: p.lat, lng: p.lng, updatedAt: new Date().toISOString(), holdUntil });

  // Live GPS is a rolling 20-minute lease: every update (at most one per 30 s) and a once-a-minute check-in push it
  // forward. However the host leaves (another screen, lock, app closed, battery dead), the truck drops off the map
  // 20 minutes after the last update instead of staying "live" in a stale spot.
  const lastSent = useRef(0);
  const latest = useRef<{ lat: number; lng: number } | null>(null);
  const stillSharing = () => {
    const t = useApp.getState().events.find((x) => x.id === id)?.truck;
    return !!t?.live && t.mode === 'gps';
  };
  const sendGps = (p: { lat: number; lng: number }, force = false) => {
    latest.current = p;
    const t = Date.now();
    if (!force && t - lastSent.current < 30_000) return;
    lastSent.current = t;
    update(p, 'gps', new Date(t + HOLD_MS).toISOString());
  };
  useEffect(() => {
    const beat = setInterval(() => {
      if (stepRef.current === 'live' && latest.current && stillSharing() && Date.now() - lastSent.current >= 55_000) sendGps(latest.current, true);
    }, 15_000);
    return () => clearInterval(beat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startGps = async () => {
    setErr(''); setStep('finding');
    try {
      const first = await currentPosition();
      if (!first.real) throw new Error('Location is off for The Cookout. Turn it on in your phone settings, or drop a pin instead.');
      setSpot({ lat: first.lat, lng: first.lng });
      sendGps({ lat: first.lat, lng: first.lng }, true);
      stop.current?.();
      stop.current = await watchPosition((q) => { if (stepRef.current !== 'live' && stepRef.current !== 'finding') return; setSpot(q); sendGps(q); });
      stepRef.current = 'live'; setStep('live'); tap('success');
    } catch (x) {
      setErr((x as Error).message); setStep('start'); tap('warning');
    }
  };

  // "Done serving" (or a pin) from anywhere else: stop this screen's GPS so nothing puts the truck back on the map.
  const sharingGps = !!truck?.live && truck.mode === 'gps';
  useEffect(() => {
    if (!sharingGps && stepRef.current === 'live') {
      stop.current?.(); stop.current = null; latest.current = null; stepRef.current = 'start'; setStep('start');
    }
  }, [sharingGps]);

  // Coming back while the 20-minute hold is running: pick live sharing straight back up.
  useEffect(() => {
    if (e && out && truck?.mode === 'gps' && !stop.current) void startGps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving the screen stops GPS; the last spot stays up until its 20-minute lease runs out.
  useEffect(() => () => {
    stop.current?.(); stop.current = null;
    if (stepRef.current === 'live' && latest.current && stillSharing()) sendGps(latest.current, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!e || !me) return null;
  if (e.hostId !== me.id) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}><Empty icon="lock-closed-outline" title="Only the host can share this truck’s spot" body="Sign in with the account that created this event." /></View>;
  if (e.category !== 'Food Truck') return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}><Empty icon="bus-outline" title="Location sharing is for food trucks" body="Set the event type to Food truck to share your spot." /></View>;

  // Update the refs right away too: the screen may close before React re-renders, and the leave-screen step reads them.
  const doneServing = () => {
    stop.current?.(); stop.current = null; latest.current = null; stepRef.current = 'start';
    useApp.getState().setTruck(id, null); setStep('start'); tap('success');
    if (router.canGoBack()) router.back();
  };
  const usePin = () => { stop.current?.(); stop.current = null; latest.current = null; stepRef.current = 'choosePin'; setStep('choosePin'); };
  const sharePin = () => { if (!spot) return; update(spot, 'pin'); stepRef.current = 'pinned'; setStep('pinned'); tap('success'); };

  const live = step === 'live' || step === 'pinned';
  const title = step === 'choosePin' ? 'Drop your pin' : live ? 'You’re on the map' : 'Show people where you are';
  const mins = truck ? Math.max(0, Math.floor((now - new Date(truck.updatedAt).getTime()) / 60_000)) : 0;
  const mapH = Math.round(Math.min(height * (live ? 0.38 : 0.44), width * 1.1));
  const center = spot ?? { lat: e.venue.lat, lng: e.venue.lng };
  const span = fitSpan(center, [], mapH / width, 0.7);
  const shortName = (me.groupName ?? me.name).replace(/\s+(BBQ|Grill|Kitchen)$/i, '');
  const letter = (me.groupName ?? me.name).charAt(0);
  const showBoost = live && Platform.OS === 'android' && !isFeatured(e);
  const cheapestBoost = Math.min(...BOOST_OPTIONS.map((o) => o.price));

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} bounces={false}>
        <PosterBar title="Your truck · Today" color={P.ink} right={<RoundIcon name={Platform.OS === 'ios' ? 'ellipsis-horizontal' : 'ellipsis-vertical'} color={P.ink} onPress={() => setMenu(true)} label="More" />} />
        <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 }}>
          <Headline color={P.ink} size={Math.min(72, width * 0.19)}>{title}</Headline>
        </View>

        <StreetMap
          tone="white" height={mapH} center={center} span={span} streetLabel={streetFrom(e.venue.address)}
          you={step === 'start' && spot ? spot : null}
          finding={step === 'finding'}
          onPressMap={step === 'choosePin' ? (p) => setSpot(p) : undefined}
          pins={step === 'start' || !spot ? [] : [{ id: 'me', lat: spot.lat, lng: spot.lng, letter, focus: true, label: live ? `${shortName} · you` : undefined }]}
        />

        <View style={{ padding: 20, gap: 16 }}>
          {live && (
            <View>
              <Headline color={P.ink} size={64}>{mins < 1 ? 'Now' : mins}{mins >= 1 && <Headline color={P.ink} size={36}> min</Headline>}</Headline>
              <Body color={P.muted} size={15}>{step === 'live' ? 'since your spot updated' : 'since you dropped your pin'}</Body>
            </View>
          )}
          <Body color={P.muted}>
            {step === 'start' && 'Guests see your pin on your flyer and on the trucks map.'}
            {step === 'finding' && `Finding you on ${streetFrom(e.venue.address).replace(/\s+(SW|SE|NW|NE)$/, '')}.`}
            {step === 'live' && 'Leave this screen and your pin holds 20 min.'}
            {step === 'choosePin' && 'Tap the map where the truck is parked.'}
            {step === 'pinned' && 'Your pin stays put until you tap Done serving.'}
          </Body>
          {!!err && <Body color={POSTER.hot} bold size={15}>{err}</Body>}

          {showBoost && (
            <View style={{ borderWidth: 2, borderColor: POSTER.ink, backgroundColor: POSTER.pink, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Body color={POSTER.ink} bold size={18}>Put your flyer on top of Discover</Body>
                <Body color={POSTER.ink} size={14}>From ${cheapestBoost.toFixed(2)}, once</Body>
              </View>
              <Pill small title="Pick days" onPress={() => router.push(`/hosting/promote/${e.id}`)} />
            </View>
          )}

          {(step === 'start' || step === 'finding') && (
            <View style={{ gap: 12 }}>
              <Pill kind="ink" accent={P.bg} ink={P.ink} title={step === 'finding' ? 'Finding you…' : 'Share where the truck is'} disabled={step === 'finding'} onPress={startGps} />
              <Pill kind="outline" ink={P.ink} title="Drop a pin instead" onPress={usePin} />
            </View>
          )}
          {step === 'choosePin' && (
            <View style={{ gap: 12 }}>
              <Pill kind="ink" accent={P.bg} ink={P.ink} title="Share this spot" disabled={!spot} onPress={sharePin} />
              <Pill kind="outline" ink={P.ink} title="Share live location instead" onPress={startGps} />
            </View>
          )}
          {live && (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Pill kind="outline" ink={P.ink} style={{ flex: 1, paddingHorizontal: 10 }} title={step === 'live' ? 'Use a pin instead' : 'Move the pin'} onPress={usePin} />
              <Pill kind="ink" accent={P.bg} ink={P.ink} style={{ flex: 1, paddingHorizontal: 10 }} title="Done serving" onPress={doneServing} />
            </View>
          )}
        </View>
      </ScrollView>

      <Sheet visible={menu} onClose={() => setMenu(false)} title={e.title}>
        <View style={{ gap: 10 }}>
          <Pill kind="outline" ink={c.ink} title="See what guests see" icon="eye-outline" onPress={() => { setMenu(false); router.push(`/event/${e.id}`); }} />
          <Pill kind="outline" ink={c.ink} title="Manage event" icon="settings-outline" onPress={() => { setMenu(false); router.push(`/hosting/manage/${e.id}`); }} />
          <Txt v="small" muted center>Live location only runs while this screen is open.</Txt>
        </View>
      </Sheet>
    </View>
  );
}
