import React, { useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Row, Txt } from '@/components/ui';
import { EmberField, Float } from '@/components/motion';
import { Flyer } from '@/components/Flyer';
import { seedEvents } from '@/data/seed';
import { useApp } from '@/store/app';
import { palette } from '@/theme/tokens';

const PAGES = [
  { kicker: '01 — Discover', title: 'Find the\ncookout.', body: 'Fish fries, block parties, food trucks and backyard plate sales — all on one street-pole of flyers.', events: ['e_fishfry', 'e_block', 'e_oxtail'] },
  { kicker: '02 — Eat', title: 'Grab your\nplate.', body: 'Pay in the app, skip the cash line. Your QR code is your ticket at the door.', events: ['e_brisket', 'e_supper', 'e_jazz'] },
  { kicker: '03 — Host', title: 'Host your\nown.', body: 'Post a flyer in minutes, sell plates, track RSVPs and get paid after the event.', events: ['e_field', 'e_tacos', 'e_oxtail'] },
];

export default function Intro() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const x = useSharedValue(0);
  const [i, setI] = useState(0);
  const ref = useRef<Animated.ScrollView>(null);
  const done = () => { useApp.getState().completeIntro(); router.replace('/sign-in'); };
  const onScroll = useAnimatedScrollHandler({ onScroll: (e) => { x.value = e.contentOffset.x; } });

  return (
    <View style={{ flex: 1, backgroundColor: palette.charcoal }}>
      <EmberField count={22} />
      <Animated.ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {PAGES.map((p, idx) => <Page key={idx} idx={idx} page={p} x={x} width={width} height={height} top={insets.top} />)}
      </Animated.ScrollView>

      <View style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 24, gap: 18 }}>
        <Row gap={6}>
          {PAGES.map((_, k) => <Dot key={k} k={k} x={x} width={width} />)}
        </Row>
        <Row gap={12}>
          {i < 2 && <Pressable onPress={done} hitSlop={12} style={{ paddingHorizontal: 8 }}><Txt v="bodyStrong" color={palette.paperDeep}>Skip</Txt></Pressable>}
          <Button
            style={{ flex: 1 }}
            title={i < 2 ? 'Next' : 'Get started'}
            icon={i < 2 ? 'arrow-forward' : undefined}
            onPress={() => (i < 2 ? ref.current?.scrollTo({ x: (i + 1) * width, animated: true }) : done())}
          />
        </Row>
      </View>
      <View style={{ position: 'absolute', top: insets.top + 14, left: 24 }}>
        <Row gap={8}>
          <Ionicons name="flame" size={22} color={palette.ember} />
          <Txt v="h3" color={palette.paper}>The Cookout</Txt>
        </Row>
      </View>
    </View>
  );
}

function Dot({ k, x, width }: { k: number; x: SharedValue<number>; width: number }) {
  const a = useAnimatedStyle(() => {
    const p = Math.abs(x.value / width - k);
    return { width: interpolate(p, [0, 1], [28, 8], Extrapolation.CLAMP), opacity: interpolate(p, [0, 1], [1, 0.35], Extrapolation.CLAMP) };
  });
  return <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: palette.mustard }, a]} />;
}

function Page({ idx, page, x, width, height, top }: { idx: number; page: (typeof PAGES)[number]; x: SharedValue<number>; width: number; height: number; top: number }) {
  const evs = page.events.map((id) => seedEvents.find((e) => e.id === id)!);
  const cardW = width * 0.5;
  const cardH = cardW * 1.35;
  // Parallax: back cards move slower than front cards, text moves fastest.
  const layer = (depth: number) => useAnimatedStyle(() => { // eslint-disable-line react-hooks/rules-of-hooks
    const p = (x.value - idx * width) / width;
    return {
      transform: [
        { perspective: 900 },
        { translateX: -p * width * depth },
        { rotateY: `${interpolate(p, [-1, 0, 1], [25, 0, -25], Extrapolation.CLAMP)}deg` },
      ],
    };
  });
  const back = layer(0.25);
  const mid = layer(0.5);
  const front = layer(0.8);
  const text = useAnimatedStyle(() => {
    const p = (x.value - idx * width) / width;
    return { opacity: interpolate(Math.abs(p), [0, 0.6], [1, 0], Extrapolation.CLAMP), transform: [{ translateX: -p * width * 0.4 }] };
  });
  const art = height * 0.5;
  return (
    <View style={{ width, height }}>
      <View style={{ height: art + top, alignItems: 'center', justifyContent: 'center', paddingTop: top + 30 }}>
        <Animated.View style={[{ position: 'absolute', top: top + 70, left: width * 0.04 }, back]}>
          <Float amp={6} dur={3400} rotate={-12}><Flyer event={evs[0]} width={cardW * 0.8} height={cardH * 0.8} compact /></Float>
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', top: top + 90, right: width * 0.02 }, mid]}>
          <Float amp={8} dur={3000} delay={300} rotate={10}><Flyer event={evs[1]} width={cardW * 0.85} height={cardH * 0.85} compact /></Float>
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', top: top + 150 }, front]}>
          <Float amp={10} dur={2600} delay={150} rotate={-3}><Flyer event={evs[2]} width={cardW} height={cardH} compact /></Float>
        </Animated.View>
      </View>
      <Animated.View style={[{ paddingHorizontal: 24, gap: 10, marginTop: 20 }, text]}>
        <Txt v="label" color={palette.mustard}>{page.kicker}</Txt>
        <Txt v="hero" color={palette.paper}>{page.title}</Txt>
        <Txt color={palette.paperDeep} style={{ maxWidth: 340 }}>{page.body}</Txt>
      </Animated.View>
    </View>
  );
}
