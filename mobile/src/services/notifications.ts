/**
 * Push notifications.
 *  • Live mode: the device's Expo push token is registered with the server, which pushes every notification
 *    (admin approve/reject, messages, requests, orders, event changes, reminders…). See functions/src.
 *  • Demo mode: the same events fire as local notifications on this device, and event reminders are
 *    scheduled locally for every ticket or RSVP.
 * Tapping a notification opens the matching screen.
 */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { LIVE } from './config';

const WEB = Platform.OS === 'web';

if (!WEB) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
  });
}

/** Only in-app paths are allowed from a notification — never external or protocol-relative URLs. */
export const safeHref = (href?: unknown): string | null =>
  typeof href === 'string' && /^\/(?!\/)[A-Za-z0-9/_?=&.%[\]()-]*$/.test(href) && href.length < 300 ? href : null;

let currentToken: string | null = null;

/** Ask permission, create the Android channel, and (live mode) register this device with the server. */
export async function enablePush(): Promise<boolean> {
  if (WEB) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Cookout updates', importance: Notifications.AndroidImportance.HIGH, lightColor: '#F5267F', vibrationPattern: [0, 200, 120, 200] });
    await Notifications.setNotificationChannelAsync('reminders', { name: 'Event reminders', importance: Notifications.AndroidImportance.HIGH });
  }
  const existing = await Notifications.getPermissionsAsync();
  const status = existing.granted ? 'granted' : (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return false;
  if (LIVE && Device.isDevice) {
    try {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
      const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
      currentToken = data;
      const { api } = await import('./api');
      await api.registerPushToken({ token: data });
    } catch {
      // Token registration retries on next launch; the in-app inbox still works.
    }
  }
  return true;
}

/** Call on sign-out so this phone stops receiving the previous account's notifications. */
export async function disablePushForAccount() {
  if (!LIVE || !currentToken) return;
  try { const { api } = await import('./api'); await api.registerPushToken({ token: currentToken, remove: true }); } catch {}
}

/** Show a notification right now on this device (demo mode stand-in for a server push). */
export async function localAlert(title: string, body: string, href?: string) {
  if (WEB) return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    await Notifications.scheduleNotificationAsync({ content: { title, body, data: { href: safeHref(href) ?? '/notifications' }, sound: 'default' }, trigger: null });
  } catch {}
}

// ---------- Event reminders (scheduled on the device) ----------
const KEY = 'cookout-reminders-v1';
type Reminders = Record<string, string[]>; // eventId -> scheduled notification ids

async function load(): Promise<Reminders> {
  try { return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}'); } catch { return {}; }
}
const save = (r: Reminders) => AsyncStorage.setItem(KEY, JSON.stringify(r));

/**
 * Remind a guest about an event they bought plates for or RSVP'd to: 1 day before, 2 hours before and when it
 * starts, plus a "rate it" nudge 2 hours after it ends. Re-running replaces earlier reminders (time changes).
 * In live mode the server sends these, so local copies are skipped to avoid duplicates.
 */
export async function scheduleEventReminders(e: { id: string; title: string; start: string; end: string; venueName?: string }) {
  if (WEB || LIVE) return;
  await cancelEventReminders(e.id);
  const start = new Date(e.start).getTime();
  const end = new Date(e.end).getTime();
  const plan = [
    { at: start - 24 * 3600e3, title: 'Tomorrow 🔥', body: `${e.title}${e.venueName ? ` at ${e.venueName}` : ''}. Your ticket is in the app.`, href: `/event/${e.id}` },
    { at: start - 2 * 3600e3, title: `${e.title} starts in 2 hours`, body: 'Your QR code is ready in Tickets.', href: `/event/${e.id}` },
    { at: start, title: `${e.title} is on now`, body: 'Show your QR code at the door.', href: `/event/${e.id}` },
    { at: end + 2 * 3600e3, title: 'How was it?', body: `Rate ${e.title} — it helps the host and other guests.`, href: `/review/${e.id}` },
  ].filter((p) => p.at > Date.now() + 30_000);
  const ids: string[] = [];
  for (const p of plan) {
    try {
      ids.push(await Notifications.scheduleNotificationAsync({
        content: { title: p.title, body: p.body, data: { href: p.href }, sound: 'default' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(p.at), channelId: 'reminders' },
      }));
    } catch {}
  }
  const all = await load();
  all[e.id] = ids;
  await save(all);
}

export async function cancelEventReminders(eventId: string) {
  if (WEB) return;
  const all = await load();
  await Promise.all((all[eventId] ?? []).map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)));
  delete all[eventId];
  await save(all);
}

export async function cancelAllReminders() {
  if (WEB) return;
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
  await AsyncStorage.removeItem(KEY);
}

/** Open the right screen when someone taps a notification (including the one that launched the app). */
export function listenForTaps() {
  if (WEB) return () => {};
  const go = (r: Notifications.NotificationResponse | null) => {
    const href = safeHref(r?.notification.request.content.data?.href);
    if (href) setTimeout(() => router.push(href as never), 300);
  };
  Notifications.getLastNotificationResponseAsync().then(go).catch(() => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener(go);
  return () => sub.remove();
}

export async function setBadge(n: number) {
  if (WEB) return;
  try { await Notifications.setBadgeCountAsync(n); } catch {}
}

// ---------- Order status on the lock screen ----------
/**
 * While an order is being made or waiting for pickup, keep one notification on the lock screen
 * (on Android it can't be swiped away until the order is picked up). Same id each time, so it updates in place.
 */
export async function showOrderStatus(o: { ticketId: string; title: string; status: 'preparing' | 'ready' | 'collected'; place?: string }) {
  if (WEB) return;
  const identifier = `order-${o.ticketId}`;
  try {
    if (o.status === 'collected') { await Notifications.dismissNotificationAsync(identifier).catch(() => undefined); return; }
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: o.status === 'ready' ? `Ready: ${o.title}` : `Being made: ${o.title}`,
        body: o.status === 'ready' ? `Come get it${o.place ? ` at ${o.place}` : ''}. Show your QR code.` : 'We’ll update this when it’s ready.',
        data: { href: `/ticket/${o.ticketId}` },
        sticky: true,
        autoDismiss: false,
        sound: o.status === 'ready' ? 'default' : undefined,
      },
      trigger: null,
    });
  } catch {}
}
