/** The shared photo album for an event. Guests who came can add photos; the host's team can take any down. */
import React, { useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Button, Empty, Field, Header, Row, Screen, Txt } from '@/components/ui';
import { Sheet } from '@/components/Sheet';
import { useApp, useEvent } from '@/store/app';
import { useCommunity } from '@/store/community';
import { useEventPostsLive } from '@/services/livePosts';
import { useTheme } from '@/theme/ThemeProvider';
import type { EventPhoto } from '@/data/types';

export default function Album() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useEventPostsLive(id);
  const e = useEvent(id);
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const meId = useApp((s) => s.meId);
  const users = useApp((s) => s.users);
  const photos = useCommunity((s) => s.photos.filter((p) => p.eventId === id));
  const [draft, setDraft] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<EventPhoto | null>(null);
  if (!e) return null;
  const size = (width - 20 * 2 - 6 * 2) / 3;
  const team = e.hostId === meId || !!e.cohosts?.some((x) => x.uid === meId);

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled) { setDraft(r.assets[0].uri); setCaption(''); }
  };

  return (
    <Screen>
      <Header title="Photo album" sub={e.title} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 14 }}>
        <Button icon="add" title="Add a photo" onPress={pick} />
        {photos.length === 0 ? <Empty icon="images-outline" title="No photos yet" body="Guests who came can share photos here. Only people who can see the event can see them." /> : (
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            {photos.map((p) => (
              <Pressable key={p.id} onPress={() => setOpen(p)} accessibilityRole="imagebutton" accessibilityLabel={p.caption || 'Event photo'}>
                <Image source={{ uri: p.uri }} style={{ width: size, height: size, borderRadius: 10, backgroundColor: c.surfaceAlt }} contentFit="cover" />
              </Pressable>
            ))}
          </Row>
        )}
      </ScrollView>
      <Sheet visible={!!draft} onClose={() => setDraft(null)} title="Add to the album">
        {!!draft && <Image source={{ uri: draft }} style={{ width: '100%', height: 220, borderRadius: 14 }} contentFit="cover" />}
        <Field label="Caption (optional)" value={caption} onChangeText={setCaption} maxLength={140} />
        <Button title="Share" loading={busy} onPress={async () => { setBusy(true); const ok = await useCommunity.getState().addPhoto(e.id, draft!, caption.trim() || undefined); setBusy(false); if (ok) setDraft(null); }} />
      </Sheet>
      <Sheet visible={!!open} onClose={() => setOpen(null)} title={users.find((u) => u.id === open?.uid)?.name ?? 'Photo'}>
        {!!open && <Image source={{ uri: open.uri }} style={{ width: '100%', aspectRatio: 1, borderRadius: 14 }} contentFit="contain" />}
        {!!open?.caption && <Txt>{open.caption}</Txt>}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {!!open && (open.uid === meId || team) && <Button style={{ flex: 1 }} kind="secondary" icon="trash-outline" title="Remove" onPress={async () => { await useCommunity.getState().removePost(e.id, 'photos', open.id); setOpen(null); }} />}
          {!!open && open.uid !== meId && <Button style={{ flex: 1 }} kind="ghost" icon="flag-outline" title="Report" onPress={() => { useApp.getState().report({ targetType: 'event', targetId: e.id, reason: `Photo in the album (${open.id})` }); useApp.getState().showToast('Thanks. Our team will take a look.'); setOpen(null); }} />}
        </View>
      </Sheet>
    </Screen>
  );
}
