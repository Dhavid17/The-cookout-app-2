import * as Location from 'expo-location';
import { DEFAULT_CENTER } from '@/data/seed';

export async function currentPosition(): Promise<{ lat: number; lng: number; real: boolean }> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return { ...DEFAULT_CENTER, real: false };
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: p.coords.latitude, lng: p.coords.longitude, real: true };
  } catch {
    return { ...DEFAULT_CENTER, real: false };
  }
}

/** Live GPS while the host's sharing screen is open. Returns a stop function. */
export async function watchPosition(cb: (p: { lat: number; lng: number }) => void): Promise<() => void> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('Location permission is off. Turn it on in your phone settings to share live.');
  const sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 15, timeInterval: 10000 }, (p) => cb({ lat: p.coords.latitude, lng: p.coords.longitude }));
  return () => sub.remove();
}

export const directionsUrl = (lat: number, lng: number, label: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&destination_place_id=${encodeURIComponent(label)}`;

/** The phone's position only if location is already allowed (never shows the permission prompt). */
export async function knownPosition(): Promise<{ lat: number; lng: number } | null> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const last = await Location.getLastKnownPositionAsync();
    const p = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { lat: p.coords.latitude, lng: p.coords.longitude };
  } catch {
    return null;
  }
}
