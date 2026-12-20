/// <reference types="jest" />
/**
 * Roadmap phase 3 on the sample neighborhood: listing writer, album and comments, bring-a-friend,
 * tonight for you, catering, neighborhoods, Spanish, and pickup order status.
 */
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useApp } from '@/store/app';
import { useMore } from '@/store/more';
import { useCommunity } from '@/store/community';
import { rankForYou } from '@/lib/forYou';
import { translate } from '@/lib/i18n';
import { templateListing } from '@/lib/listing';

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
  useCommunity.setState(useCommunity.getInitialState());
  useApp.setState({ seenIntro: true, tourDone: { 'u_guest:discover': true, 'u_dee:discover': true, 'u_dee:host': true, 'u_bree:discover': true } } as never);
});

const tick = async (ms: number) => { for (let t = 0; t < ms; t += 250) await act(async () => { jest.advanceTimersByTime(250); }); };
const as = (email: string) => { expect(useApp.getState().signIn(email, 'cookout').ok).toBe(true); };



test('listing writer fills in a title, tagline and description', async () => {
  as('host@cookout.app');
  const p = useCommunity.getState().writeListing({ category: 'Food', items: [{ name: 'Oxtail plate', price: 22 }], venue: 'West End Park', notes: 'Sunday after church', tone: 'warm' });
  await tick(800);
  const r = (await p)!;
  expect(r.title).toBe('Oxtail plate day');
  expect(r.description).toContain('West End Park');
  expect(templateListing({ category: 'Music', items: [] }).title).toBe('Music in the neighborhood');
});

test('comments on an event: guest asks, host gets told, host can remove', async () => {
  as('guest@cookout.app');
  await renderRouter('./src/app', { initialUrl: '/event/e_oxtail' });
  await tick(1500);
  expect(screen.getByText('Questions & comments')).toBeTruthy();
  expect(screen.getByText('Cornbread comes with every plate, baby.')).toBeTruthy();
  await act(async () => { fireEvent.changeText(screen.getByPlaceholderText('Ask the host or say something'), 'Is there parking?'); });
  await act(async () => { fireEvent.press(screen.getByText('Send')); });
  await tick(300);
  expect(useCommunity.getState().comments.some((c) => c.text === 'Is there parking?' && c.uid === 'u_guest')).toBe(true);
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_dee' && n.body === 'Is there parking?')).toBe(true);
  const mine = useCommunity.getState().comments.find((c) => c.text === 'Is there parking?')!;
  await useCommunity.getState().removePost('e_oxtail', 'comments', mine.id);
  expect(useCommunity.getState().comments.some((c) => c.id === mine.id)).toBe(false);
  expect(problems).toEqual([]);
});

test('photo album: only people who came can add', async () => {
  as('pro@cookout.app');
  expect(await useCommunity.getState().addPhoto('e_past', 'file:///a.jpg')).toBe(false);
  useApp.getState().signOut(); as('guest@cookout.app');
  expect(await useCommunity.getState().addPhoto('e_past', 'file:///a.jpg', 'So good')).toBe(true);
  expect(useCommunity.getState().photos[0]).toMatchObject({ eventId: 'e_past', uid: 'u_guest', caption: 'So good' });
  await renderRouter('./src/app', { initialUrl: '/album/e_past' });
  await tick(1200);
  expect(screen.getByText('Add a photo')).toBeTruthy();
  expect(problems).toEqual([]);
});

test('bring a friend: both get a free service fee after the first order', async () => {
  // A brand-new account opens Jordan's invite link.
  expect(useApp.getState().signUp('Kim New', 'kim@example.com', 'cookout1').ok).toBe(true);
  const kim = useApp.getState().meId!;
  await useCommunity.getState().claimReferral('u_guest');
  expect(useApp.getState().users.find((u) => u.id === kim)!.referredBy).toBe('u_guest');
  useApp.getState().purchase('e_tacos', [{ itemId: 'i1', qty: 1 }]);
  const after = useApp.getState().users;
  expect(after.find((u) => u.id === kim)!.feeCredits).toBe(1);
  expect(after.find((u) => u.id === 'u_guest')!.feeCredits).toBe(1);
  expect(after.find((u) => u.id === 'u_guest')!.referrals).toBe(1);
  // The credit comes off Kim's next order, once.
  const t = useApp.getState().purchase('e_tacos', [{ itemId: 'i1', qty: 2 }])!;
  expect(t.fee).toBe(2.5);
  expect(useApp.getState().users.find((u) => u.id === kim)!.feeCredits).toBe(0);
  const t2 = useApp.getState().purchase('e_tacos', [{ itemId: 'i1', qty: 2 }])!;
  expect(t2.fee).toBe(5);
});

