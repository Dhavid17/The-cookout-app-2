/// <reference types="jest" />
/**
 * The food-truck and "Pin it on top" features from the designs, tapped through with Android code:
 * trucks map (live and "no trucks out yet"), a truck's page, the host's "Your truck · Today" flow
 * (share live → leave → 20-minute hold → done serving; drop a pin), "Pin it on top", the host's event page,
 * and Discover's trucks banner, On top and Tonight sections.
 */
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { isFeatured, isTruckOut, useApp } from '@/store/app';
import { boostChoices, boostProgress, boostWindow, DAY } from '@/lib/boost';
import { BOOST_OPTIONS } from '@/store/app';

const problems: string[] = [];
beforeAll(() => {
  jest.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
    const msg = a.map((x) => (x instanceof Error ? x.stack ?? x.message : String(x))).join(' ');
    if (/not wrapped in act|inside a test was not wrapped|overlapping act\(\) calls/.test(msg)) return;
    problems.push(msg.slice(0, 600));
  });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
beforeEach(() => { problems.length = 0; });

const tick = async (ms: number) => { for (let t = 0; t < ms; t += 250) await act(async () => { jest.advanceTimersByTime(250); }); };
const tap = async (text: string | RegExp) => { await act(async () => { fireEvent.press(screen.getAllByText(text)[0]); }); await tick(800); };
const go = async (url: string) => { await act(async () => { router.navigate(url as never); }); await tick(1500); };
const signIn = (email: string) => {
  const s = useApp.getState();
  if (s.meId) s.signOut();
  s.completeIntro();
  expect(s.signIn(email, 'cookout').ok).toBe(true);
  useApp.setState((st) => ({ profileDone: { ...st.profileDone, [st.meId!]: true } }) as never);
  for (const k of ['discover', 'host', 'console', 'tickets', 'event']) useApp.getState().setTourDone(k, true);
};
const ev = (id: string) => useApp.getState().events.find((e) => e.id === id)!;
const healthy = () => { expect(screen.queryByText('That didn’t load right.')).toBeNull(); expect(problems).toEqual([]); };

describe('pin it on top rules', () => {
  const now = new Date(2026, 11, 5, 12).getTime();
  const eventStart = new Date(2026, 11, 12, 12).getTime();
  const eventEnd = new Date(2026, 11, 12, 16).getTime();
  it('matches the design: 3 and 7 days on offer, 14 would only add days after the event', () => {
    expect(boostChoices(BOOST_OPTIONS, { now, eventStart, eventEnd }).map((o) => o.useful)).toEqual([true, true, false]);
  });
  it('7 days runs through the event and never past it', () => {
    const w = boostWindow({ now, eventStart, eventEnd, days: 7 });
    expect(w.until).toBe(eventEnd);
    expect(w.throughEvent).toBe(true);
    expect(boostWindow({ now, eventStart, eventEnd, days: 3 }).until).toBe(now + 3 * DAY);
  });
  it('shows day 3 of 7 on the third day', () => {
    expect(boostProgress(now + 2.5 * DAY, now, now + 7 * DAY)).toMatchObject({ day: 3, total: 7 });
  });
});

test('trucks map: 4 trucks out now, nearest first, Go there opens directions', async () => {
  signIn('guest@cookout.app');
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await tick(2000);
  await go('/trucks');
  expect(app.getPathname()).toBe('/trucks');
  expect(screen.getByText(/4 trucks\s+out now/i)).toBeTruthy();
  expect(screen.getByText(/Closest is Smoke Ring BBQ/)).toBeTruthy();
  expect(screen.getByText(/Live · moved 2 min ago/i)).toBeTruthy();
  expect(screen.getByText(/Pinned · 50 min ago/i)).toBeTruthy();
  await tap('Go there');
  expect(open).toHaveBeenCalledWith(expect.stringMatching(/google\.navigation:q=33\.739/));
  healthy();
  app.unmount();
});

test('trucks map with none out yet: shows who opens next and links to today’s trucks', async () => {
  signIn('guest@cookout.app');
  const saved = useApp.getState().events;
  useApp.setState((s) => ({ events: s.events.map((e) => (e.truck ? { ...e, truck: { ...e.truck, live: false } } : e)) }) as never);
  try {
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    await tick(2000);
    await go('/trucks');
    expect(screen.getByText(/No trucks\s+out yet/i)).toBeTruthy();
    expect(screen.getByText(/opens at/)).toBeTruthy();
    await tap("See today's food trucks");
    expect(app.getPathname()).toBe('/discover');
    healthy();
    app.unmount();
  } finally {
    useApp.setState({ events: saved } as never);
  }
});

test('a truck’s page: where it is now, menu, and Go there', async () => {
  signIn('guest@cookout.app');
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await tick(2000);
  await go('/event/e_brisket');
  expect(screen.getByText('Ribs at Lee + White')).toBeTruthy();
  expect(screen.getByText('Where it is now')).toBeTruthy();
  expect(screen.getAllByText(/Rib plates from \$14/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/moved 2 min ago/i).length).toBeGreaterThan(0);
  expect(screen.getByText('Go there')).toBeTruthy();
  expect(screen.getByText('Order ahead')).toBeTruthy();
  healthy();
  app.unmount();
});

