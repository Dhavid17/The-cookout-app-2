import 'react-native-reanimated';
import React, { useEffect } from 'react';
import { Stack, SplashScreen } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SystemUI from 'expo-system-ui';
import { useFonts } from 'expo-font';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { TourProvider } from '@/components/Tour';
import { PaymentsProvider } from '@/services/payments';
import { enablePush, listenForTaps, setBadge } from '@/services/notifications';
import { useApp } from '@/store/app';
import { Toast } from '@/components/Toast';
import { LIVE } from '@/services/config';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Shell() {
  const { c, isDark } = useTheme();
  useEffect(() => { SystemUI.setBackgroundColorAsync(c.bg).catch(() => {}); }, [c.bg]);
  // Push: open the right screen on tap, register this device once signed in, keep the app badge in sync.
  const meId = useApp((s) => s.meId);
  const unread = useApp((s) => s.notifications.filter((n) => n.userId === s.meId && !n.read).length);
  useEffect(() => listenForTaps(), []);
  useEffect(() => {
    if (!LIVE) return;
    let stop: (() => void) | undefined;
    import('@/services/liveSession').then((m) => { stop = m.watchLiveSession(); });
    return () => stop?.();
  }, []);
  useEffect(() => { if (meId) enablePush(); }, [meId]);
  useEffect(() => { setBadge(unread); }, [unread]);
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="(onboarding)" options={{ animation: 'fade' }} />
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="checkout/[id]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="report" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="review/[eventId]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="hosting/scan/[id]" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
      </Stack>
      <Toast />
    </>
  );
}

export default function RootLayout() {
  // Fonts are bundled with the app and served from our own domain on web — no Google Fonts requests.
  const [loaded, error] = useFonts({
    Poppins_400Regular: require('../../assets/fonts/Poppins_400Regular.ttf'),
    Poppins_500Medium: require('../../assets/fonts/Poppins_500Medium.ttf'),
    Poppins_600SemiBold: require('../../assets/fonts/Poppins_600SemiBold.ttf'),
    BigShoulders_900Black: require('../../assets/fonts/BigShoulders_900Black.ttf'),
    Archivo_800ExtraBold: require('../../assets/fonts/Archivo_800ExtraBold.ttf'),
  });
  useEffect(() => { if (loaded || error) SplashScreen.hideAsync().catch(() => {}); }, [loaded, error]);
  if (!loaded && !error) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <PaymentsProvider>
            <TourProvider>
              <Shell />
            </TourProvider>
          </PaymentsProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
