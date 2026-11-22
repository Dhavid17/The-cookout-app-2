import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, PressableScale, Txt } from './ui';
import { useTheme } from '@/theme/ThemeProvider';

/** Bottom sheet that works the same on iOS, Android and web. */
export function Sheet({ visible, onClose, title, sub, children }: { visible: boolean; onClose: () => void; title?: string; sub?: string; children: React.ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.overlay }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, paddingBottom: insets.bottom + 22, gap: 14 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.line }} />
          {!!title && <Txt v="h1">{title}</Txt>}
          {!!sub && <Txt muted>{sub}</Txt>}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SheetAction({ icon, label, onPress, danger }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; danger?: boolean }) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: c.surface }}>
      <Ionicons name={icon} size={20} color={danger ? c.danger : c.ink} />
      <Txt v="bodyStrong" color={danger ? c.danger : undefined}>{label}</Txt>
    </PressableScale>
  );
}

export function ConfirmSheet({ visible, onClose, title, body, confirm, onConfirm, danger }: { visible: boolean; onClose: () => void; title: string; body: string; confirm: string; onConfirm: () => void; danger?: boolean }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title} sub={body}>
      <Button title={confirm} kind={danger ? 'danger' : 'primary'} onPress={() => { onClose(); onConfirm(); }} />
      <Button title="Never mind" kind="ghost" onPress={onClose} />
    </Sheet>
  );
}
