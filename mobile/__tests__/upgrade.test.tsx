/// <reference types="jest" />
/**
 * App updates on a phone that already has data (the white-screen bug): an update must keep accounts made on the
 * phone, and a session for an account that's gone must land on sign-in, never loop between screens.
 */
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { useApp } from '@/store/app';
import type { User } from '@/data/types';

const tick = async (ms: number) => { for (let t = 0; t < ms; t += 250) await act(async () => { jest.advanceTimersByTime(250); }); };
beforeAll(() => { jest.spyOn(console, 'warn').mockImplementation(() => undefined); });

test('signed in as an account that is no longer on the phone → sign-in screen, no loop', async () => {
  useApp.getState().resetDemo();
  useApp.setState({ meId: 'u_gone', seenIntro: true, profileDone: { u_gone: true } } as never);
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await tick(1500);
  expect(app.getPathname()).toBe('/sign-in');
  expect(useApp.getState().meId).toBeNull();
  expect(screen.getAllByText(/Sign in|Log in|Welcome back/i).length).toBeGreaterThan(0);
  app.unmount();
});

test('opening a tab with a missing account goes to sign-in, not round in circles', async () => {
  useApp.getState().resetDemo();
  useApp.setState({ meId: 'u_gone', seenIntro: true, profileDone: { u_gone: true } } as never);
  const app = await renderRouter('./src/app', { initialUrl: '/discover' });
  await tick(1500);
  expect(app.getPathname()).toBe('/sign-in');
  app.unmount();
});

test('an update keeps the account made on this phone, its events and tickets, and the session', () => {
  useApp.getState().resetDemo();
  const mine: User = { ...useApp.getState().users.find((u) => u.id === 'u_guest')!, id: 'u_phone1', email: 'david@example.com', name: 'David', emailVerified: true };
  const myEvent = { ...useApp.getState().events.find((e) => e.id === 'e_oxtail')!, id: 'ev_phone1', hostId: 'u_phone1', title: 'My Cookout' };
  const old = { ...useApp.getState(), users: [...useApp.getState().users, mine], events: [...useApp.getState().events, myEvent], meId: 'u_phone1', profileDone: { u_phone1: true }, seenIntro: true };
  const migrate = useApp.persist.getOptions().migrate!;
  const next = migrate(JSON.parse(JSON.stringify(old)), 3) as ReturnType<typeof useApp.getState>;
  expect(next.meId).toBe('u_phone1');
  expect(next.users.some((u) => u.id === 'u_phone1')).toBe(true);
  expect(next.events.some((e) => e.id === 'ev_phone1')).toBe(true);
  expect(next.users.some((u) => u.id === 'u_dee')).toBe(true); // sample data still there
  expect(next.pros.length).toBeGreaterThan(0); // and new features' data arrives
});

test('an update from a much older version with missing lists still works', () => {
  const migrate = useApp.persist.getOptions().migrate!;
  const next = migrate({ meId: 'u_guest', seenIntro: true }, 1) as ReturnType<typeof useApp.getState>;
  expect(next.meId).toBe('u_guest');
  expect(next.volunteerApps).toBeDefined();
  const gone = migrate({ meId: 'u_someone_else', users: [] }, 2) as ReturnType<typeof useApp.getState>;
  expect(gone.meId).toBeNull();
});
