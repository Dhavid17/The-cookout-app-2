import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Field, IconBtn, Row, Stars, Txt, tap } from '@/components/ui';
import { useApp, useEvent } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';

const WORDS = ['', 'Not great', 'It was okay', 'Pretty good', 'Really good', 'Put some respect on it'];

export default function ReviewModal() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const e = useEvent(eventId);
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  if (!e) return null;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Row style={{ padding: 20, paddingTop: insets.top + 10, justifyContent: 'flex-end' }}><IconBtn name="close" label="Close" onPress={() => router.back()} /></Row>
      {sent ? (
        <Animated.View entering={ZoomIn.springify()} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 }}>
          <Ionicons name="heart-circle" size={88} color={c.accent} />
          <Txt v="display" center>Thank you!</Txt>
          <Txt muted center>We check every review before it goes up — usually within a day.</Txt>
          <Button title="Done" kind="ink" onPress={() => router.back()} style={{ alignSelf: 'stretch', marginTop: 12 }} />
        </Animated.View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 24, gap: 18 }}>
          <Txt v="label" muted>Rate your experience</Txt>
          <Txt v="display">How was {e.title}?</Txt>
          <View style={{ alignItems: 'center', gap: 10, paddingVertical: 12 }}>
            <Stars value={rating} size={42} onChange={setRating} />
            <Txt v="h3" color={c.accent}>{WORDS[rating]}</Txt>
          </View>
          <Field label="Tell other guests" value={text} onChangeText={setText} multiline placeholder="The food, the line, the vibe…" maxLength={500} hint="Keep it honest and kind. No links or personal info." />
          <Button title="Submit review" disabled={!rating || text.trim().length < 10} onPress={() => { useApp.getState().addReview(e.id, rating, text.trim()); tap('success'); setSent(true); }} />
          {rating > 0 && text.trim().length < 10 && <Txt v="small" muted center>Add a few more words (10+ characters).</Txt>}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
