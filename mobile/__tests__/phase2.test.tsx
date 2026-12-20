/// <reference types="jest" />
/**
 * Roadmap phase 2 on the sample neighborhood: ticket swap, last call, loyalty cards, weekly repeats,
 * group orders, text reminders and host insights.
 */
import { router } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { useApp } from '@/store/app';
import { useMore } from '@/store/more';
import { lastCallPct, salePrice } from '@/lib/format';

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


test('last call: host turns it on, followers hear, guests pay less', async () => {
  as('host@cookout.app');
  await useMore.getState().setLastCall('e_oxtail', 30);
  const e = useApp.getState().events.find((x) => x.id === 'e_oxtail')!;
  expect(lastCallPct(e)).toBe(30);
  expect(salePrice(22, e)).toBe(15.4);
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_guest' && n.title === 'Last call: 30% off')).toBe(true);

  useApp.getState().signOut(); as('guest@cookout.app');
  await renderRouter('./src/app', { initialUrl: '/event/e_oxtail' });
  await tick(1500);
  expect(screen.getByText('Last call: 30% off')).toBeTruthy();
  expect(screen.getByText('$17.90')).toBeTruthy();
  const t = useApp.getState().purchase('e_oxtail', [{ itemId: 'i1', qty: 1 }])!;
  expect(t.lines[0].unitPrice).toBe(15.4);
  expect(t.total).toBeCloseTo(17.9);
  expect(problems).toEqual([]);
});

test('loyalty card: a stamp per plate, then a free plate', async () => {
  as('guest@cookout.app');
  expect(useMore.getState().loyalty.find((c) => c.hostId === 'u_smoke')!.stamps).toBe(4);
  useApp.getState().purchase('e_tacos', [{ itemId: 'i1', qty: 1 }]);
  expect(useMore.getState().loyalty.find((c) => c.hostId === 'u_smoke')!.stamps).toBe(5);
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_guest' && n.title === 'Free plate unlocked')).toBe(true);

  await renderRouter('./src/app', { initialUrl: '/checkout/e_tacos' });
  await tick(1200);
  expect(screen.getByText('Use my free plate')).toBeTruthy();

  const t = useApp.getState().purchase('e_tacos', [{ itemId: 'i1', qty: 1 }, { itemId: 'i2', qty: 1 }], 0, undefined, { useReward: true })!;
  expect(t.reward).toBe(8);
  expect(t.subtotal).toBe(12);
  expect(useMore.getState().loyalty.find((c) => c.hostId === 'u_smoke')!.stamps).toBe(1);
  expect(problems).toEqual([]);
});

test('ticket swap at face value: seller listed, buyer gets it, seller refunded', async () => {
  as('guest@cookout.app');
  const t = useApp.getState().purchase('e_tacos', [{ itemId: 'i1', qty: 1 }])!;
  expect(await useMore.getState().offerSwap(t.id)).toBe(true);
  expect(useApp.getState().events.find((e) => e.id === 'e_tacos')!.swapsOpen).toBe(1);

  await renderRouter('./src/app', { initialUrl: `/ticket/${t.id}` });
  await tick(1200);
  expect(screen.getByText('Keep my plate')).toBeTruthy();

  useApp.getState().signOut(); as('pro@cookout.app');
  const got = useMore.getState().buySwapDemo('e_tacos')!;
  expect(got.id).toBe(t.id);
  expect(got.userId).toBe('u_bree');
  expect(got.code).not.toBe(t.code);
  expect(useApp.getState().events.find((e) => e.id === 'e_tacos')!.swapsOpen).toBe(0);
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_guest' && n.title === 'Your plate found a new home')).toBe(true);
  expect(useMore.getState().buySwapDemo('e_tacos')).toBeNull();
  expect(problems).toEqual([]);
});

