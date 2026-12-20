/** Small building blocks for diet labels, pickup windows, promo video and follow buttons. */
import React from 'react';
import { Pressable, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, PressableScale, Row, Txt, tap } from '@/components/ui';
import { useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { palette, radius } from '@/theme/tokens';
import { clock } from '@/lib/format';
import { ALLERGENS, DIET_LABEL, type Allergen, type DietTag, type PickupSlot, type SaleItem } from '@/data/types';

const DIET_ICON: Record<DietTag, keyof typeof Ionicons.glyphMap> = {
  vegan: 'leaf', vegetarian: 'leaf-outline', halal: 'moon-outline', 'gluten-free': 'nutrition-outline', 'dairy-free': 'water-outline', 'nut-free': 'ban-outline', spicy: 'flame',
};

export function DietChips({ item, small }: { item: Pick<SaleItem, 'tags' | 'allergens' | 'allergenTags'>; small?: boolean }) {
  const { c } = useTheme();
  if (!item.tags?.length && !item.allergens && !item.allergenTags?.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {!!item.tags?.length && (
        <Row gap={5} style={{ flexWrap: 'wrap' }}>
          {item.tags.map((t) => (
            <Row key={t} gap={3} style={{ paddingHorizontal: 7, height: small ? 20 : 22, borderRadius: radius.pill, backgroundColor: t === 'spicy' ? 'rgba(245,38,127,0.12)' : 'rgba(46,125,50,0.12)' }}>
              <Ionicons name={DIET_ICON[t]} size={11} color={t === 'spicy' ? c.accent : c.success} />
              <Txt v="small" style={{ fontSize: 11 }} color={t === 'spicy' ? c.accent : c.success}>{DIET_LABEL[t]}</Txt>
            </Row>
          ))}
        </Row>
      )}
      {!!item.allergenTags?.length && (
        <Row gap={5} style={{ flexWrap: 'wrap' }} accessibilityLabel={`Contains ${item.allergenTags.map((a) => ALLERGEN_LABEL[a]).join(', ')}`}>
          <Ionicons name="warning" size={12} color={c.accent} />
          {item.allergenTags.map((a) => (
            <View key={a} style={{ paddingHorizontal: 7, height: small ? 20 : 22, borderRadius: radius.pill, borderWidth: 1, borderColor: c.line, justifyContent: 'center' }}>
              <Txt v="small" style={{ fontSize: 11 }}>{ALLERGEN_LABEL[a]}</Txt>
            </View>
          ))}
        </Row>
      )}
      {!!item.allergens && (
        <Row gap={5}><Ionicons name="warning-outline" size={12} color={c.muted} /><Txt v="small" muted style={{ fontSize: 11.5 }}>Contains: {item.allergens}</Txt></Row>
      )}
    </View>
  );
}

export const ALLERGEN_LABEL: Record<Allergen, string> = {
  milk: 'Milk', eggs: 'Eggs', fish: 'Fish', shellfish: 'Shellfish', 'tree-nuts': 'Tree nuts', peanuts: 'Peanuts', wheat: 'Wheat', soy: 'Soy', sesame: 'Sesame',
};

/** Tap the major allergens a dish contains. Used in the event editor. */
export function AllergenPicker({ value, onChange }: { value: Allergen[]; onChange: (v: Allergen[]) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Txt v="small" muted>Contains any of these?</Txt>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {ALLERGENS.map((a) => {
          const on = value.includes(a);
          return (
            <Pressable key={a} onPress={() => onChange(on ? value.filter((x) => x !== a) : [...value, a])} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={ALLERGEN_LABEL[a]}
              style={{ paddingHorizontal: 10, height: 30, borderRadius: radius.pill, justifyContent: 'center', borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? 'rgba(245,38,127,0.10)' : 'transparent' }}>
              <Txt v="small" color={on ? c.accent : c.ink}>{ALLERGEN_LABEL[a]}</Txt>
            </Pressable>
          );
        })}
      </Row>
    </View>
  );
}

/** Horizontal picker of pickup windows. Full windows are shown but can't be picked. */
export function SlotPicker({ slots, value, onChange }: { slots: PickupSlot[]; value?: string; onChange?: (id: string) => void }) {
  const { c } = useTheme();
  return (
    <Row gap={8} style={{ flexWrap: 'wrap' }}>
      {slots.map((s) => {
        const left = Math.max(0, s.capacity - s.taken);
        const on = value === s.id;
        const full = left === 0;
        const busy = !full && left / s.capacity < 0.25;
        return (
          <PressableScale
            key={s.id}
            disabled={!onChange || full}
            onPress={() => { tap(); onChange?.(s.id); }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled: full }}
            accessibilityLabel={`Pickup ${clock(s.start)}, ${full ? 'full' : `${left} spots left`}`}
            style={{
              minWidth: 92, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, gap: 2,
              backgroundColor: on ? c.ink : c.surface, borderWidth: 1.5, borderColor: on ? c.ink : c.line, opacity: full ? 0.45 : 1,
            }}
          >
            <Txt v="bodyStrong" color={on ? c.bg : c.ink}>{clock(s.start)}</Txt>
            <Txt v="small" color={on ? c.bg : busy ? c.accent : c.muted}>{full ? 'Full' : busy ? `${left} left` : `${left} open`}</Txt>
          </PressableScale>
        );
      })}
    </Row>
  );
}

export function PromoVideo({ uri, height = 220 }: { uri: string; height?: number }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; p.muted = true; });
  return (
    <View style={{ height, borderRadius: 22, overflow: 'hidden', backgroundColor: palette.charcoal }}>
      <VideoView player={player} style={{ flex: 1 }} contentFit="cover" nativeControls />
    </View>
  );
}

export function FollowButton({ hostId, small = true }: { hostId: string; small?: boolean }) {
  const me = useMe();
  const on = !!me?.following?.includes(hostId);
  if (!me || me.id === hostId) return null;
  return (
    <Button
      small={small}
      kind={on ? 'secondary' : 'ink'}
      icon={on ? 'checkmark' : 'add'}
      title={on ? 'Following' : 'Follow'}
      onPress={() => { tap(on ? 'light' : 'success'); useApp.getState().toggleFollow(hostId); }}
    />
  );
}
