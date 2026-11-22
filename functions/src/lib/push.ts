import { defineSecret } from 'firebase-functions/params';
import { db, FieldValue } from './core';
import { log } from './log';

/** Optional: enable "Enhanced push security" in Expo and store the access token as this secret. */
export const EXPO_ACCESS_TOKEN = defineSecret('EXPO_ACCESS_TOKEN');

type Msg = { title: string; body: string; data?: Record<string, string>; sound?: 'default' | null; badge?: number };

/** Send through Expo's push service (APNs + FCM). Invalid tokens are removed so we stop retrying them. */
export async function pushToUser(uid: string, msg: Msg) {
  const ref = db.doc(`users/${uid}/private/push`);
  const tokens: string[] = ((await ref.get()).data()?.tokens ?? []).filter((t: string) => /^Expo(nent)?PushToken\[[^\]]+\]$/.test(t));
  if (!tokens.length) return;
  let accessToken = '';
  try { accessToken = EXPO_ACCESS_TOKEN.value(); } catch { /* secret not configured */ }
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: JSON.stringify(tokens.map((to) => ({ to, title: msg.title, body: msg.body, data: msg.data ?? {}, sound: msg.sound ?? 'default', badge: msg.badge, channelId: 'default', priority: 'high' }))),
  });
  if (!res.ok) { log.warn('push send failed', { status: res.status, uid }); return; }
  const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
  const dead = (json.data ?? []).map((r, i) => (r.status === 'error' && r.details?.error === 'DeviceNotRegistered' ? tokens[i] : null)).filter(Boolean) as string[];
  if (dead.length) await ref.set({ tokens: FieldValue.arrayRemove(...dead) }, { merge: true });
}
