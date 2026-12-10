/**
 * Test builds only: thecookout://demo-login?as=guest|host|admin|pro signs in a sample account and skips the intro and
 * tours, so the automatic emulator check can open every screen. Live builds have no sample accounts and this
 * screen just goes home.
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { SHOW_DEMO_TOOLS } from '@/services/config';
import { useApp } from '@/store/app';

const ACCOUNTS: Record<string, string> = { guest: 'guest@cookout.app', host: 'host@cookout.app', admin: 'admin@cookout.app', pro: 'pro@cookout.app' };

export default function DemoLogin() {
  const { as } = useLocalSearchParams<{ as?: string }>();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (SHOW_DEMO_TOOLS && as && ACCOUNTS[as]) {
      const s = useApp.getState();
      s.completeIntro();
      if (s.signIn(ACCOUNTS[as], 'cookout').ok) for (const k of ['discover', 'host']) useApp.getState().setTourDone(k, true);
    }
    setDone(true);
  }, [as]);
  return done ? <Redirect href="/" /> : <View style={{ flex: 1, backgroundColor: '#1B1410' }} />;
}
