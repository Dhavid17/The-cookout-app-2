/**
 * Crash reports.
 *
 * - Android writes files/last-crash.txt itself if the app is ever closed by an error (plugins/withCrashLog.js).
 * - JavaScript errors outside drawing a screen (a button, a timer, a notification tap) would normally close the
 *   whole app in a release build. Once the app is up, they are recorded here and the app keeps running instead.
 *   (Errors while drawing a screen are caught by the ErrorBoundary in app/_layout.tsx.)
 *
 * Reports stay on the phone. The next launch offers to share one; nothing is sent unless the person chooses to.
 */
import { Platform } from 'react-native';

const NAME = 'last-crash.txt';
let mounted = false;

type FS = typeof import('expo-file-system');
function fs(): FS | null {
  if (Platform.OS === 'web') return null;
  try { return require('expo-file-system') as FS; } catch { return null; }
}
function file() {
  const F = fs();
  if (!F) return null;
  try { return new F.File(F.Paths.document, NAME); } catch { return null; }
}

export function readLastCrash(): string | null {
  try { const f = file(); return f && f.exists ? f.textSync() : null; } catch { return null; }
}

export function clearLastCrash() {
  try { const f = file(); if (f?.exists) f.delete(); } catch { /* nothing to clear */ }
}

export function record(error: unknown, kept: boolean) {
  try {
    const f = file();
    if (!f) return;
    const e = error instanceof Error ? error : new Error(String(error));
    const text = [
      `The Cookout (${Platform.OS} ${String(Platform.Version)})`,
      `Time: ${new Date().toISOString()}`,
      kept ? 'JavaScript error (the app kept running)' : 'JavaScript error',
      '',
      `${e.name}: ${e.message}`,
      e.stack ?? '',
    ].join('\n').slice(0, 60000);
    if (!f.exists) f.create();
    f.write(text);
  } catch { /* never let the recorder itself fail */ }
}

/** Call once the first screen is up. From then on, stray JavaScript errors are recorded instead of closing the app. */
export function markAppMounted() { mounted = true; }

type Handler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsT = { getGlobalHandler: () => Handler; setGlobalHandler: (h: Handler) => void };

let installed = false;
export function installJsErrorGuard(onKeptRunning: () => void) {
  const EU = (globalThis as unknown as { ErrorUtils?: ErrorUtilsT }).ErrorUtils;
  if (installed || !EU || Platform.OS === 'web') return;
  installed = true;
  const previous = EU.getGlobalHandler();
  EU.setGlobalHandler((error, isFatal) => {
    // In development keep React Native's red screen, it's the fastest way to see a bug.
    if (__DEV__ || !isFatal || !mounted) {
      if (isFatal) record(error, false);
      previous(error, isFatal);
      return;
    }
    record(error, true);
    try { onKeptRunning(); } catch { /* ignore */ }
  });
}