test('tonight for you puts friends and followed hosts first', () => {
  const events = useApp.getState().events.filter((e) => ['e_oxtail', 'e_tacos', 'e_block'].includes(e.id));
  const r = rankForYou(events, { me: { id: 'u_guest', interests: ['Music'], following: ['u_smoke'] }, saved: [], friendsGoing: (id) => (id === 'e_oxtail' ? 2 : 0) });
  expect(r[0].e.id).toBe('e_oxtail');
  expect(r[0].why).toBe('2 friends going');
  expect(r[1].e.id).toBe('e_tacos');
  expect(r[1].why).toBe('You follow the host');
});

test('catering: ask, a host quotes, book them', async () => {
  as('guest@cookout.app');
  const id = (await useCommunity.getState().postCatering({ occasion: 'Office lunch', date: '2030-05-01', headcount: 25, budget: 500, area: 'West End', diet: [] }))!;
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_halal' && n.title === 'New catering request')).toBe(true);
  useApp.getState().signOut(); as('host@cookout.app');
  expect(await useCommunity.getState().quoteCatering(id, 450, 'Oxtail, rice and peas, salad for 25, delivered.')).toBe(true);
  useApp.getState().signOut(); as('guest@cookout.app');
  await renderRouter('./src/app', { initialUrl: `/catering/${id}` });
  await tick(1200);
  expect(screen.getByText('$450')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByText('Book them')); });
  await tick(300);
  expect(useCommunity.getState().catering.find((r) => r.id === id)!.status).toBe('booked');
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_dee' && n.title === 'Quote accepted')).toBe(true);
  expect(problems).toEqual([]);
});

test('neighborhoods: area page lists events and can be followed', async () => {
  as('guest@cookout.app');
  await renderRouter('./src/app', { initialUrl: '/area/West%20End' });
  await tick(1200);
  expect(screen.getByText('Follow West End')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByText('Follow West End')); });
  expect(useApp.getState().users.find((u) => u.id === 'u_guest')!.followAreas).toEqual(['West End']);
  expect(problems).toEqual([]);
});

test('Spanish: tabs and key screens switch language', async () => {
  expect(translate('Discover', 'es')).toBe('Descubrir');
  expect(translate('Something new', 'es')).toBe('Something new');
  as('guest@cookout.app');
  useApp.getState().updateMe({ lang: 'es' });
  await renderRouter('./src/app', { initialUrl: '/discover' });
  await tick(1500);
  expect(screen.getAllByText('Descubrir').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Boletos').length).toBeGreaterThan(0);
  // Screens nobody translated by hand follow along too.
  await act(async () => { router.navigate('/friends'); });
  await tick(800);
  expect(screen.getByText('Agregar un amigo')).toBeTruthy();
  expect(screen.getByPlaceholderText('Su correo')).toBeTruthy();
  await act(async () => { router.navigate('/hosting/team/e_oxtail'); });
  await tick(800);
  expect(screen.getByText('Equipo')).toBeTruthy();
  expect(translate('12 left', 'es')).toBe('quedan 12');
  expect(problems).toEqual([]);
});

test('pickup status: host marks ready, guest sees it', async () => {
  as('guest@cookout.app');
  const t = useApp.getState().purchase('e_tacos', [{ itemId: 'i1', qty: 1 }])!;
  useApp.getState().signOut(); as('host@cookout.app');
  await useCommunity.getState().setOrderStatus(t.id, 'ready');
  expect(useApp.getState().tickets.find((x) => x.id === t.id)!.prepStatus).toBe('ready');
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_guest' && n.title === 'Your order is ready')).toBe(true);
  await useCommunity.getState().setOrderStatus(t.id, 'collected');
  expect(useApp.getState().tickets.find((x) => x.id === t.id)!.checkedInAt).toBeTruthy();
});

test('phase 3 screens open without errors', async () => {
  as('host@cookout.app');
  const app = await renderRouter('./src/app', { initialUrl: '/discover' });
  await tick(1500);
  for (const p of ['/invite', '/catering', '/catering/new', '/catering/cat_1', '/areas', '/area/West%20End', '/album/e_oxtail', '/hosting/create', '/settings', '/me']) {
    await act(async () => { router.navigate(p); });
    await tick(800);
    expect(app.getPathname()).toBe(p.replace('%20', ' '));
    expect(screen.queryByText('That didn’t load right.')).toBeNull();
  }
  expect(problems).toEqual([]);
  app.unmount();
});
