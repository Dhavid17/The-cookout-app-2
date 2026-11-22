/**
 * Encrypted key-value storage for auth sessions on iOS (Keychain) and Android (Keystore).
 * expo-secure-store limits keys to [A-Za-z0-9._-] and values to ~2 KB, so keys are encoded and values chunked.
 */
import * as SecureStore from 'expo-secure-store';

const CHUNK = 1800;
const safeKey = (k: string) => 'ck_' + k.replace(/[^A-Za-z0-9._-]/g, (ch) => '_' + ch.charCodeAt(0).toString(16));
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const k = safeKey(key);
    const count = await SecureStore.getItemAsync(`${k}.n`, opts);
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: Number(count) }, (_, i) => SecureStore.getItemAsync(`${k}.${i}`, opts)));
    return parts.some((p) => p == null) ? null : parts.join('');
  },
  async setItem(key: string, value: string): Promise<void> {
    const k = safeKey(key);
    await this.removeItem(key);
    const chunks = value.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, 'g')) ?? [''];
    await Promise.all(chunks.map((c, i) => SecureStore.setItemAsync(`${k}.${i}`, c, opts)));
    await SecureStore.setItemAsync(`${k}.n`, String(chunks.length), opts);
  },
  async removeItem(key: string): Promise<void> {
    const k = safeKey(key);
    const count = Number((await SecureStore.getItemAsync(`${k}.n`, opts)) ?? 0);
    await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(`${k}.${i}`, opts)));
    await SecureStore.deleteItemAsync(`${k}.n`, opts);
  },
};
