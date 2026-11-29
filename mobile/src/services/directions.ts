import { Linking, Platform } from 'react-native';

/**
 * "Go there": opens turn-by-turn directions in the phone's own maps app (Google Maps on Android, Apple Maps on
 * iPhone), falling back to Google Maps in the browser.
 */
export async function openDirections(lat: number, lng: number, label: string) {
  const q = `${lat},${lng}`;
  const web = `https://www.google.com/maps/dir/?api=1&destination=${q}`;
  const native = Platform.select({
    ios: `maps://?daddr=${q}&q=${encodeURIComponent(label)}`,
    android: `google.navigation:q=${q}`,
    default: web,
  });
  try { await Linking.openURL(native); }
  catch {
    try { await Linking.openURL(Platform.OS === 'android' ? `geo:0,0?q=${q}(${encodeURIComponent(label)})` : web); }
    catch { await Linking.openURL(web).catch(() => undefined); }
  }
}
