/// <reference types="jest" />
/**
 * Opens every screen of the real app, as Android runs it (.native files, Platform.OS === 'android'),
 * signed in as a guest, a host and an admin, in light and dark mode. Any error thrown while a screen draws,
 * any error logged, and the app's own "That didn't load right" screen all fail the test.
 */
import { Appearance } from 'react-native';

import { router } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { useApp } from '@/store/app';

const ACCOUNTS = { guest: 'guest@cookout.app', host: 'host@cookout.app', admin: 'admin@cookout.app' } as const;
type Who = keyof typeof ACCOUNTS;

function routesFor(who: Who): string[] {
  const s = useApp.getState();
  const me = s.meId!;
  const ev = s.events.find((e) => e.id === 'e_oxtail') ?? s.events[0];
  const mine = s.events.find((e) => e.hostId === me) ?? ev;
  const pending = s.events.find((e) => e.status === 'pending') ?? ev;
  const ticket = s.tickets.find((t) => t.userId === me) ?? s.tickets[0];
  const other = s.users.find((u) => u.id !== me && u.role === 'host') ?? s.users.find((u) => u.id !== me)!;
  const common = ['/discover', '/search', '/inbox', '/me', '/notifications', '/saved', '/following', '/trucks',
    `/event/${ev.id}`, '/event/e_brisket', '/event/e_wings', `/hosts/${ev.hostId}`, `/chat/${other.id}`, '/settings', '/settings/profile', '/settings/help',
    '/settings/blocked', '/settings/legal', '/settings/delete-account', '/report', '/my-tickets'];
  if (who === 'guest') return [...common, '/tickets', `/checkout/${ev.id}`, ticket ? `/ticket/${ticket.id}` : '', `/review/${ev.id}`].filter(Boolean);
  if (who === 'host') return [...common, '/hostboard', '/hosting', '/hosting/create', '/hosting/onboarding', '/hosting/plans', '/hosting/payouts',
    `/hosting/manage/${mine.id}`, `/hosting/promote/${mine.id}`, '/hosting/live/e_deetruck', '/hosting/manage/e_deetruck', '/hosting/promote/e_supper', `/hosting/scan/${mine.id}`];
  return [...common, '/console', '/admin/events', '/admin/moderation', '/admin/reports', '/admin/users', `/admin/review/${pending.id}`];
}

const problems: string[] = [];
let current = '';
const origError = console.error;
beforeAll(() => {
  jest.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
    const msg = a.map((x) => (x instanceof Error ? x.stack ?? x.message : String(x))).join(' ');
    // React's act() warnings are test-harness noise, not app errors.
    if (/not wrapped in act|inside a test was not wrapped|overlapping act\(\) calls/.test(msg)) return;
    problems.push(`${current}: ${msg.slice(0, 600)}`);
  });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterAll(() => { (console.error as jest.Mock).mockRestore?.(); console.error = origError; });

type App = Awaited<ReturnType<typeof renderRouter>>;
const tick = async (ms = 2000) => { for (let t = 0; t < ms; t += 250) await act(async () => { jest.advanceTimersByTime(250); }); };

/** Moves the running app to `url` (like tapping a link), lets it settle, then checks what it drew. */
async function open(app: App, url: string) {
  current = url; process.stdout.write('open ' + url + '\n');
  await act(async () => { router.navigate(url as never); });
  await tick();
  const path = app.getPathname();
  const tree = JSON.stringify(screen.toJSON() ?? '');
  if (!tree.includes('"type":"Text"')) problems.push(`${url}: drew no text (at ${path})`);
  if (url !== '/' && path !== url.split('?')[0]) problems.push(`${url}: ended up at ${path}`);
  if (screen.queryByText('That didn’t load right.')) problems.push(`${url}: showed the error screen`);
  if (screen.queryByText(/Unmatched Route|This screen doesn't exist/)) problems.push(`${url}: route not found`);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const who of Object.keys(ACCOUNTS) as Who[]) {
    test(`${who} screens open (${scheme})`, async () => {
      jest.spyOn(Appearance, 'getColorScheme').mockReturnValue(scheme);
      useApp.setState({ themePref: scheme } as never);
      const s = useApp.getState();
      s.completeIntro();
      if (s.meId) s.signOut();
      expect(useApp.getState().signIn(ACCOUNTS[who], 'cookout').ok).toBe(true);
      useApp.setState((st) => ({ profileDone: { ...st.profileDone, [st.meId!]: true } }) as never);
      for (const k of ['discover', 'host', 'console', 'tickets', 'event']) useApp.getState().setTourDone(k, true);
      problems.length = 0;
      current = 'launch';
      const app = await renderRouter('./src/app', { initialUrl: '/' });
      await tick();
      if (app.getPathname() !== '/discover') problems.push(`launch: ended up at ${app.getPathname()} instead of /discover`);
      for (const url of (process.env.ONLY ? process.env.ONLY.split(',') : routesFor(who))) await open(app, url);
      app.unmount();
      expect(problems).toEqual([]);
    });
  }
}
