import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing, Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming,
  type SharedValue,
} from 'react-native-reanimated';

/** 3D coverflow: cards swing on the Y axis and sink back as they leave the centre. */
export function Coverflow3D<T>({ data, renderItem, itemWidth, height, keyOf, onIndexChange }: {
  data: T[]; renderItem: (item: T, index: number) => React.ReactElement; itemWidth: number; height: number; keyOf: (t: T) => string; onIndexChange?: (i: number) => void;
}) {
  const { width } = useWindowDimensions();
  const gap = 14;
  const snap = itemWidth + gap;
  const side = (width - itemWidth) / 2;
  const x = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({ onScroll: (e) => { x.value = e.contentOffset.x; } });
  return (
    <Animated.FlatList
      data={data}
      horizontal
      keyExtractor={keyOf}
      showsHorizontalScrollIndicator={false}
      snapToInterval={snap}
      decelerationRate="fast"
      onScroll={onScroll}
      scrollEventThrottle={16}
      onMomentumScrollEnd={(e) => onIndexChange?.(Math.round(e.nativeEvent.contentOffset.x / snap))}
      contentContainerStyle={{ paddingHorizontal: side, gap, alignItems: 'center' }}
      style={{ height: height + 40, flexGrow: 0 }}
      renderItem={({ item, index }) => (
        <CoverflowCard index={index} x={x} snap={snap} width={itemWidth} height={height}>{renderItem(item, index)}</CoverflowCard>
      )}
    />
  );
}

function CoverflowCard({ index, x, snap, children, width, height }: { index: number; x: SharedValue<number>; snap: number; children: React.ReactNode; width: number; height: number }) {
  const a = useAnimatedStyle(() => {
    const p = (x.value - index * snap) / snap; // -1 .. 0 .. 1
    return {
      transform: [
        { perspective: 1000 },
        { translateX: interpolate(p, [-1, 0, 1], [-18, 0, 18], Extrapolation.CLAMP) },
        { rotateY: `${interpolate(p, [-1, 0, 1], [-38, 0, 38], Extrapolation.CLAMP)}deg` },
        { rotateZ: `${interpolate(p, [-1, 0, 1], [2.5, 0, -2.5], Extrapolation.CLAMP)}deg` },
        { scale: interpolate(Math.abs(p), [0, 1], [1, 0.84], Extrapolation.CLAMP) },
        { translateY: interpolate(Math.abs(p), [0, 1], [0, 18], Extrapolation.CLAMP) },
      ],
      opacity: interpolate(Math.abs(p), [0, 1, 2], [1, 0.75, 0.3], Extrapolation.CLAMP),
    };
  });
  return (
    <Animated.View style={[{ width, height, shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 22, shadowOffset: { width: 0, height: 16 }, elevation: 12 }, a]}>
      {children}
    </Animated.View>
  );
}

/** Drifting embers — the ambient motion behind onboarding and empty hero areas. */
export function EmberField({ count = 18, color = '#F0A928', height }: { count?: number; color?: string; height?: number }) {
  const { width, height: wh } = useWindowDimensions();
  const h = height ?? wh;
  const seeds = useMemo(() => Array.from({ length: count }).map((_, i) => ({
    x: Math.random() * width, size: 2 + Math.random() * 5, delay: Math.random() * 4000, dur: 5000 + Math.random() * 5000, drift: (Math.random() - 0.5) * 80, key: i,
  })), [count, width]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {seeds.map(({ key, ...s }) => <Ember key={key} {...s} h={h} color={color} />)}
    </View>
  );
}

function Ember({ x, size, delay, dur, drift, h, color }: { x: number; size: number; delay: number; dur: number; drift: number; h: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withDelay(delay, withRepeat(withTiming(1, { duration: dur, easing: Easing.linear }), -1, false)); }, [delay, dur, t]);
  const a = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(t.value, [0, 1], [h + 20, -40]) }, { translateX: Math.sin(t.value * Math.PI * 2) * drift }],
    opacity: interpolate(t.value, [0, 0.15, 0.8, 1], [0, 1, 0.8, 0]),
  }));
  return <Animated.View style={[{ position: 'absolute', left: x, top: 0, width: size, height: size, borderRadius: size, backgroundColor: color, shadowColor: color, shadowOpacity: 0.9, shadowRadius: 6 }, a]} />;
}

/** Gentle floating loop for decorative elements. */
export function Float({ children, amp = 8, dur = 2800, delay = 0, rotate = 0 }: { children: React.ReactNode; amp?: number; dur?: number; delay?: number; rotate?: number }) {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withDelay(delay, withRepeat(withTiming(1, { duration: dur, easing: Easing.inOut(Easing.sin) }), -1, true)); }, [dur, delay, t]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: (t.value - 0.5) * amp * 2 }, { rotate: `${rotate + (t.value - 0.5) * 4}deg` }] }));
  return <Animated.View style={a}>{children}</Animated.View>;
}

/** Pulsing dot used for "live" indicators (food trucks, live RSVPs). */
export function LiveDot({ color = '#E04E2B', size = 10 }: { color?: string; size?: number }) {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1, false); }, [t]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 1 + t.value * 1.8 }], opacity: 1 - t.value }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: color }, ring]} />
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />
    </View>
  );
}

/** Counts up to a number when it mounts — used on dashboards. */
export function useCountUp(target: number, dur = 900) {
  const [v, setV] = React.useState(0);
  useEffect(() => {
    let raf = 0; const start = Date.now();
    const step = () => { const p = Math.min(1, (Date.now() - start) / dur); setV(target * (1 - Math.pow(1 - p, 3))); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, dur]);
  return v;
}
