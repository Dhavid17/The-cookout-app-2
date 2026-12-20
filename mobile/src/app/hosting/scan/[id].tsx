import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, ZoomIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Field, IconBtn, Row, Txt, tap } from '@/components/ui';
import { useApp, useEvent } from '@/store/app';
import { useMore, type ScanResult } from '@/store/more';
import { palette } from '@/theme/tokens';

type Result = ScanResult;

export default function Scan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = useEvent(id);
  const insets = useSafeAreaInsets();
  const [perm, request] = useCameraPermissions();
  const [result, setResult] = useState<Result | null>(null);
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState('');
  const [torch, setTorch] = useState(false);
  const lock = useRef(false);
  const local = useApp((s) => { const t = s.tickets.filter((x) => x.eventId === id); return { all: t.length, in: t.filter((x) => x.checkedInAt).length }; });
  const door = useMore((s) => s.doorCache[id]);
  const queued = useMore((s) => (s.doorQueue[id] ?? []).length);
  const [lastOffline, setLastOffline] = useState(false);
  const stats = door ? { all: door.tickets.length, in: door.tickets.filter((x) => x.checkedInAt).length } : local;
  // Download the guest list so the door keeps working with no signal; try to send any offline scans.
  useEffect(() => {
    void useMore.getState().loadDoor(id).then(() => useMore.getState().syncDoor(id));
    const t = setInterval(() => { if ((useMore.getState().doorQueue[id] ?? []).length) void useMore.getState().syncDoor(id).then((n) => { if (n) setLastOffline(false); }); }, 30000);
    return () => clearInterval(t);
  }, [id]);
  const line = useSharedValue(0);
  useEffect(() => { line.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true); }, [line]);
  const lineStyle = useAnimatedStyle(() => ({ transform: [{ translateY: line.value * 236 }] }));

  const handle = async (raw: string) => {
    if (lock.current) return;
    lock.current = true;
    const r = await useMore.getState().scan(id, raw);
    tap(r.status === 'ok' ? 'success' : 'warning');
    setLastOffline(!!r.offline);
    setResult(r);
    setTimeout(() => { setResult(null); lock.current = false; }, 2200);
  };

  const meta: Record<Result['status'], { color: string; icon: keyof typeof Ionicons.glyphMap; title: string }> = {
    ok: { color: palette.collard, icon: 'checkmark-circle', title: 'Checked in' },
    already: { color: palette.mustard, icon: 'alert-circle', title: 'Already checked in' },
    'wrong-event': { color: palette.ember, icon: 'swap-horizontal', title: 'Ticket for another event' },
    'not-found': { color: palette.ember, icon: 'close-circle', title: 'Ticket not found' },
    refunded: { color: palette.ember, icon: 'return-down-back', title: 'Ticket was refunded' },
    error: { color: palette.charcoal, icon: 'cloud-offline-outline', title: 'Couldn’t check. Try again' },
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {perm?.granted && !manual ? (
        <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => handle(data)} />
      ) : null}

      <Row style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, justifyContent: 'space-between' }}>
        <IconBtn name="close" tone="glass" label="Close scanner" onPress={() => router.back()} />
        <View style={{ backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 }}>
          <Txt v="bodyStrong" color={palette.cream}>{stats.in}/{stats.all} checked in</Txt>
        </View>
        <Row gap={8}>
          {!manual && perm?.granted && <IconBtn name={torch ? 'flash' : 'flash-outline'} tone="glass" label={torch ? 'Turn off flashlight' : 'Turn on flashlight'} onPress={() => setTorch(!torch)} />}
          <IconBtn name={manual ? 'camera-outline' : 'keypad-outline'} tone="glass" label={manual ? 'Use camera' : 'Enter code'} onPress={() => setManual(!manual)} />
        </Row>
      </Row>

      {(lastOffline || queued > 0) && (
        <View style={{ position: 'absolute', top: insets.top + 64, left: 16, right: 16, zIndex: 2, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 14, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityLiveRegion="polite">
          <Ionicons name={lastOffline ? 'cloud-offline-outline' : 'cloud-upload-outline'} size={18} color={palette.mustard} />
          <Txt v="small" color={palette.cream} style={{ flex: 1 }}>{lastOffline ? 'No signal. Checking tickets from the saved guest list.' : 'Back online.'}{queued ? ` ${queued} ${queued === 1 ? 'scan' : 'scans'} waiting to sync.` : ''}</Txt>
          {queued > 0 && <Button small kind="ghost" title="Sync" onPress={() => void useMore.getState().syncDoor(id).then((n) => { if (n) { setLastOffline(false); useApp.getState().showToast(`${n} synced`); } })} style={{ borderColor: 'rgba(255,255,255,0.3)' }} />}
        </View>
      )}

      {!manual && perm?.granted && (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
          <View style={{ width: 260, height: 260 }}>
            {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => (
              <View key={`${x}${y}`} style={{ position: 'absolute', [x ? 'right' : 'left']: 0, [y ? 'bottom' : 'top']: 0, width: 44, height: 44, borderColor: palette.mustard, borderTopWidth: y ? 0 : 5, borderBottomWidth: y ? 5 : 0, borderLeftWidth: x ? 0 : 5, borderRightWidth: x ? 5 : 0, borderRadius: 8 }} />
            ))}
            <Animated.View style={[{ position: 'absolute', left: 12, right: 12, top: 12, height: 3, backgroundColor: palette.ember, borderRadius: 2, shadowColor: palette.ember, shadowOpacity: 1, shadowRadius: 10 }, lineStyle]} />
          </View>
          <Txt v="bodyStrong" color={palette.cream} style={{ marginTop: 24 }}>Point at a guest’s QR code</Txt>
          <Txt v="small" color={palette.paperDeep}>{e?.title}</Txt>
        </View>
      )}

      {!manual && perm && !perm.granted && (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
          <Ionicons name="camera-outline" size={48} color={palette.cream} />
          <Txt v="h2" color={palette.cream} center>Camera access needed</Txt>
          <Txt color={palette.paperDeep} center>We use the camera only to scan tickets at the door.</Txt>
          <Button title="Allow camera" onPress={request} />
          <Button kind="ghost" title="Type the code instead" onPress={() => setManual(true)} style={{ borderColor: 'rgba(255,255,255,0.3)' }} />
        </View>
      )}

      {manual && (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14 }}>
          <Txt v="display" color={palette.cream}>Enter ticket code</Txt>
          <Txt color={palette.paperDeep}>It’s printed under the guest’s QR code, like CK-7Q2M-K8PD.</Txt>
          <Field value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="CK-XXXX-XXXX" autoCapitalize="characters" autoCorrect={false} />
          <Button title="Check in" disabled={code.length < 6} onPress={() => { handle(code); setCode(''); }} />
        </KeyboardAvoidingView>
      )}

      {result && (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut} style={[StyleSheet.absoluteFill, { backgroundColor: meta[result.status].color, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }]}>
          <Animated.View entering={ZoomIn.springify().damping(10)}><Ionicons name={meta[result.status].icon} size={120} color={palette.cream} /></Animated.View>
          <Txt v="display" color={palette.cream} center>{meta[result.status].title}</Txt>
          {!!result.name && <Txt v="h2" color={palette.cream} center>{result.name}</Txt>}
          {result.status === 'ok' && !!result.kind && <Txt color={palette.cream} center>{result.kind === 'rsvp' ? 'RSVP' : (result.lines ?? []).map((l) => `${l.qty}× ${l.name}`).join(' · ')}</Txt>}
          {result.offline && <Txt v="small" color={palette.cream} center>Saved offline. It syncs when you’re back online.</Txt>}
        </Animated.View>
      )}
    </View>
  );
}
