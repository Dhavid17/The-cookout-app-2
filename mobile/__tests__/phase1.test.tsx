/// <reference types="jest" />
/**
 * Roadmap phase 1 on the sample neighborhood: all-in prices, share links, friends going and invites,
 * co-hosts and door help, offline door list, ID check and food badges, allergen chips, and wallet passes.
 */
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useApp } from '@/store/app';
import { useMore } from '@/store/more';
import { allIn, moneyAllIn } from '@/lib/format';

const problems: string[] = [];
beforeAll(() => {
  jest.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
    const msg = a.map((x) => (x instanceof Error ? x.stack ?? x.message : String(x))).join(' ');
    if (/not wrapped in act|inside a test was not wrapped|overlapping act\(\) calls/.test(msg)) return;
    problems.push(msg.slice(0, 600));
  });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
beforeEach(() => {
  problems.length = 0;
  useApp.getState().resetDemo();
  useMore.setState({ ...useMore.getInitialState(), friends: useMore.getInitialState().friends });
  useApp.setState({ seenIntro: true, tourDone: { 'u_guest:discover': true, 'u_dee:discover': true, 'u_dee:host': true, 'u_bree:discover': true } } as never);
});

const tick = async (ms: number) => { for (let t = 0; t < ms; t += 250) await act(async () => { jest.advanceTimersByTime(250); }); };
const as = (email: string) => { expect(useApp.getState().signIn(email, 'cookout').ok).toBe(true); };

test('all-in price: the fee is part of every price shown', () => {
  expect(allIn(22)).toBe(24.5);
  expect(allIn(0)).toBe(0);
  expect(moneyAllIn(5)).toBe('$7.50');
});

test('event page shows all-in prices, allergen chips, host badges and friends going', async () => {
  as('guest@cookout.app');
  await renderRouter('./src/app', { initialUrl: '/event/e_oxtail' });
  await tick(1500);
  expect(screen.getByText('$24.50')).toBeTruthy();
  expect(screen.getAllByText('incl. fees').length).toBeGreaterThan(0);
  expect(screen.getByText('Eggs')).toBeTruthy();
  expect(screen.getByText('ID verified')).toBeTruthy();
  expect(screen.getByText('Marcus is going')).toBeTruthy();
  expect(problems).toEqual([]);
});

test('share link /e/<id> opens the event', async () => {
  as('guest@cookout.app');
  const app = await renderRouter('./src/app', { initialUrl: '/e/e_oxtail?ref=share' });
  await tick(1500);
  expect(app.getPathname()).toBe('/event/e_oxtail');
});

test('friends: request, accept, invite to an event', async () => {
  as('guest@cookout.app');
  // Bree sent a request in the sample data.
  await useMore.getState().respondFriend('u_bree', true);
  expect(useMore.getState().friends.find((f) => f.id === 'u_bree__u_guest')!.status).toBe('accepted');
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_bree' && n.title === 'Friend request accepted')).toBe(true);
  expect(await useMore.getState().addFriend({ email: 'host@cookout.app' })).toBe('pending');
  expect(await useMore.getState().addFriend({ email: 'nobody@nowhere.com' })).toBeNull();
  expect(await useMore.getState().inviteFriends('e_oxtail', ['u_tasha'])).toBe(1);
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_tasha' && /invited you/.test(n.title))).toBe(true);

  useApp.getState().signOut(); as('host@cookout.app');
  expect(await useMore.getState().addFriend({ email: 'guest@cookout.app' })).toBe('accepted');

  await renderRouter('./src/app', { initialUrl: '/friends' });
  await tick(1200);
  expect(screen.getByText('Jordan Ellis')).toBeTruthy();
  expect(problems).toEqual([]);
});

test('hiding where you go hides you from friends', async () => {
  useApp.setState((s) => ({ users: s.users.map((u) => (u.id === 'u_marcus' ? { ...u, showGoing: false } : u)) }));
  as('guest@cookout.app');
  await renderRouter('./src/app', { initialUrl: '/event/e_oxtail' });
  await tick(1500);
  expect(screen.queryByText('Marcus is going')).toBeNull();
});

