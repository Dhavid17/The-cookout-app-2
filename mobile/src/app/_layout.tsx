import 'react-native-reanimated';
import React, { useEffect } from 'react';
import { Stack, SplashScreen, router, type ErrorBoundaryProps } from 'expo-router';
import { Pressable, Text, useColorScheme, View } from 'react-native';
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
import { watchAccount } from '@/store/more';
import { watchLanguage } from '@/lib/i18n';
import { Toast } from '@/components/Toast';
import { CrashReport } from '@/components/CrashReport';
import { installJsErrorGuard, markAppMounted, record } from '@/services/crashLog';
import { LIVE } from '@/services/config';

watchLanguage();

SplashScreen.preventAutoHideAsync().catch(() => {});

function Shell() {
  const { c, isDark } = useTheme();
  useEffect(() => { SystemUI.setBackgroundColorAsync(c.bg).catch(() => {}); }, [c.bg]);
  // Push: open the right screen on tap, register this device once signed in, keep the app badge in sync.
  const meId = useApp((s) => s.meId);
  const unread = useApp((s) => s.notifications.filter((n) => n.userId === s.meId && !n.read).length);
  useEffect(() => listenForTaps(), []);
  useEffect(() => { watchAccount(); }, []);
  useEffect(() => {
    installJsErrorGuard(() => useApp.getState().showToast('Something went wrong there. Please try again.', 'error'));
    markAppMounted();
  }, []);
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
        <Stack.Screen name="hosting/promote/[id]" options={{ presentation: 'transparentModal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: 'transparent' } }} />
      </Stack>
      <Toast />
      <CrashReport />
    </>
  );
}

/**
 * If any screen throws while drawing, show this instead of letting Android close the app ("keeps stopping").
 * It sits outside the app's providers, so it uses plain colours and system fonts.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const dark = useColorScheme() === 'dark';
  const ink = dark ? '#F6EEE2' : '#1B1410';
  useEffect(() => { console.error('Screen error:', error); record(error, true); }, [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14, backgroundColor: dark ? '#110D0A' : '#F4ECDF' }}>
      <Text style={{ fontSize: 26, fontWeight: '800', color: ink, textAlign: 'center' }}>That didn’t load right.</Text>
      <Text style={{ fontSize: 16, color: dark ? '#A6978A' : '#6E6157', textAlign: 'center', maxWidth: 320 }}>Something on this screen hit a snag. Your account and tickets are safe.</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={{ marginTop: 8, backgroundColor: '#F5267F', paddingHorizontal: 28, paddingVertical: 15, borderRadius: 27 }}>
        <Text style={{ color: '#FFF9F0', fontSize: 16, fontWeight: '700' }}>Try again</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => { try { router.replace('/'); } catch { retry(); } }} style={{ padding: 10 }}>
        <Text style={{ color: ink, fontSize: 15, fontWeight: '600' }}>Go to home</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  // Fonts are bundled with the app and served from our own domain on web — no Google Fonts requests.
  const [loaded, error] = useFonts({
    Archivo_400Regular: require('../../assets/fonts/Archivo_400Regular.ttf'),
    Archivo_500Medium: require('../../assets/fonts/Archivo_500Medium.ttf'),
    Archivo_600SemiBold: require('../../assets/fonts/Archivo_600SemiBold.ttf'),
    Archivo_700Bold: require('../../assets/fonts/Archivo_700Bold.ttf'),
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
