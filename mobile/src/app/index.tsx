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
  const me = meId ? users.find((u) => u.id === meId) : undefined;
  // A session for an account that isn't on this phone any more counts as signed out (and is cleared).
  if (!me) { if (meId) setTimeout(() => useApp.setState({ meId: null }), 0); return <Redirect href="/sign-in" />; }
  if (me.emailVerified === false) return <Redirect href="/verify-email" />;
  if (!profileDone[me.id]) return <Redirect href="/setup" />;
  return <Redirect href="/discover" />;
}