test('co-hosts: host adds door help → helper sees the event and can scan, even offline', async () => {
  as('host@cookout.app');
  expect(await useMore.getState().addCohost('e_oxtail', 'guest@cookout.app', 'door')).toBe(true);
  expect(await useMore.getState().addCohost('e_oxtail', 'nobody@nowhere.com', 'door')).toBe(false);
  expect(useApp.getState().events.find((e) => e.id === 'e_oxtail')!.cohosts).toEqual([{ uid: 'u_guest', role: 'door', name: 'Jordan Ellis' }]);

  useApp.getState().signOut(); as('guest@cookout.app');
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_guest' && n.title === 'You’re on the team')).toBe(true);
  expect(await useMore.getState().loadDoor('e_oxtail')).toBe(true);
  expect(useMore.getState().doorCache.e_oxtail.tickets.some((t) => t.code === 'CK-MB7X-OX22')).toBe(true);
  const first = await useMore.getState().scan('e_oxtail', 'ck-mb7x-ox22');
  expect(first).toMatchObject({ status: 'ok', name: 'Marcus B.' });
  expect((await useMore.getState().scan('e_oxtail', 'CK-MB7X-OX22')).status).toBe('already');
  expect((await useMore.getState().scan('e_oxtail', 'CK-NOPE-0000')).status).toBe('not-found');
  expect(useMore.getState().doorCache.e_oxtail.tickets.find((t) => t.code === 'CK-MB7X-OX22')!.checkedInAt).toBeTruthy();

  await renderRouter('./src/app', { initialUrl: '/helping' });
  await tick(1200);
  expect(screen.getByText('Oxtail Saturday')).toBeTruthy();
  expect(screen.getByText('Scan tickets')).toBeTruthy();
  expect(problems).toEqual([]);
});

test('team screen opens for the host and adds someone', async () => {
  as('host@cookout.app');
  await renderRouter('./src/app', { initialUrl: '/hosting/team/e_oxtail' });
  await tick(1200);
  await act(async () => { fireEvent.changeText(screen.getByPlaceholderText('Email'), 'pro@cookout.app'); });
  await act(async () => { fireEvent.press(screen.getByText('Co-host')); });
  await act(async () => { fireEvent.press(screen.getByText('Add to team')); });
  await tick(500);
  expect(useApp.getState().events.find((e) => e.id === 'e_oxtail')!.cohosts?.[0]).toMatchObject({ uid: 'u_bree', role: 'manager' });
  expect(problems).toEqual([]);
});

test('trust: ID check, seller type, document → admin approves → badge shows', async () => {
  as('pro@cookout.app');
  const p = useMore.getState().startIdCheck();
  await tick(1200);
  await p;
  expect(useApp.getState().users.find((u) => u.id === 'u_bree')!.idVerified).toBe(true);
  useMore.getState().setSellerType('caterer');
  expect(useApp.getState().users.find((u) => u.id === 'u_bree')!.sellerType).toBe('caterer');
  expect(await useMore.getState().submitCredential({ kind: 'kitchen', docUri: 'file:///permit.jpg', expires: '2030-01-01' })).toBe(true);
  expect(useMore.getState().credentials.find((c) => c.uid === 'u_bree')!.status).toBe('pending');

  useApp.getState().signOut(); as('admin@cookout.app');
  await useMore.getState().reviewCredential('u_bree', 'kitchen', true);
  expect(useApp.getState().users.find((u) => u.id === 'u_bree')!.badges).toEqual(['kitchen']);

  useApp.getState().signOut(); as('pro@cookout.app');
  await renderRouter('./src/app', { initialUrl: '/trust' });
  await tick(1200);
  expect(screen.getAllByText('Licensed kitchen').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Approved').length).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

test('new screens open without errors', async () => {
  as('host@cookout.app');
  const app = await renderRouter('./src/app', { initialUrl: '/discover' });
  await tick(1500);
  for (const p of ['/trust', '/friends', '/helping', '/hosting/team/e_oxtail', '/hosting/scan/e_oxtail', '/admin/moderation', '/me']) {
    await act(async () => { router.navigate(p); });
    await tick(800);
    expect(app.getPathname()).toBe(p);
    expect(screen.queryByText('That didn’t load right.')).toBeNull();
  }
  expect(problems).toEqual([]);
  app.unmount();
});