test('host: share where the truck is → leave (pin holds 20 min) → back → done serving', async () => {
  signIn('host@cookout.app');
  expect(isTruckOut(ev('e_deetruck'))).toBe(false);
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await tick(2000);
  await go('/hosting/live/e_deetruck');
  expect(screen.getByText('Show people where you are')).toBeTruthy();
  await tap('Share where the truck is');
  await tick(1500);
  expect(screen.getByText('You’re on the map')).toBeTruthy();
  expect(screen.getByText(/pin holds 20 min/)).toBeTruthy();
  expect(ev('e_deetruck').truck).toMatchObject({ live: true, mode: 'gps' });

  // Phone locked for 21 minutes with the screen still open but no updates getting through: the truck drops off.
  const lease = ev('e_deetruck').truck!;
  expect(isTruckOut(ev('e_deetruck'), new Date(lease.holdUntil!).getTime() - 60_000)).toBe(true);
  expect(isTruckOut(ev('e_deetruck'), new Date(lease.holdUntil!).getTime() + 1)).toBe(false);

  // Leave the screen: the spot stays up for 20 minutes.
  await go('/hostboard');
  const held = ev('e_deetruck').truck!;
  expect(held.live).toBe(true);
  // The router's test helper fakes the clock, so measure the hold from the last update the app recorded.
  const holdMins = (new Date(held.holdUntil!).getTime() - new Date(held.updatedAt).getTime()) / 60_000;
  expect(holdMins).toBeGreaterThan(19);
  expect(holdMins).toBeLessThanOrEqual(21);

  // Come back: live sharing picks up again, then Done serving takes the truck off the map.
  await go('/hosting/live/e_deetruck');
  await tick(1500);
  expect(screen.getByText('You’re on the map')).toBeTruthy();
  await tap('Done serving');
  expect(ev('e_deetruck').truck?.live).toBe(false);
  expect(isTruckOut(ev('e_deetruck'))).toBe(false);
  healthy();
  app.unmount();
});

test('host: drop a pin instead', async () => {
  signIn('host@cookout.app');
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await tick(2000);
  await go('/hosting/live/e_deetruck');
  await tap('Drop a pin instead');
  expect(screen.getByText('Drop your pin')).toBeTruthy();
  await tap('Share this spot');
  expect(ev('e_deetruck').truck).toMatchObject({ live: true, mode: 'pin' });
  expect(screen.getByText(/stays put until you tap Done serving/)).toBeTruthy();
  await tap('Done serving');
  expect(ev('e_deetruck').truck?.live).toBe(false);
  healthy();
  app.unmount();
});

test('host: Pin it on top, pay once, event goes on top through the event', async () => {
  signIn('host@cookout.app');
  expect(isFeatured(ev('e_supper'))).toBe(false);
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await tick(2000);
  await go('/hosting/manage/e_supper');
  expect(screen.getByText('Advertise this event')).toBeTruthy();
  await tap('Advertise');
  expect(app.getPathname()).toBe('/hosting/promote/e_supper');
  expect(screen.getByText('Advertise it')).toBeTruthy();
  expect(screen.getByText('Shown first on Discover and in search')).toBeTruthy();
  expect(screen.getByText(/No renewal/)).toBeTruthy();
  const pay = screen.getAllByText(/^Pay \$/)[0];
  await act(async () => { fireEvent.press(pay); });
  await tick(2500);
  expect(screen.getByText('You’re on top')).toBeTruthy();
  const e = ev('e_supper');
  expect(isFeatured(e)).toBe(true);
  expect(new Date(e.featuredUntil!).getTime()).toBeLessThanOrEqual(new Date(e.end).getTime());
  await tap('Done');
  await go('/hosting/manage/e_supper');
  expect(screen.getByText('On top of Discover')).toBeTruthy();
  expect(screen.getByText(/^Day 1 of \d+/)).toBeTruthy();
  expect(screen.getByText('What guests see')).toBeTruthy();
  expect(screen.getByText('Check people in')).toBeTruthy();
  healthy();
  app.unmount();
});

test('Discover: trucks banner, On top this week, Tonight, and the new tab bar', async () => {
  signIn('guest@cookout.app');
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await tick(2500);
  expect(app.getPathname()).toBe('/discover');
  expect(screen.getByText(/Trucks out\s+right now/i)).toBeTruthy();
  expect(screen.getByText('On top this week')).toBeTruthy();
  expect(screen.getAllByText('Oxtail Saturday').length).toBeGreaterThan(0);
  expect(screen.getByText(/^Tonight for you · /)).toBeTruthy();
  for (const t of ['Discover', 'Tickets', 'Inbox', 'You']) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
  expect(screen.queryByText('Search')).toBeNull();
  await tap('See the map');
  expect(app.getPathname()).toBe('/trucks');
  healthy();
  app.unmount();
});
