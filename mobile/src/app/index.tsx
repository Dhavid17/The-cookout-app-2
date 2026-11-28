import React from 'react';
import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { useApp } from '@/store/app';
import { useHydrated } from '@/store/useHydrated';

export default function Gate() {
  const hydrated = useHydrated();
  const { seenIntro, meId, profileDone, users } = useApp();
  if (!hydrated) return <View style={{ flex: 1, backgroundColor: '#1B1410' }} />;
  // People who are already signed in (e.g. just came back from Google) never get sent back to the intro.
  if (!seenIntro && !meId) return <Redirect href="/intro" />;
  if (!meId) return <Redirect href="/sign-in" />;
  if (users.find((u) => u.id === meId)?.emailVerified === false) return <Redirect href="/verify-email" />;
  if (!profileDone[meId]) return <Redirect href="/setup" />;
  return <Redirect href="/discover" />;
}
