/** A professional's business page: work, prices, reviews from hosts, and "Request to book" for one of your events. */
import React, { useState } from 'react';
import { Linking, ScrollView, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, Card, Chip, Empty, Field, IconBtn, Pill, Row, Stars, Txt, tap } from '@/components/ui';
import { Sheet } from '@/components/Sheet';
import { ProCover, proPrice } from '@/components/Pros';
import { useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { dayLabel, relTime } from '@/lib/format';

export default function ProPage() {
  const { id, event } = useLocalSearchParams<{ id: string; event?: string }>();
  const me = useMe()!;
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pro = useApp((s) => s.pros.find((p) => p.id === id));
  const reviews = useApp((s) => s.proReviews.filter((r) => r.proId === id).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)));
  const users = useApp((s) => s.users);
  const myEvents = useApp((s) => s.events.filter((e) => e.hostId === s.meId && !['cancelled', 'rejected'].includes(e.status) && new Date(e.end).getTime() > Date.now())
    .sort((a, b) => +new Date(a.start) - +new Date(b.start)));
  const bookings = useApp((s) => s.bookings.filter((b) => b.proId === id && b.hostId === s.meId));
  const [open, setOpen] = useState(false);
  const [eventId, setEventId] = useState(event ?? '');
  const [note, setNote] = useState('');
  const [budget, setBudget] = useState('');
  const [busy, setBusy] = useState(false);
  if (!pro) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}><Empty icon="briefcase-outline" title="Not available" body="This business page isn’t listed right now." action={<Button small title="Back" onPress={() => router.back()} />} /></View>;

  const isMe = pro.id === me.id;
  const owner = users.find((u) => u.id === pro.id);
  const activeFor = (eid: string) => bookings.find((b) => b.eventId === eid && (b.status === 'pending' || b.status === 'accepted'));
  const send = async () => {
    setBusy(true);
    const ok = await useApp.getState().requestBooking(eventId, pro.id, note.trim(), Number(budget) > 0 ? Math.round(Number(budget)) : undefined);
    setBusy(false);
    if (ok) { tap('success'); setOpen(false); setNote(''); setBudget(''); }
  };
  const photoW = (width - 40 - 10) / 2;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <ProCover pro={pro} height={240 + insets.top} />
        <View style={{ position: 'absolute', top: insets.top + 8, left: 16 }}><IconBtn name="chevron-back" tone="glass" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/pros'))} /></View>
        <View style={{ marginTop: -28, backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 14 }}>
          <View style={{ gap: 6 }}>
            <Txt v="label" color={c.accent}>{pro.category}</Txt>
            <Txt v="display">{pro.businessName}</Txt>
            {!!pro.tagline && <Txt muted>{pro.tagline}</Txt>}
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              {pro.reviewCount > 0 ? <Row gap={4}><Stars value={pro.rating} size={13} /><Txt v="small" muted>{pro.rating.toFixed(1)} · {pro.reviewCount} review{pro.reviewCount === 1 ? '' : 's'}</Txt></Row> : <Pill tone="soft" label="New on Cookout" />}
              <Pill tone="soft" icon="location-outline" label={pro.area} />
              {!pro.listed && <Pill tone="gold" label="Hidden" />}
            </Row>
          </View>
          <Row gap={10}>
            <Card style={{ flex: 1, alignItems: 'center', padding: 12 }}><Txt v="h3">{proPrice(pro).replace(' per event', '')}</Txt><Txt v="small" muted>{pro.priceUnit === 'hour' ? 'Per hour' : 'Per event'}</Txt></Card>
            <Card style={{ flex: 1, alignItems: 'center', padding: 12 }}><Txt v="h1">{pro.yearsExperience}</Txt><Txt v="small" muted>Years</Txt></Card>
            <Card style={{ flex: 1, alignItems: 'center', padding: 12 }}><Txt v="h1">{pro.bookingsDone}</Txt><Txt v="small" muted>Events</Txt></Card>
          </Row>
          <Txt>{pro.bio}</Txt>
          {(pro.instagram || pro.website) && (
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              {!!pro.instagram && <Chip icon="logo-instagram" label={`@${pro.instagram}`} onPress={() => Linking.openURL(`https://instagram.com/${encodeURIComponent(pro.instagram!)}`)} />}
              {!!pro.website && pro.website.startsWith('https://') && <Chip icon="globe-outline" label="Website" onPress={() => Linking.openURL(pro.website!)} />}
            </Row>
          )}

          {pro.photos.length > 1 && (
            <View style={{ gap: 10 }}>
              <Txt v="h2">Work</Txt>
              <Row gap={10} style={{ flexWrap: 'wrap' }}>
                {pro.photos.slice(1).map((u) => <Image key={u} source={{ uri: u }} style={{ width: photoW, height: photoW, borderRadius: 16 }} contentFit="cover" accessibilityIgnoresInvertColors />)}
              </Row>
            </View>
          )}

          {bookings.length > 0 && (
            <Card style={{ gap: 4 }}>
              <Txt v="h3">Your bookings</Txt>
              {bookings.map((b) => <Txt key={b.id} v="small" muted>{useApp.getState().events.find((e) => e.id === b.eventId)?.title ?? 'Event'} · {b.status === 'pending' ? 'waiting for an answer' : b.status}</Txt>)}
              <Button small kind="ghost" title="Manage bookings" onPress={() => router.push('/pros/bookings')} style={{ alignSelf: 'flex-start', marginTop: 6 }} />
            </Card>
          )}

          <Txt v="h2">Reviews from hosts</Txt>
          {reviews.length === 0 ? <Txt muted>No reviews yet. Hosts can review after an event together.</Txt> : reviews.map((r) => {
            const h = users.find((u) => u.id === r.hostId);
            return (
              <Card key={r.id} style={{ gap: 8 }}>
                <Row gap={10}><Avatar name={h?.groupName ?? h?.name ?? 'Host'} uri={h?.avatarUri} size={32} /><View style={{ flex: 1 }}><Txt v="bodyStrong">{h?.groupName ?? h?.name ?? 'Host'}</Txt><Txt v="small" muted>{r.eventTitle} · {relTime(r.createdAt)}</Txt></View><Stars value={r.rating} size={12} /></Row>
                <Txt>{r.text}</Txt>
              </Card>
            );
          })}
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: insets.bottom + 12, backgroundColor: c.bg, borderTopWidth: 1, borderColor: c.line, flexDirection: 'row', gap: 10 }}>
        {isMe ? <Button style={{ flex: 1 }} title="Edit my page" icon="create-outline" onPress={() => router.push('/pros/edit')} /> : <>
          <Button kind="secondary" icon="chatbubble-outline" title="Message" onPress={() => router.push(`/chat/${useApp.getState().openThread(pro.id)}`)} disabled={me.blocked.includes(pro.id)} />
          <Button style={{ flex: 1 }} title="Request to book" onPress={() => { if (!eventId && myEvents[0]) setEventId(myEvents[0].id); setOpen(true); }} />
        </>}
      </View>

      <Sheet visible={open} onClose={() => setOpen(false)} title={`Book ${pro.businessName}`} sub={owner ? `They’ll get your request and can accept or decline.` : undefined}>
        {myEvents.length === 0 ? (
          <View style={{ gap: 12 }}>
            <Txt muted>Bookings are for one of your upcoming events. Create an event first, then come back.</Txt>
            <Button title={me.role === 'guest' ? 'Start hosting' : 'Create an event'} onPress={() => { setOpen(false); router.push(me.role === 'guest' ? '/hosting/onboarding' : '/hosting/create'); }} />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            <Txt v="label" muted>For which event?</Txt>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {myEvents.map((e) => <Chip key={e.id} label={`${e.title} · ${dayLabel(e.start)}`} active={eventId === e.id} onPress={() => setEventId(e.id)} />)}
            </ScrollView>
            {!!activeFor(eventId) && <Txt v="small" color={c.accent}>{activeFor(eventId)!.status === 'accepted' ? 'Already booked for this event.' : 'You already asked them for this event.'}</Txt>}
            <Field label="What do you need?" placeholder="Times, the vibe, set-up details, anything they should know" value={note} onChangeText={setNote} multiline maxLength={600} />
            <Field label="Budget (optional)" placeholder="e.g. 300" value={budget} onChangeText={(v) => setBudget(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={7} right={<Txt muted>USD</Txt>} />
            <Button title="Send request" loading={busy} disabled={!eventId || note.trim().length < 10 || !!activeFor(eventId)} onPress={send} />
            <Txt v="small" muted center>You agree on the details and payment together in chat once they accept.</Txt>
          </View>
        )}
      </Sheet>
    </View>
  );
}
