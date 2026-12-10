/**
 * Bookings, both ways. "Requests for me": what hosts asked my business for (accept / decline).
 * "Pros I booked": requests I sent as a host, with cancel, chat, and a review once the event is over.
 */
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Card, Empty, Field, Header, Pill, Row, Screen, Segmented, Stars, Txt, tap } from '@/components/ui';
import { ConfirmSheet, Sheet } from '@/components/Sheet';
import { useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { dayLabel, relTime } from '@/lib/format';
import type { Booking } from '@/data/types';

const STATUS: Record<Booking['status'], { label: string; tone: 'soft' | 'green' | 'gold' | 'ink' }> = {
  pending: { label: 'Waiting', tone: 'gold' }, accepted: { label: 'Booked', tone: 'green' }, declined: { label: 'Declined', tone: 'soft' }, cancelled: { label: 'Cancelled', tone: 'soft' },
};

export default function Bookings() {
  const me = useMe()!;
  const { c } = useTheme();
  const params = useLocalSearchParams<{ tab?: 'received' | 'sent' }>();
  const isPro = useApp((s) => s.pros.some((p) => p.id === s.meId));
  const all = useApp((s) => s.bookings);
  const events = useApp((s) => s.events);
  const users = useApp((s) => s.users);
  const pros = useApp((s) => s.pros);
  const [tab, setTab] = useState<'received' | 'sent'>(params.tab ?? (isPro ? 'received' : 'sent'));
  const [cancel, setCancel] = useState<Booking | null>(null);
  const [rate, setRate] = useState<Booking | null>(null);
  const [stars, setStars] = useState(5);
  const [text, setText] = useState('');

  const list = all.filter((b) => (tab === 'received' ? b.proId === me.id : b.hostId === me.id))
    .sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || +new Date(b.createdAt) - +new Date(a.createdAt));

  return (
    <Screen>
      <Header title="Bookings" sub={isPro ? 'Your business and the pros you booked' : 'Pros you booked for your events'} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 60 }}>
        <Segmented value={tab} onChange={setTab} options={[
          { value: 'received', label: `Requests for me${all.some((b) => b.proId === me.id && b.status === 'pending') ? ' •' : ''}` },
          { value: 'sent', label: 'Pros I booked' },
        ]} />
        {tab === 'received' && !isPro && (
          <Empty icon="briefcase-outline" title="Offer your services" body="DJs, planners, caterers, photographers and more can list their business and get booked by hosts." action={<Button small title="List my business" onPress={() => router.push('/pros/edit')} />} />
        )}
        {(tab === 'sent' || isPro) && list.length === 0 && (
          tab === 'sent'
            ? <Empty icon="people-outline" title="No pros booked yet" body="Find a DJ, planner, photographer or caterer for your next event." action={<Button small title="Find a pro" onPress={() => router.push('/pros')} />} />
            : <Empty icon="mail-open-outline" title="No requests yet" body="When a host asks to book you, it shows up here and you’ll get a notification." />
        )}
        {list.map((b) => {
          const e = events.find((x) => x.id === b.eventId);
          const other = tab === 'received' ? users.find((u) => u.id === b.hostId) : undefined;
          const pro = pros.find((p) => p.id === b.proId);
          const name = tab === 'received' ? (other?.groupName ?? other?.name ?? 'A host') : (pro?.businessName ?? 'Pro');
          const over = e ? new Date(e.end).getTime() < Date.now() : false;
          const chatWith = tab === 'received' ? b.hostId : b.proId;
          return (
            <Card key={b.id} style={{ gap: 10 }}>
              <Row gap={10}>
                <Avatar name={name} uri={tab === 'received' ? other?.avatarUri : pro?.photos[0]} size={42} />
                <View style={{ flex: 1 }}>
                  <Txt v="h3" numberOfLines={1}>{name}</Txt>
                  <Txt v="small" muted numberOfLines={1}>{e ? `${e.title} · ${dayLabel(e.start)}` : 'Event'}{tab === 'sent' && pro ? ` · ${pro.category}` : ''}</Txt>
                </View>
                <Pill tone={STATUS[b.status].tone} label={over && b.status === 'accepted' ? 'Done' : STATUS[b.status].label} />
              </Row>
              <Txt>{b.note}</Txt>
              <Txt v="small" muted>{b.budget ? `Budget $${b.budget.toLocaleString()} · ` : ''}Sent {relTime(b.createdAt)}</Txt>
              {b.review && <Row gap={6}><Stars value={b.review.rating} size={12} /><Txt v="small" muted numberOfLines={1}>“{b.review.text}”</Txt></Row>}
              {tab === 'received' && b.status === 'pending' && !over && (
                <Row gap={8}>
                  <Button small kind="ghost" style={{ flex: 1 }} title="Decline" onPress={() => { tap(); useApp.getState().respondBooking(b.id, false); }} />
                  <Button small style={{ flex: 1 }} title="Accept" onPress={() => { tap('success'); useApp.getState().respondBooking(b.id, true); }} />
                </Row>
              )}
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {(b.status === 'accepted' || b.status === 'pending') && <Button small kind="secondary" icon="chatbubble-outline" title="Message" onPress={() => router.push(`/chat/${useApp.getState().openThread(chatWith)}`)} />}
                {e && <Button small kind="secondary" title="Event" onPress={() => router.push(`/event/${e.id}`)} />}
                {(b.status === 'accepted' || b.status === 'pending') && !over && <Button small kind="ghost" title="Cancel" onPress={() => setCancel(b)} />}
                {tab === 'sent' && b.status === 'accepted' && over && !b.review && <Button small title="Rate them" icon="star-outline" onPress={() => { setStars(5); setText(''); setRate(b); }} />}
              </Row>
            </Card>
          );
        })}
      </ScrollView>

      <ConfirmSheet visible={!!cancel} onClose={() => setCancel(null)} danger title="Cancel this booking?" body="The other side is told right away. If you agreed on a deposit, sort it out together in chat."
        confirm="Cancel booking" onConfirm={() => { if (cancel) useApp.getState().cancelBooking(cancel.id); setCancel(null); }} />
      <Sheet visible={!!rate} onClose={() => setRate(null)} title="How did it go?" sub="Your review shows on their business page and helps other hosts.">
        <Stars value={stars} size={32} onChange={setStars} />
        <Field placeholder="What were they like to work with?" value={text} onChangeText={setText} multiline maxLength={500} />
        <Button title="Post review" disabled={text.trim().length < 5} onPress={() => { if (rate) useApp.getState().reviewBooking(rate.id, stars, text.trim()); tap('success'); setRate(null); }} />
        <Txt v="small" muted center style={{ color: c.muted }}>One review per booking.</Txt>
      </Sheet>
    </Screen>
  );
}