test('repeat weekly: copies with fresh plates', async () => {
  as('host@cookout.app');
  const ids = await useMore.getState().repeatEvent('e_oxtail', 2);
  expect(ids).toHaveLength(2);
  const [orig, a, b] = ['e_oxtail', ...ids].map((id) => useApp.getState().events.find((e) => e.id === id)!);
  expect(+new Date(a.start) - +new Date(orig.start)).toBe(7 * 86400000);
  expect(+new Date(b.start) - +new Date(orig.start)).toBe(14 * 86400000);
  expect(a.items.every((i) => i.sold === 0)).toBe(true);
  expect(a.seriesId).toBe('e_oxtail');
  expect(orig.seriesId).toBe('e_oxtail');
});

test('group order: start, friend joins and pays, organizer sees it', async () => {
  as('guest@cookout.app');
  const gid = (await useMore.getState().createGroup('e_tacos', 'Office lunch'))!;
  useApp.getState().signOut(); as('pro@cookout.app');
  expect(await useMore.getState().joinGroup(gid)).toBe('e_tacos');
  const t = useApp.getState().purchase('e_tacos', [{ itemId: 'i1', qty: 2 }], 0, undefined, { groupId: gid })!;
  expect(t.groupId).toBe(gid);
  const g = useMore.getState().groups.find((x) => x.id === gid)!;
  expect(g.members).toEqual(['u_guest', 'u_bree']);
  expect(g.paid).toEqual({ u_bree: 2 });
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_guest' && n.title === 'Bree Carter paid')).toBe(true);

  await renderRouter('./src/app', { initialUrl: `/group/${gid}` });
  await tick(1200);
  expect(screen.getByText('Office lunch')).toBeTruthy();
  expect(screen.getByText('2 paid')).toBeTruthy();
  expect(problems).toEqual([]);
});

test('text reminders: confirm the number with a code', async () => {
  as('guest@cookout.app');
  expect(await useMore.getState().startPhoneVerify('555')).toBe(false);
  expect(await useMore.getState().startPhoneVerify('+15551234567')).toBe(true);
  expect(await useMore.getState().confirmPhone('+15551234567', '000000')).toBe(false);
  expect(await useMore.getState().confirmPhone('+15551234567', '123456')).toBe(true);
  const me = useApp.getState().users.find((u) => u.id === 'u_guest')!;
  expect([me.smsReminders, me.phoneLast4]).toEqual([true, '4567']);
});

test('insights: views by source, repeat guests, sales', async () => {
  as('guest@cookout.app');
  useMore.getState().logView('e_oxtail', 'share');
  useMore.getState().logView('e_oxtail', 'share');
  useApp.getState().signOut(); as('host@cookout.app');
  useMore.getState().logView('e_oxtail', 'share'); // the host's own views don't count
  const r = (await useMore.getState().insights('e_oxtail'))!;
  expect(r.sources.share).toBe(40);
  expect(r.buyers).toBeGreaterThan(0);
  expect(r.revenue).toBeGreaterThan(0);

  await renderRouter('./src/app', { initialUrl: '/hosting/insights/e_oxtail' });
  await tick(1200);
  expect(screen.getByText('Where viewers came from')).toBeTruthy();
  expect(screen.getByText('Shared links')).toBeTruthy();
  expect(problems).toEqual([]);
});

test('phase 2 screens open without errors', async () => {
  as('host@cookout.app');
  const gid = (await useMore.getState().createGroup('e_tacos', 'Crew'))!;
  const app = await renderRouter('./src/app', { initialUrl: '/discover' });
  await tick(1500);
  for (const p of ['/hosting/insights/e_oxtail', '/hosting/loyalty', '/settings/texts', `/group/${gid}`, '/hosting/manage/e_oxtail', '/hosts/u_smoke', '/checkout/e_tacos', '/settings']) {
    await act(async () => { router.navigate(p); });
    await tick(800);
    expect(app.getPathname()).toBe(p);
    expect(screen.queryByText('That didn’t load right.')).toBeNull();
  }
  expect(problems).toEqual([]);
  app.unmount();
});
