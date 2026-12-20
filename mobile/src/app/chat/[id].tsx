import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, IconBtn, Row, Screen, Txt, tap } from '@/components/ui';
import { useApp, useMe } from '@/store/app';
import { Sheet, SheetAction } from '@/components/Sheet';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, palette } from '@/theme/tokens';
import { clock, dayLabel } from '@/lib/format';

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const me = useMe()!;
  const th = useApp((s) => s.threads.find((t) => t.id === id));
  const otherId = th?.members.find((m) => m !== me.id);
  const other = useApp((s) => s.users.find((u) => u.id === otherId));
  const [text, setText] = useState('');
  const [menu, setMenu] = useState(false);
  const list = useRef<FlatList>(null);
  useEffect(() => { useApp.getState().markThreadRead(id); }, [id, th?.messages.length]);
  if (!th) return null;
  const blocked = !!otherId && me.blocked.includes(otherId);

  const send = () => { if (!text.trim()) return; tap(); useApp.getState().sendMessage(id, text); setText(''); setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50); };
  const more = () => setMenu(true);

  return (
    <Screen>
      <Row gap={12} style={{ paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderColor: c.line }}>
        <IconBtn name="chevron-back" label="Back" onPress={() => router.back()} />
        <Pressable accessibilityRole="button" onPress={() => other?.role === 'host' && router.push(`/hosts/${other.id}`)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar name={other?.name ?? '?'} uri={other?.avatarUri} size={38} />
          <View style={{ flex: 1 }}>
            <Txt v="h3" numberOfLines={1}>{other?.groupName ?? other?.name ?? 'Deleted user'}</Txt>
            <Txt v="small" muted>{other?.role === 'host' ? 'Host' : 'Guest'}</Txt>
          </View>
        </Pressable>
        <IconBtn name="ellipsis-horizontal" label="More options" onPress={more} />
      </Row>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 60}>
        <FlatList
          ref={list}
          data={th.messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 6 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={<Txt muted center style={{ marginTop: 40 }}>Say hello 👋 Ask about the menu, timing or parking.</Txt>}
          renderItem={({ item: m, index }) => {
            const mine = m.from === me.id;
            const prev = th.messages[index - 1];
            const showDay = !prev || dayLabel(prev.at) !== dayLabel(m.at);
            return (
              <Animated.View entering={FadeInUp.duration(250)}>
                {showDay && <Txt v="label" muted center style={{ marginVertical: 10 }}>{dayLabel(m.at)}</Txt>}
                <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', backgroundColor: mine ? c.accent : c.surface, borderRadius: 20, borderBottomRightRadius: mine ? 6 : 20, borderBottomLeftRadius: mine ? 20 : 6, paddingHorizontal: 14, paddingVertical: 10, borderWidth: mine ? 0 : 1, borderColor: c.line }}>
                  <Txt color={mine ? palette.cream : c.ink}>{m.text}</Txt>
                  <Txt v="small" color={mine ? 'rgba(255,249,240,0.75)' : c.muted} style={{ alignSelf: 'flex-end', fontSize: 11 }}>{clock(m.at)}</Txt>
                </View>
              </Animated.View>
            );
          }}
        />
        {blocked ? (
          <View style={{ padding: 16, paddingBottom: insets.bottom + 12, gap: 8, alignItems: 'center' }}>
            <Txt muted center>You blocked this person. They can’t message you.</Txt>
            <Button small kind="secondary" title="Unblock" onPress={() => useApp.getState().toggleBlock(otherId!)} />
          </View>
        ) : (
          <Row gap={10} style={{ padding: 12, paddingBottom: insets.bottom + 10, borderTopWidth: 1, borderColor: c.line }}>
            <TextInput
              value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={c.muted} multiline
              style={[{ flex: 1, maxHeight: 120, minHeight: 46, backgroundColor: c.surface, borderRadius: 23, paddingHorizontal: 18, paddingTop: 13, paddingBottom: 13, color: c.ink, fontFamily: fonts.body, fontSize: 15, borderWidth: 1, borderColor: c.line }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
              accessibilityLabel="Message"
            />
            <Pressable onPress={send} disabled={!text.trim()} accessibilityLabel="Send" style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: text.trim() ? c.accent : c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="arrow-up" size={22} color={text.trim() ? palette.cream : c.muted} />
            </Pressable>
          </Row>
        )}
      </KeyboardAvoidingView>
      <Sheet visible={menu} onClose={() => setMenu(false)} title={other?.groupName ?? other?.name}>
        <SheetAction icon={blocked ? 'lock-open-outline' : 'ban-outline'} label={blocked ? 'Unblock' : 'Block'} danger={!blocked} onPress={() => { setMenu(false); useApp.getState().toggleBlock(otherId!); }} />
        <SheetAction icon="flag-outline" label="Report" onPress={() => { setMenu(false); router.push({ pathname: '/report', params: { type: 'user', id: otherId! } }); }} />
      </Sheet>
    </Screen>
  );
}
