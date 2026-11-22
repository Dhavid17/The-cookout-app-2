import React, { useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, Card, Chip, Divider, Field, Header, Pill, Row, Screen, Txt, tap } from '@/components/ui';
import { Flyer } from '@/components/Flyer';
import { MapBlock } from '@/components/MapBlock';
import { Sheet } from '@/components/Sheet';
import { statusPill } from '@/components/HostDashboard';
import { PLAN_FEATURES, useApp, useEvent, useUser } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { fullDate, money2, relTime, timeRange, ago } from '@/lib/format';

const CHANGE_HINTS = ['Add the full street address', 'Use a clearer event name', 'Describe what’s on the plate', 'Prices look off — please double-check', 'Pick a date in the future'];
const REJECT_HINTS = ['Not a food or community event', 'Duplicate of another event', 'Selling items we don’t allow', 'Misleading or unsafe'];

export default function AdminReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = useEvent(id);
  const host = useUser(e?.hostId);
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const hostEvents = useApp((s) => s.events.filter((x) => x.hostId === e?.hostId && x.status === 'approved').length);
  const [mode, setMode] = useState<'changes' | 'reject' | null>(null);
  const [note, setNote] = useState('');
  const [done, setDone] = useState<string | null>(null);
  if (!e || !host) return null;

  const decide = (d: 'approve' | 'changes' | 'reject') => {
    useApp.getState().reviewEvent(e.id, d, d === 'approve' ? undefined : note.trim());
    tap(d === 'approve' ? 'success' : 'warning');
    setMode(null);
    setDone(d === 'approve' ? 'Approved — it’s live on Discover.' : d === 'changes' ? 'Sent back to the host with your note.' : 'Rejected. The host has been told why.');
  };

  return (
    <Screen>
      <Header title="Review event" sub={`Submitted ${ago(e.updatedAt)}`} right={statusPill(e.status)} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 160 }}>
        <View style={{ alignItems: 'center' }}><Flyer event={e} width={width * 0.6} height={width * 0.6 * 1.32} hostName={host.groupName ?? host.name} /></View>
        <Card style={{ gap: 12 }}>
          <Row gap={12}>
            <Avatar name={host.name} size={44} />
            <View style={{ flex: 1 }}><Txt v="h3">{host.groupName ?? host.name}</Txt><Txt v="small" muted>{host.email} · {PLAN_FEATURES[host.plan].label} · {hostEvents} approved events</Txt></View>
            {host.suspended && <Pill tone="ink" label="Suspended" />}
          </Row>
          <Divider />
          <Detail label="Name" value={`${e.title}${e.tagline ? ` — ${e.tagline}` : ''}`} />
          <Detail label="Category" value={`${e.category}${e.isPrivate ? ' · Private' : ''}${e.donations ? ' · Donations' : ''}`} />
          <Detail label="When" value={`${fullDate(e.start)}, ${timeRange(e.start, e.end)}`} warn={new Date(e.start).getTime() < Date.now() ? 'In the past' : undefined} />
          <Detail label="Where" value={`${e.venue.name}\n${e.venue.address}`} warn={!e.venue.address ? 'Missing address' : undefined} />
          <Detail label="Capacity" value={String(e.capacity)} />
          <Detail label="Plates & tickets" value={e.isFree || !e.items.length ? 'Free · RSVP' : e.items.map((i) => `${i.name} — ${money2(i.price)} × ${i.qty}`).join('\n')} warn={e.items.some((i) => i.price > 200) ? 'Unusually high price' : undefined} />
          <Detail label="Description" value={e.description || '—'} warn={e.description.length < 20 ? 'Very short' : undefined} />
        </Card>
        <MapBlock center={e.venue} markers={[{ id: 'v', lat: e.venue.lat, lng: e.venue.lng, title: 'Venue', color: '#1B1410' }]} height={180} zoom={0.02} />
        {done && (
          <Animated.View entering={ZoomIn.springify()}>
            <Card tone="ink" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Ionicons name="checkmark-circle" size={22} color={c.accent2} /><Txt color={c.bg} style={{ flex: 1 }}>{done}</Txt>
            </Card>
          </Animated.View>
        )}
      </ScrollView>
      {!done && e.status === 'pending' && (
        <Animated.View entering={FadeInDown} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: 34, backgroundColor: c.bg, borderTopWidth: 1, borderColor: c.line, gap: 10 }}>
          <Button title="Approve & publish" icon="checkmark-circle-outline" onPress={() => decide('approve')} />
          <Row gap={10}>
            <Button style={{ flex: 1 }} kind="secondary" title="Request edits" onPress={() => { setNote(''); setMode('changes'); }} />
            <Button style={{ flex: 1 }} kind="ghost" title="Reject" onPress={() => { setNote(''); setMode('reject'); }} />
          </Row>
        </Animated.View>
      )}
      {done && <View style={{ position: 'absolute', left: 20, right: 20, bottom: 34 }}><Button kind="ink" title="Back to queue" onPress={() => router.back()} /></View>}
      <Sheet visible={!!mode} onClose={() => setMode(null)} title={mode === 'changes' ? 'What needs changing?' : 'Why are we rejecting it?'} sub="The host sees this note exactly as written.">
        <Row gap={8} style={{ flexWrap: 'wrap' }}>{(mode === 'changes' ? CHANGE_HINTS : REJECT_HINTS).map((h) => <Chip key={h} label={h} onPress={() => setNote(note ? `${note} ${h}.` : `${h}.`)} />)}</Row>
        <Field value={note} onChangeText={setNote} multiline placeholder="Be specific and friendly" />
        <Button title={mode === 'changes' ? 'Send back to host' : 'Reject event'} kind={mode === 'reject' ? 'danger' : 'primary'} disabled={note.trim().length < 5} onPress={() => decide(mode!)} />
      </Sheet>
    </Screen>
  );
}

function Detail({ label, value, warn }: { label: string; value: string; warn?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Row style={{ justifyContent: 'space-between' }}><Txt v="label" muted>{label}</Txt>{warn && <Row gap={4}><Ionicons name="warning" size={13} color={c.accent} /><Txt v="small" color={c.accent}>{warn}</Txt></Row>}</Row>
      <Txt>{value}</Txt>
    </View>
  );
}
