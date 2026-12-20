import { useCommunity } from '@/store/community';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, FadeInRight, FadeOutLeft, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { Calendar } from 'react-native-calendars';
import * as ImagePicker from 'expo-image-picker';
import { format, setHours, setMinutes, startOfDay } from 'date-fns';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Chip, Field, IconBtn, Pill, Row, Screen, ToggleRow, Txt, tap } from '@/components/ui';
import { Flyer } from '@/components/Flyer';
import { MapBlock } from '@/components/MapBlock';
import { useApp, useMe, planAllows } from '@/store/app';
import { FREE_EVENT_LIMIT, freeEventsUsed, needsUpgradeForNewEvent } from '@/lib/limits';
import { useTheme } from '@/theme/ThemeProvider';
import { flyerPalettes, fonts, palette, type FlyerMotif } from '@/theme/tokens';
import { CATEGORIES, DIET_LABEL, DIET_TAGS, type Category, type CookoutEvent, type PickupSlot, type SaleItem } from '@/data/types';
import { PromoVideo, AllergenPicker } from '@/components/Extras';
import { currentPosition } from '@/services/location';
import { DEFAULT_CENTER } from '@/data/seed';
import { clock, uid } from '@/lib/format';

/** Build pickup windows across the event, keeping orders already booked into a window that still exists. */
function buildSlots(start: Date, end: Date, everyMin: number, capacity: number, prev: PickupSlot[] = []): PickupSlot[] {
  const out: PickupSlot[] = [];
  for (let t = start.getTime(); t < end.getTime() && out.length < 48; t += everyMin * 60000) {
    const iso = new Date(t).toISOString();
    const old = prev.find((p) => p.start === iso);
    out.push({ id: old?.id ?? uid('s'), start: iso, capacity: Math.max(capacity, old?.taken ?? 0), taken: old?.taken ?? 0 });
  }
  return out;
}

const STEPS = ['Basics', 'Date & time', 'Venue', 'Look', 'Plates & tickets', 'Review'];
const HOURS = Array.from({ length: 31 }, (_, i) => 7 * 60 + i * 30); // 7:00 → 22:00
const DURATIONS = [2, 3, 4, 6, 8, 10];
const MOTIFS: FlyerMotif[] = ['sun', 'flame', 'stripes', 'dots', 'wave', 'checker'];

