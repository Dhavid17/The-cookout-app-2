/** Questions and comments on an event, and the photo album strip. */
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, Card, Field, Row, Txt } from '@/components/ui';
import { useApp } from '@/store/app';
import { useCommunity } from '@/store/community';
import { useTheme } from '@/theme/ThemeProvider';
import { ago } from '@/lib/format';
import { useT } from '@/lib/i18n';
import type { CookoutEvent } from '@/data/types';

export function EventComments({ e }: { e: CookoutEvent }) {
  const t = useT();
  const { c } = useTheme();
  const meId = useApp((s) => s.meId);
  const users = useApp((s) => s.users);
  const all = useCommunity((s) => s.comments);
  const list = all.filter((x) => x.eventId === e.id).sort((a, b) => a.at.localeCompare(b.at));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  if (e.isPrivate || e.status !== 'approved') return null;
  const shown = showAll ? list : list.slice(-3);
  const canRemove = (uid: string) => uid === meId || e.hostId === meId || !!e.cohosts?.some((x) => x.uid === meId);

  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="h2">{t('Questions & comments')}</Txt>
        {list.length > 3 && <Pressable onPress={() => setShowAll(!showAll)} accessibilityRole="button"><Txt v="small" color={c.accent}>{showAll ? 'Show fewer' : `All ${list.length}`}</Txt></Pressable>}
      </Row>
      {shown.map((m) => {
        const u = users.find((x) => x.id === m.uid);
        const isHost = m.uid === e.hostId;
        return (
          <Row key={m.id} gap={10} style={{ alignItems: 'flex-start' }}>
            <Avatar name={u?.name ?? 'Guest'} uri={u?.avatarUri} size={34} />
            <View style={{ flex: 1, gap: 2 }}>
              <Row gap={6}>
                <Txt v="bodyStrong">{u?.groupName ?? u?.name ?? 'Guest'}</Txt>
                {isHost && <Txt v="small" color={c.accent}>Host</Txt>}
                <Txt v="small" muted>{ago(m.at)}</Txt>
              </Row>
              <Txt>{m.text}</Txt>
            </View>
            {canRemove(m.uid) && (
              <Pressable onPress={() => useCommunity.getState().removePost(e.id, 'comments', m.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Delete comment">
                <Ionicons name="trash-outline" size={16} color={c.muted} />
              </Pressable>
            )}
          </Row>
        );
      })}
      <Row gap={8} style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Field value={text} onChangeText={setText} placeholder={t('Ask the host or say something')} maxLength={400} multiline /></View>
        <Button small title={t('Send')} loading={busy} disabled={!text.trim()} onPress={async () => { setBusy(true); const ok = await useCommunity.getState().addComment(e.id, text); setBusy(false); if (ok) setText(''); }} />
      </Row>
    </View>
  );
}

export function AlbumStrip({ e }: { e: CookoutEvent }) {
  const t = useT();
  const { c } = useTheme();
  const photos = useCommunity((s) => s.photos.filter((p) => p.eventId === e.id));
  const started = new Date(e.start).getTime() - Date.now() < 3600000;
  if (e.isPrivate || e.status !== 'approved' || (!started && !photos.length)) return null;
  return (
    <Pressable onPress={() => router.push(`/album/${e.id}`)} accessibilityRole="button" accessibilityLabel={`${t('Photo album')}, ${photos.length} photos`}>
      <Card style={{ gap: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row gap={8}><Ionicons name="images-outline" size={20} color={c.accent} /><Txt v="h3">{t('Photo album')}</Txt></Row>
          <Txt v="small" muted>{photos.length ? `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}` : 'Add the first one'}</Txt>
        </Row>
        {photos.length > 0 && (
          <Row gap={6}>
            {photos.slice(0, 4).map((p) => <Image key={p.id} source={{ uri: p.uri }} style={{ flex: 1, aspectRatio: 1, borderRadius: 10, backgroundColor: c.surfaceAlt }} contentFit="cover" accessibilityLabel={p.caption || 'Event photo'} />)}
          </Row>
        )}
      </Card>
    </Pressable>
  );
}
