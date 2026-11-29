/* eslint-disable */
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('react-native-maps', () => {
  const React = require('react'); const { View } = require('react-native');
  const C = (p) => React.createElement(View, p, p.children);
  return { __esModule: true, default: C, Marker: C, Callout: C, Circle: C, PROVIDER_GOOGLE: 'google' };
});
try { require('react-native-gesture-handler/jestSetup'); } catch {}
jest.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: { configure: jest.fn(), hasPlayServices: jest.fn(async () => true), signIn: jest.fn(), signOut: jest.fn(async () => null) }, isSuccessResponse: () => false, isErrorWithCode: () => false, statusCodes: {} }));
jest.mock('@stripe/stripe-react-native', () => require('@stripe/stripe-react-native/jest/mock.js'));
global.__reanimatedWorkletInit = () => {};
jest.mock('expo-notifications', () => {
  const ok = jest.fn(async () => ({ status: 'granted', granted: true, canAskAgain: true }));
  const sub = () => ({ remove: () => undefined });
  return {
    __esModule: true,
    getPermissionsAsync: ok, requestPermissionsAsync: ok,
    setNotificationHandler: jest.fn(), setNotificationChannelAsync: jest.fn(async () => null),
    scheduleNotificationAsync: jest.fn(async () => 'n1'), cancelScheduledNotificationAsync: jest.fn(async () => undefined),
    cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined), getAllScheduledNotificationsAsync: jest.fn(async () => []),
    setBadgeCountAsync: jest.fn(async () => true), getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[x]' })),
    getDevicePushTokenAsync: jest.fn(async () => ({ data: 'x' })), addNotificationResponseReceivedListener: sub,
    addNotificationReceivedListener: sub, addPushTokenListener: sub, getLastNotificationResponseAsync: jest.fn(async () => null),
    useLastNotificationResponse: () => null, dismissAllNotificationsAsync: jest.fn(async () => undefined),
    AndroidImportance: { MAX: 5, HIGH: 4, DEFAULT: 3, LOW: 2 }, SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval', DAILY: 'daily' },
    AndroidNotificationVisibility: { PUBLIC: 1 },
  };
});
// Test-only: Reanimated's Android start-up file needs the real native engine; under Jest use its plain JS start-up.
jest.mock(require.resolve('react-native-reanimated/src/initializers.native.ts'), () => jest.requireActual(require.resolve('react-native-reanimated/src/initializers.ts')));
jest.mock(require.resolve('react-native-reanimated/lib/module/initializers.native.js'), () => jest.requireActual(require.resolve('react-native-reanimated/lib/module/initializers.js')));
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('expo-file-system', () => { const store = new Map(); class File { constructor(...p) { this.uri = p.map((x) => (typeof x === 'string' ? x : x.uri)).join('/'); } get exists() { return store.has(this.uri); } textSync() { return store.get(this.uri); } create() { store.set(this.uri, ''); } write(t) { store.set(this.uri, t); } delete() { store.delete(this.uri); } } return { File, Paths: { document: { uri: 'doc' } }, __store: store }; });
// Phone location: allowed, parked near Lee + White.
jest.mock('expo-location', () => {
  const at = { coords: { latitude: 33.7384, longitude: -84.4178, accuracy: 5 }, timestamp: Date.now() };
  return {
    __esModule: true,
    Accuracy: { Balanced: 3, High: 4 },
    requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
    getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
    getCurrentPositionAsync: jest.fn(async () => at),
    getLastKnownPositionAsync: jest.fn(async () => at),
    watchPositionAsync: jest.fn(async () => ({ remove: jest.fn() })),
  };
});
