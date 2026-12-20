/**
 * Guided tour: highlights real buttons on screen (Discover, tab bar, Host dashboard).
 * Screens mark targets with `useTourTarget('key')` and call `startTour(...)` the first time.
 */
import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Button, Row, Txt } from './ui';
import { useTheme } from '@/theme/ThemeProvider';
import { useApp } from '@/store/app';

type Step = { key: string; title: string; body: string };
type Rect = { x: number; y: number; w: number; h: number };
type Ctx = {
  register: (key: string, ref: React.RefObject<ViewRef | null>) => void;
  startTour: (tourKey: string, steps: Step[], force?: boolean) => void;
};
export type ViewRef = React.ComponentRef<typeof View>;
const TourCtx = createContext<Ctx>({ register: () => {}, startTour: () => {} });

export function TourProvider({ children }: { children: React.ReactNode }) {
  const refs = useRef<Record<string, React.RefObject<ViewRef | null>>>({});
  const [run, setRun] = useState<{ tourKey: string; steps: Step[]; i: number; rect: Rect | null } | null>(null);
  const { width, height } = useWindowDimensions();
  const winH = useRef(height);
  winH.current = height;
  const { c } = useTheme();

  const measure = useCallback((steps: Step[], i: number, tourKey: string) => {
    const r = refs.current[steps[i]?.key]?.current;
    if (!r) { setRun({ tourKey, steps, i, rect: null }); return; }
    r.measureInWindow((x: number, y: number, w: number, h: number) => setRun({ tourKey, steps, i, rect: onScreen({ x, y, w, h }, winH.current) }));
  }, []);

  const startTour = useCallback((tourKey: string, steps: Step[], force = false) => {
    const s = useApp.getState();
    if (!force && s.tourDone[`${s.meId}:${tourKey}`]) return;
    setTimeout(() => measure(steps, 0, tourKey), 600);
  }, [measure]);

  const finish = () => { if (run) useApp.getState().setTourDone(run.tourKey, true); setRun(null); };
  const next = () => { if (!run) return; if (run.i + 1 >= run.steps.length) finish(); else measure(run.steps, run.i + 1, run.tourKey); };

  const pad = 8;
  const r = run?.rect;
  const hole = r ? { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 } : null;
  const step = run?.steps[run.i];

  return (
    <TourCtx.Provider value={{ register: (k, ref) => { refs.current[k] = ref; }, startTour }}>
      {children}
      <Modal visible={!!run} transparent animationType="none" onRequestClose={finish} statusBarTranslucent>
        {run && step && (
          <Animated.View entering={FadeIn.duration(250)} style={StyleSheet.absoluteFill}>
            {hole ? (
              <>
                <View style={[s.dim, { top: 0, left: 0, right: 0, height: Math.max(0, hole.y) }]} />
                <View style={[s.dim, { top: hole.y + hole.h, left: 0, right: 0, bottom: 0 }]} />
                <View style={[s.dim, { top: hole.y, left: 0, width: Math.max(0, hole.x), height: hole.h }]} />
                <View style={[s.dim, { top: hole.y, left: hole.x + hole.w, right: 0, height: hole.h }]} />
                <View style={{ position: 'absolute', left: hole.x, top: hole.y, width: hole.w, height: hole.h, borderRadius: 18, borderWidth: 2.5, borderColor: c.accent2 }} />
              </>
            ) : <View style={[s.dim, StyleSheet.absoluteFill]} />}
            <Animated.View
              key={run.i}
              entering={FadeInDown.duration(220)}
              style={{
                position: 'absolute', left: 20, right: 20, backgroundColor: c.surface, borderRadius: 22, padding: 20, gap: 8, borderWidth: 1, borderColor: c.line,
                top: cardTop(hole, height),
                maxWidth: width - 40,
              }}
            >
              <Txt v="label" color={c.accent}>Step {run.i + 1} of {run.steps.length}</Txt>
              <Txt v="h2">{step.title}</Txt>
              <Txt muted>{step.body}</Txt>
              <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
                <Pressable accessibilityRole="button" onPress={finish} hitSlop={10}><Txt v="bodyStrong" muted>Skip tour</Txt></Pressable>
                <Button small title={run.i + 1 === run.steps.length ? 'Got it' : 'Next'} onPress={next} />
              </Row>
            </Animated.View>
          </Animated.View>
        )}
      </Modal>
    </TourCtx.Provider>
  );
}

export const useTour = () => useContext(TourCtx);

/**
 * A target that is scrolled out of view (or not laid out) gets no spotlight: the whole screen dims and the card sits
 * in the middle. Without this, an off-screen target pushed the card off-screen too, leaving a dark screen that took
 * every tap and showed no way out.
 */
export function onScreen(r: Rect, screenH: number): Rect | null {
  if (!r.w || !r.h) return null;
  if (r.y < 0 || r.y + r.h > screenH) return null;
  return r;
}

/** Where the step card goes: under the spotlight if it fits, else above it, always fully on screen. */
export function cardTop(hole: Rect | null, screenH: number, cardH = 230): number {
  const max = Math.max(40, screenH - cardH - 24);
  if (!hole) return Math.min(max, Math.max(40, screenH / 2 - cardH / 2));
  const under = hole.y + hole.h + 16;
  const t = under + cardH <= screenH - 24 ? under : hole.y - cardH - 16;
  return Math.min(max, Math.max(40, t));
}

export function useTourTarget(key: string) {
  const ref = useRef<ViewRef>(null);
  const { register } = useTour();
  register(key, ref);
  return ref;
}

const s = StyleSheet.create({ dim: { position: 'absolute', backgroundColor: 'rgba(17,13,10,0.72)' } });