export default function CreateEvent() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useApp((s) => s.events.find((e) => e.id === id));
  const me = useMe()!;
  const used = useApp((st) => freeEventsUsed(st.events, me.id));
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [step, setStep] = useState(0);
  const [errs, setErrs] = useState<Record<string, string>>({});

  const start0 = existing ? new Date(existing.start) : setHours(startOfDay(new Date(Date.now() + 7 * 86400000)), 13);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [tagline, setTagline] = useState(existing?.tagline ?? '');
  const [category, setCategory] = useState<Category>(existing?.category ?? 'Food');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [writing, setWriting] = useState(false);
  const [date, setDate] = useState(format(start0, 'yyyy-MM-dd'));
  const [startMin, setStartMin] = useState(start0.getHours() * 60 + start0.getMinutes());
  const [duration, setDuration] = useState(existing ? Math.max(1, Math.round((+new Date(existing.end) - +new Date(existing.start)) / 3600000)) : 4);
  const [venueName, setVenueName] = useState(existing?.venue.name ?? '');
  const [address, setAddress] = useState(existing?.venue.address ?? '');
  const [pin, setPin] = useState(existing ? { lat: existing.venue.lat, lng: existing.venue.lng } : DEFAULT_CENTER);
  const [coverUri, setCover] = useState(existing?.coverUri);
  const [pal, setPal] = useState(existing?.flyer.palette ?? 0);
  const [motif, setMotif] = useState<FlyerMotif>(existing?.flyer.motif ?? 'sun');
  const [capacity, setCapacity] = useState(String(existing?.capacity ?? 100));
  const canSell = planAllows(me.plan, 'sales');
  const [isFree, setFree] = useState(existing ? existing.isFree || !canSell : !canSell);
  const [items, setItems] = useState<SaleItem[]>(existing?.items.length ? existing.items : [{ id: uid('i'), name: 'Plate', kind: 'plate', price: 15, qty: 50, sold: 0 }]);
  const [donations, setDonations] = useState(existing?.donations ?? false);
  const [isPrivate, setPrivate] = useState(existing?.isPrivate ?? false);
  const [videoUri, setVideo] = useState(existing?.videoUri);
  const [useSlots, setUseSlots] = useState(!!existing?.pickupSlots?.length);
  const [slotEvery, setSlotEvery] = useState(() => {
    const s = existing?.pickupSlots;
    return s && s.length > 1 ? Math.round((+new Date(s[1].start) - +new Date(s[0].start)) / 60000) : 60;
  });
  const [slotCap, setSlotCap] = useState(String(existing?.pickupSlots?.[0]?.capacity ?? 20));

  const start = setMinutes(setHours(new Date(`${date}T00:00:00`), Math.floor(startMin / 60)), startMin % 60);
  const end = new Date(start.getTime() + duration * 3600000);

  const draft: CookoutEvent = useMemo(() => ({
    id: existing?.id ?? 'preview', hostId: me.id, title: title || 'Your event name', tagline, category, description, start: start.toISOString(), end: end.toISOString(),
    venue: { name: venueName, address, lat: pin.lat, lng: pin.lng }, capacity: Number(capacity) || 0, items: isFree ? [] : items, isFree, isPrivate, donations: donations && canSell,
    status: existing?.status ?? 'draft', flyer: { palette: pal, motif }, coverUri, videoUri, volunteerRoles: existing?.volunteerRoles ?? [], rsvps: existing?.rsvps ?? [], createdAt: '', updatedAt: '',
    pickupSlots: !isFree && useSlots ? buildSlots(start, end, slotEvery, Number(slotCap) || 1, existing?.pickupSlots) : [],
    waitlist: existing?.waitlist,
  }), [existing, me.id, title, tagline, category, description, start, end, venueName, address, pin, capacity, isFree, items, isPrivate, donations, canSell, pal, motif, coverUri, videoUri, useSlots, slotEvery, slotCap]);

  const blockedByLimit = !existing && needsUpgradeForNewEvent(me.plan, used);

  const validate = (s: number) => {
    const e: Record<string, string> = {};
    if (s === 0) { if (title.trim().length < 3) e.title = 'Give it a name people will remember.'; if (description.trim().length < 20) e.description = 'Tell guests what to expect (20+ characters).'; }
    if (s === 1 && start.getTime() < Date.now()) e.date = 'Pick a time in the future.';
    if (s === 2) { if (!venueName.trim()) e.venueName = 'Where is it?'; if (!address.trim()) e.address = 'Add the street address so guests can find you.'; }
    if (s === 4 && !isFree) {
      if (items.some((i) => !i.name.trim() || i.price <= 0 || i.qty <= 0)) e.items = 'Every item needs a name, a price above $0 and a quantity.';
      if (!items.length) e.items = 'Add at least one plate or ticket, or make the event free.';
    }
    setErrs(e);
    if (Object.keys(e).length) tap('warning');
    return Object.keys(e).length === 0;
  };

  const [saving, setSaving] = useState<{ label: string; pct: number } | null>(null);
  const save = async (submit: boolean) => {
    if (saving) return;
    if (submit) for (const s of [0, 1, 2, 4]) if (!validate(s)) { setStep(s); return; }
    const { id: _ignore, status: _s, createdAt: _c, updatedAt: _u, hostId: _h, ...rest } = draft;
    setSaving({ label: 'Saving', pct: 0 });
    const nid = await useApp.getState().saveEvent({ ...(existing ? { id: existing.id } : {}), ...rest, title: title.trim() || 'Untitled cookout' }, submit, (label, pct) => setSaving({ label, pct }));
    setSaving(null);
    if (!nid) { tap('warning'); return; }
    tap('success');
    router.replace(submit ? `/hosting/manage/${nid}?submitted=1` : `/hosting/manage/${nid}`);
  };

  const next = () => { if (!validate(step)) return; tap(); setStep(Math.min(5, step + 1)); };
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: withSpring((step + 1) / STEPS.length, { damping: 20 }) }] }), [step]);

  const pickCover = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [3, 4], quality: 0.8 });
    if (!r.canceled) setCover(r.assets[0].uri);
  };

  const pickVideo = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsEditing: true, videoMaxDuration: 30, quality: 0.7 });
    if (r.canceled) return;
    const a = r.assets[0];
    // Keep uploads small and short: storage rules also cap videos at 50 MB.
    if ((a.duration ?? 0) > 31000) { setErrs({ video: 'Keep the clip to 30 seconds or less.' }); return; }
    if ((a.fileSize ?? 0) > 50 * 1024 * 1024) { setErrs({ video: 'That clip is over 50 MB. Trim it and try again.' }); return; }
    setErrs({}); setVideo(a.uri);
  };

  if (blockedByLimit) {
    return (
      <Screen padded>
        <Row style={{ paddingVertical: 8 }}><IconBtn name="close" label="Close" onPress={() => router.back()} /></Row>
        <View style={{ flex: 1, justifyContent: 'center', gap: 14 }}>
          <Ionicons name="lock-closed" size={44} color={c.accent} />
          <Txt v="display">You’ve used your {FREE_EVENT_LIMIT} free events.</Txt>
          <Txt muted>The Free plan includes {FREE_EVENT_LIMIT} events. Upgrade to Silver or higher to create your next one, with unlimited events and live RSVP tracking.</Txt>
          <Button title="Upgrade to keep hosting" onPress={() => router.replace('/hosting/plans')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ paddingHorizontal: 16, gap: 10, paddingBottom: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <IconBtn name={step === 0 ? 'close' : 'arrow-back'} label="Back" onPress={() => (step === 0 ? router.back() : setStep(step - 1))} />
          <View style={{ alignItems: 'center' }}>
            <Txt v="label" muted>{existing ? 'Edit event' : 'New event'} · {step + 1}/{STEPS.length}</Txt>
            <Txt v="h3">{STEPS[step]}</Txt>
          </View>
          <Pressable accessibilityRole="button" onPress={() => save(false)} hitSlop={8} style={{ width: 70, alignItems: 'flex-end' }}><Txt v="bodyStrong" color={c.accent}>Save draft</Txt></Pressable>
        </Row>
        <View style={{ height: 4, backgroundColor: c.surfaceAlt, borderRadius: 2, overflow: 'hidden' }}>
          <Animated.View style={[{ height: 4, width: '100%', backgroundColor: c.accent, transformOrigin: 'left' }, bar]} />
        </View>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {existing?.adminNote && (existing.status === 'changes' || existing.status === 'rejected') && (
            <Card tone="alt" style={{ flexDirection: 'row', gap: 10 }}>
              <Ionicons name="chatbox-ellipses-outline" size={20} color={c.accent} />
              <View style={{ flex: 1 }}><Txt v="label" color={c.accent}>Note from the Cookout team</Txt><Txt>{existing.adminNote}</Txt></View>
            </Card>
          )}
          <Animated.View key={step} entering={FadeInRight.springify().damping(20)} exiting={FadeOutLeft.duration(100)} style={{ gap: 16 }}>
            {step === 0 && (
              <>
                <Field label="Event name" value={title} onChangeText={setTitle} placeholder="e.g. Oxtail Saturday" maxLength={40} error={errs.title} />
                <Field label="Tagline (optional)" value={tagline} onChangeText={setTagline} placeholder="Plates until they run out" maxLength={50} />
                <Txt v="label" muted>Category</Txt>
                <Row gap={8} style={{ flexWrap: 'wrap' }}>{CATEGORIES.map((k) => <Chip key={k} label={k} active={category === k} onPress={() => setCategory(k)} />)}</Row>
                <Field label="Description" value={description} onChangeText={setDescription} multiline placeholder="What’s on the menu? Is there seating? Parking? Kids welcome?" maxLength={800} error={errs.description} />
                <Button small kind="secondary" icon="sparkles-outline" title={writing ? 'Writing…' : 'Write it for me'} loading={writing} onPress={async () => {
                  setWriting(true);
                  const r = await useCommunity.getState().writeListing({ title: title || undefined, category, notes: description || undefined, items: items.filter((i) => i.name.trim()).map((i) => ({ name: i.name.trim(), price: i.price })), venue: venueName || undefined, tone: 'warm' });
                  setWriting(false);
                  if (r) { if (!title.trim()) setTitle(r.title); if (!tagline.trim()) setTagline(r.tagline); setDescription(r.description); tap('success'); }
                }} />
                <Txt v="small" muted>Uses your name, menu and notes. Read it over and change anything before you post.</Txt>
              </>
            )}

            {step === 1 && (
              <>
                <View style={{ borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
                  <Calendar
                    current={date}
                    minDate={format(new Date(), 'yyyy-MM-dd')}
                    onDayPress={(d: { dateString: string }) => { tap(); setDate(d.dateString); }}
                    markedDates={{ [date]: { selected: true, selectedColor: palette.ember } }}
                    theme={{
                      calendarBackground: c.surface, dayTextColor: c.ink, monthTextColor: c.ink, textDisabledColor: c.line, arrowColor: c.accent, todayTextColor: c.accent,
                      textDayFontFamily: fonts.bodyMedium, textMonthFontFamily: fonts.displayBold, textDayHeaderFontFamily: fonts.bodySemi, textSectionTitleColor: c.muted,
                    }}
                  />
                </View>
                <Txt v="label" muted>Starts at</Txt>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {HOURS.map((m) => <Chip key={m} label={format(setMinutes(setHours(new Date(), Math.floor(m / 60)), m % 60), 'h:mm a')} active={startMin === m} onPress={() => setStartMin(m)} />)}
                </ScrollView>
                <Txt v="label" muted>How long?</Txt>
                <Row gap={8} style={{ flexWrap: 'wrap' }}>{DURATIONS.map((d) => <Chip key={d} label={`${d} hours`} active={duration === d} onPress={() => setDuration(d)} />)}</Row>
                <Card tone="alt"><Txt v="h3">{format(start, 'EEEE, MMMM d')}</Txt><Txt muted>{format(start, 'h:mm a')} – {format(end, 'h:mm a')}</Txt></Card>
                {!!errs.date && <Txt color={c.danger}>{errs.date}</Txt>}
              </>
            )}

            {step === 2 && (
              <>
                <Field label="Venue name" value={venueName} onChangeText={setVenueName} placeholder="e.g. My backyard, Adair Park" error={errs.venueName} />
                <Field label="Street address" value={address} onChangeText={setAddress} placeholder="1184 Cascade Ave SW, Atlanta, GA" error={errs.address} />
                <Row style={{ justifyContent: 'space-between' }}>
                  <Txt v="label" muted>Drop the pin</Txt>
                  <Pressable accessibilityRole="button" onPress={async () => { const p = await currentPosition(); setPin({ lat: p.lat, lng: p.lng }); }} hitSlop={8}><Row gap={4}><Ionicons name="locate" size={16} color={c.accent} /><Txt v="bodyStrong" color={c.accent}>Use my location</Txt></Row></Pressable>
                </Row>
                <MapBlock center={pin} pin={pin} onPinChange={setPin} height={260} zoom={0.02} />
                <Txt v="small" muted>Tap the map or drag the pin to the exact spot — especially handy for parks and parking lots.</Txt>
                <ToggleRow icon="lock-closed-outline" title="Private event" sub="Guests ask to come; you accept or decline. Address stays hidden until accepted." value={isPrivate} onChange={setPrivate} />
              </>
            )}

            {step === 3 && (
              <>
                <View style={{ alignItems: 'center' }}><Tilt><Flyer event={draft} width={width * 0.6} height={width * 0.6 * 1.32} hostName={me.groupName ?? me.name} /></Tilt></View>
                <Row gap={10}>
                  <Button style={{ flex: 1 }} small kind="secondary" icon="image-outline" title={coverUri ? 'Change photo' : 'Add a cover photo'} onPress={pickCover} />
                  {coverUri && <Button small kind="ghost" icon="trash-outline" title="Remove" onPress={() => setCover(undefined)} />}
                </Row>
                <Txt v="small" muted>Tip: a real photo of your plates gets more saves.</Txt>
                {videoUri ? (
                  <View style={{ gap: 8 }}>
                    <PromoVideo uri={videoUri} height={180} />
                    <Row gap={10}>
                      <Button style={{ flex: 1 }} small kind="secondary" icon="videocam-outline" title="Change video" onPress={pickVideo} />
                      <Button small kind="ghost" icon="trash-outline" title="Remove" onPress={() => setVideo(undefined)} />
                    </Row>
                  </View>
                ) : (
                  <Button small kind="secondary" icon="videocam-outline" title="Add a 30-second video (optional)" onPress={pickVideo} />
                )}
                {!!errs.video && <Txt color={c.danger}>{errs.video}</Txt>}
                <Txt v="label" muted>Colors</Txt>
                <Row gap={10} style={{ flexWrap: 'wrap' }}>
                  {flyerPalettes.map((p, i) => (
                    <Pressable key={i} onPress={() => { tap(); setPal(i); }} accessibilityLabel={`Color option ${i + 1}`} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: p.bg, borderWidth: pal === i ? 3 : 1, borderColor: pal === i ? c.ink : c.line, alignItems: 'center', justifyContent: 'center' }}>
                      <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: p.accent }} />
                    </Pressable>
                  ))}
                </Row>
                <Txt v="label" muted>Pattern</Txt>
                <Row gap={8} style={{ flexWrap: 'wrap' }}>{MOTIFS.map((m) => <Chip key={m} label={m[0].toUpperCase() + m.slice(1)} active={motif === m} onPress={() => setMotif(m)} />)}</Row>
              </>
            )}

            {step === 4 && (
              <>
                <Field label="Capacity" value={capacity} onChangeText={(t) => setCapacity(t.replace(/\D/g, ''))} keyboardType="number-pad" hint="Most people you can serve or fit." />
                {!canSell ? (
                  <Card tone="alt" style={{ gap: 8 }}>
                    <Row gap={8}><Ionicons name="lock-closed" size={18} color={c.accent} /><Txt v="h3">Selling plates is a Gold feature</Txt></Row>
                    <Txt muted>On {me.plan === 'free' ? 'Free' : 'Silver'}, events are free with RSVPs. Upgrade to sell plates and tickets in the app and take donations.</Txt>
                    <Button small title="See plans" onPress={() => router.push('/hosting/plans')} />
                  </Card>
                ) : (
                  <>
                    <ToggleRow icon="gift-outline" title="Free event" sub="Guests RSVP instead of paying" value={isFree} onChange={setFree} />
                    {!isFree && (
                      <View style={{ gap: 12 }}>
                        {items.map((it, k) => (
                          <Animated.View key={it.id} entering={FadeInDown}>
                            <Card style={{ gap: 10 }}>
                              <Row style={{ justifyContent: 'space-between' }}>
                                <Row gap={6}>
                                  <Chip label="Plate" active={it.kind === 'plate'} onPress={() => setItems(items.map((x) => (x.id === it.id ? { ...x, kind: 'plate' } : x)))} />
                                  <Chip label="Ticket" active={it.kind === 'ticket'} onPress={() => setItems(items.map((x) => (x.id === it.id ? { ...x, kind: 'ticket' } : x)))} />
                                </Row>
                                {items.length > 1 && it.sold === 0 && <IconBtn name="trash-outline" label="Remove item" onPress={() => setItems(items.filter((x) => x.id !== it.id))} size={38} />}
                              </Row>
                              <Field value={it.name} onChangeText={(t) => setItems(items.map((x) => (x.id === it.id ? { ...x, name: t } : x)))} placeholder={it.kind === 'plate' ? 'e.g. Oxtail plate' : 'e.g. General admission'} />
                              <Field value={it.description ?? ''} onChangeText={(t) => setItems(items.map((x) => (x.id === it.id ? { ...x, description: t } : x)))} placeholder="What’s included (optional)" />
                              <Row gap={10}>
                                <View style={{ flex: 1 }}><Field label="Price ($)" value={it.price ? String(it.price) : ''} keyboardType="decimal-pad" onChangeText={(t) => setItems(items.map((x) => (x.id === it.id ? { ...x, price: Number(t.replace(/[^\d.]/g, '')) || 0 } : x)))} /></View>
                                <View style={{ flex: 1 }}><Field label="How many" value={it.qty ? String(it.qty) : ''} keyboardType="number-pad" onChangeText={(t) => setItems(items.map((x) => (x.id === it.id ? { ...x, qty: Math.max(it.sold, Number(t.replace(/\D/g, '')) || 0) } : x)))} /></View>
                              </Row>
                              <Txt v="label" muted>Diet labels</Txt>
                              <Row gap={6} style={{ flexWrap: 'wrap' }}>
                                {DIET_TAGS.map((d) => {
                                  const on = !!it.tags?.includes(d);
                                  return <Chip key={d} label={DIET_LABEL[d]} active={on} onPress={() => setItems(items.map((x) => (x.id === it.id ? { ...x, tags: on ? (x.tags ?? []).filter((t) => t !== d) : [...(x.tags ?? []), d] } : x)))} />;
                                })}
                              </Row>
                              <AllergenPicker value={it.allergenTags ?? []} onChange={(v) => setItems(items.map((x) => (x.id === it.id ? { ...x, allergenTags: v } : x)))} />
                              <Field value={it.allergens ?? ''} onChangeText={(t) => setItems(items.map((x) => (x.id === it.id ? { ...x, allergens: t } : x)))} placeholder="Anything else, e.g. cooked in peanut oil (optional)" maxLength={80} />
                              {it.sold > 0 && <Pill tone="soft" label={`${it.sold} already sold`} />}
                              {k === 0 && <Txt v="small" muted>Guests see your price plus the $2.50 service fee as one number. You keep your full price.</Txt>}
                            </Card>
                          </Animated.View>
                        ))}
                        <Button kind="ghost" icon="add" title="Add another item" onPress={() => setItems([...items, { id: uid('i'), name: '', kind: 'plate', price: 10, qty: 30, sold: 0 }])} />
                        {!!errs.items && <Txt color={c.danger}>{errs.items}</Txt>}
                      </View>
                    )}
                    {!isFree && (
                      <>
                        <ToggleRow icon="time-outline" title="Pickup time slots" sub="Guests pick a window at checkout, so plates are ready and lines stay short" value={useSlots} onChange={setUseSlots} />
                        {useSlots && (
                          <Card tone="alt" style={{ gap: 10 }}>
                            <Txt v="label" muted>A new window every</Txt>
                            <Row gap={8}>{[30, 60].map((m) => <Chip key={m} label={m === 30 ? '30 minutes' : '1 hour'} active={slotEvery === m} onPress={() => setSlotEvery(m)} />)}</Row>
                            <Field label="Orders per window" value={slotCap} onChangeText={(t) => setSlotCap(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" />
                            <Txt v="small" muted>{draft.pickupSlots?.length ?? 0} windows from {clock(start.toISOString())} to {clock(end.toISOString())}.</Txt>
                          </Card>
                        )}
                      </>
                    )}
                    <ToggleRow icon="heart-outline" title="Take donations" sub="Guests can add a gift at checkout" value={donations} onChange={setDonations} />
                  </>
                )}
                {!planAllows(me.plan, 'volunteers') && <Txt v="small" muted>Volunteer roles and guest lists are on Platinum.</Txt>}
              </>
            )}

            {step === 5 && (
              <>
                <View style={{ alignItems: 'center' }}><Tilt><Flyer event={draft} width={width * 0.62} height={width * 0.62 * 1.32} hostName={me.groupName ?? me.name} /></Tilt></View>
                <Card style={{ gap: 10 }}>
                  <Summary label="Name" value={title} onEdit={() => setStep(0)} />
                  <Summary label="When" value={`${format(start, 'EEE, MMM d · h:mm a')} – ${format(end, 'h:mm a')}`} onEdit={() => setStep(1)} />
                  <Summary label="Where" value={`${venueName}${isPrivate ? ' (private)' : ''}\n${address}`} onEdit={() => setStep(2)} />
                  <Summary label="Plates & tickets" value={isFree ? 'Free · RSVP' : items.map((i) => `${i.name} — $${i.price} × ${i.qty}`).join('\n')} onEdit={() => setStep(4)} />
                  {!!draft.pickupSlots?.length && <Summary label="Pickup" value={`${draft.pickupSlots.length} windows · ${slotCap} orders each`} onEdit={() => setStep(4)} />}
                  {!!videoUri && <Summary label="Video" value="Promo clip added" onEdit={() => setStep(3)} />}
                </Card>
                <Card tone="alt" style={{ flexDirection: 'row', gap: 10 }}>
                  <Ionicons name="shield-checkmark-outline" size={20} color={c.success} />
                  <Txt v="small" style={{ flex: 1 }}>Every new or changed event is checked by the Cookout team before it shows on Discover — usually within a few hours.</Txt>
                </Card>
              </>
            )}
          </Animated.View>
        </ScrollView>
        <View style={{ padding: 20, paddingTop: 10, borderTopWidth: 1, borderColor: c.line }}>
          {!!saving && (
            <View style={{ gap: 6, marginBottom: 10 }}>
              <Txt v="small" muted>{saving.label}{saving.pct > 0 && saving.pct < 1 ? ` · ${Math.round(saving.pct * 100)}%` : '…'}</Txt>
              <View style={{ height: 4, backgroundColor: c.surfaceAlt, borderRadius: 2, overflow: 'hidden' }}><View style={{ width: `${Math.max(5, saving.pct * 100)}%`, height: 4, backgroundColor: c.accent }} /></View>
            </View>
          )}
          {step < 5 ? <Button title="Continue" icon="arrow-forward" onPress={next} /> : <Button title={existing?.status === 'approved' ? 'Submit changes for review' : 'Send for review'} icon="paper-plane-outline" loading={!!saving} onPress={() => save(true)} />}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Summary({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  const { c } = useTheme();
  return (
    <Row style={{ alignItems: 'flex-start' }} gap={10}>
      <View style={{ flex: 1 }}><Txt v="label" muted>{label}</Txt><Txt>{value}</Txt></View>
      <Pressable accessibilityRole="button" onPress={onEdit} hitSlop={8}><Txt v="bodyStrong" color={c.accent}>Edit</Txt></Pressable>
    </Row>
  );
}

/** Slow 3D sway so the flyer preview feels like a printed poster in hand. */
function Tilt({ children }: { children: React.ReactNode }) {
  const [t, setT] = useState(0);
  React.useEffect(() => { const i = setInterval(() => setT((x) => x + 1), 2400); return () => clearInterval(i); }, []);
  const a = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateY: withSpring(`${t % 2 ? 9 : -9}deg`, { damping: 30, stiffness: 20 }) }, { rotateX: withSpring(`${t % 2 ? -4 : 4}deg`, { damping: 30, stiffness: 20 }) }] }), [t]);
  return <Animated.View style={[{ shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: 14 }, elevation: 10 }, a]}>{children}</Animated.View>;
}
