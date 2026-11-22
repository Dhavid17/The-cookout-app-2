import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Chip, Field, IconBtn, Row, ToggleRow, Txt, tap } from '@/components/ui';
import { useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import type { Report } from '@/data/types';

const REASONS = ['Spam or advertising', 'Harassment', 'Scam or fraud', 'Unsafe food or event', 'Hate or violence', 'Inappropriate content', 'Something else'];

export default function ReportModal() {
  const { type, id } = useLocalSearchParams<{ type: Report['targetType']; id: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const me = useMe()!;
  const ev = useApp((s) => s.events.find((e) => e.id === id));
  const targetUserId = type === 'user' ? id : ev?.hostId;
  const target = useApp((s) => s.users.find((u) => u.id === targetUserId));
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [block, setBlock] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = () => {
    useApp.getState().report({ targetType: type, targetId: id, reason, details: details.trim() || undefined });
    if (block && targetUserId && !me.blocked.includes(targetUserId)) useApp.getState().toggleBlock(targetUserId);
    tap('success'); setSent(true);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Row style={{ padding: 20, paddingTop: insets.top + 10, justifyContent: 'space-between' }}>
        <Txt v="h2">Report {type === 'event' ? 'event' : type === 'review' ? 'review' : 'person'}</Txt>
        <IconBtn name="close" label="Close" onPress={() => router.back()} />
      </Row>
      {sent ? (
        <Animated.View entering={ZoomIn.springify()} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 }}>
          <Ionicons name="shield-checkmark" size={80} color={c.success} />
          <Txt v="display" center>Thanks for telling us</Txt>
          <Txt muted center>Our team reviews every report. We’ll take action if it breaks our community rules. You won’t be named to the person you reported.</Txt>
          <Button title="Done" kind="ink" onPress={() => router.back()} style={{ alignSelf: 'stretch', marginTop: 12 }} />
        </Animated.View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: insets.bottom + 30 }}>
          <Txt muted>{type === 'event' ? `About “${ev?.title}”` : target ? `About ${target.name}` : ''} — what’s going on?</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {REASONS.map((r) => <Chip key={r} label={r} active={reason === r} onPress={() => setReason(r)} />)}
          </View>
          <Field label="Details (optional)" value={details} onChangeText={setDetails} multiline placeholder="Anything that helps us understand" maxLength={600} />
          {targetUserId && targetUserId !== me.id && !me.blocked.includes(targetUserId) && (
            <ToggleRow icon="ban-outline" title={`Also block ${target?.name ?? 'them'}`} sub="They won’t be able to message you, and you won’t see their events." value={block} onChange={setBlock} />
          )}
          <Button title="Send report" kind="danger" disabled={!reason} onPress={submit} />
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
