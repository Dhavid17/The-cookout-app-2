/// <reference types="jest" />
/**
 * The journeys people actually take, tapped through like a person would, with Android code:
 * first launch → intro → sign in → home (then a few minutes of use, so reminders, push setup and timers all run),
 * Google sign-in, and email sign-up with the 6-digit code.
 */
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useApp } from '@/store/app';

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
  const s = useApp.getState();
  if (s.meId) s.signOut();
  useApp.setState({ seenIntro: false } as never);
});

const tick = async (ms: number) => { for (let t = 0; t < ms; t += 250) await act(async () => { jest.advanceTimersByTime(250); }); };
const type = async (el: Parameters<typeof fireEvent.changeText>[0], text: string) => { await act(async () => { fireEvent.changeText(el, text); }); await tick(250); };
const tap = async (text: string | RegExp) => { await act(async () => { fireEvent.press(screen.getAllByText(text)[0]); }); await tick(1000); };
const healthy = () => {
  expect(screen.queryByText('That didn’t load right.')).toBeNull();
  expect(problems).toEqual([]);
};

test.each(['guest', 'host', 'admin'])('first launch → intro → sign in as %s → home, then 3 minutes of use', async (who) => {
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await tick(1500);
  expect(app.getPathname()).toBe('/intro');
  await tap('Skip');
  expect(app.getPathname()).toBe('/sign-in');
  await type(screen.getByPlaceholderText('you@example.com'), `${who}@cookout.app`);
  await type(screen.getByPlaceholderText('Your password'), 'cookout');
  if (process.env.DUMP) process.stdout.write('signin matches=' + screen.getAllByText('Sign in').length + '\n');
  await tap('Sign in');
  await tick(3000);
  if (process.env.DUMP) process.stdout.write('after: ' + app.getPathname() + ' meId=' + useApp.getState().meId + ' hasErr=' + JSON.stringify(screen.queryAllByText(/password|email|account/i).map((n) => n.props.children)).slice(0, 400) + ' errs=' + JSON.stringify(problems).slice(0, 800) + ' text=' + JSON.stringify(screen.toJSON()).replace(/[^A-Za-z0-9 .,'@]+/g, ' ').slice(0, 1500) + '\n');
  expect(app.getPathname()).toBe('/discover');
  healthy();
  await tick(180_000); // reminders, push registration, countdowns, live dots, tours
  healthy();
  for (const tab of ['Search', 'Inbox', 'Me']) { await tap(tab); healthy(); }
  app.unmount();
});

test('Continue with Google (test build picker) → profile setup', async () => {
  useApp.setState({ seenIntro: true } as never);
  const app = await renderRouter('./src/app', { initialUrl: '/sign-in' });
  await tick(1500);
  await tap('Continue with Google');
  expect(screen.getByText('Choose an account')).toBeTruthy();
  await tap('Sam Rivera');
  await tick(2000);
  expect(app.getPathname()).toBe('/setup');
  healthy();
  app.unmount();
});

test('email sign-up must enter the code before using the app', async () => {
  useApp.setState({ seenIntro: true } as never);
  const app = await renderRouter('./src/app', { initialUrl: '/sign-up' });
  await tick(1500);
  await type(screen.getByPlaceholderText('First and last name'), 'Ada Test');
  await type(screen.getByPlaceholderText('you@example.com'), `ada${Date.now()}@example.com`);
  await type(screen.getByPlaceholderText('At least 8 characters'), 'cookout123');
  await tap('Create account');
  await tick(1500);
  expect(app.getPathname()).toBe('/verify-email');
  const code = String(screen.getAllByText(/^\d{6}$/)[0]?.props.children ?? "");
  expect(code).toBeTruthy();
  await act(async () => { router.navigate('/discover' as never); });
  await tick(1500);
  expect(app.getPathname()).not.toBe('/discover'); // can't skip the code
  await act(async () => { router.navigate('/' as never); });
  await tick(1500);
  expect(app.getPathname()).toBe('/verify-email');
  const current = String(screen.getAllByText(/^\d{6}$/)[0]?.props.children ?? ''); // reopening the screen sends a fresh code
  await type(screen.getByLabelText('6-digit verification code'), current);
  await tick(3000);
  expect(app.getPathname()).toBe('/setup');
  healthy();
  app.unmount();
});


test('a stray error after launch keeps the app open, and the report is offered next time', async () => {
  useApp.setState({ seenIntro: true } as never);
  useApp.getState().signIn('guest@cookout.app', 'cookout');
  const g = globalThis as unknown as { __DEV__: boolean; ErrorUtils: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void } };
  const wasDev = g.__DEV__;
  g.__DEV__ = false; // behave like the release APK
  try {
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    await tick(2500);
    expect(app.getPathname()).toBe('/discover');
    await act(async () => { g.ErrorUtils.getGlobalHandler()(new TypeError('boom in a button'), true); });
    await tick(500);
    expect(app.getPathname()).toBe('/discover'); // still running
    expect(useApp.getState().toast?.text).toMatch(/went wrong/);
    expect(require('@/services/crashLog').readLastCrash()).toMatch(/boom in a button/);
    app.unmount();
    expect(require('@/services/crashLog').readLastCrash()).toMatch(/boom in a button/);
  } finally {
    g.__DEV__ = wasDev;
  }
});

test('next launch offers the problem report, and Not now clears it', async () => {
  expect(require('@/services/crashLog').readLastCrash()).toMatch(/boom in a button/); // left by the test above
  useApp.setState({ seenIntro: true } as never);
  useApp.getState().signIn('guest@cookout.app', 'cookout');
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await tick(3000);
  expect(screen.getByText('Sorry about that')).toBeTruthy();
  expect(screen.getByText(/boom in a button/)).toBeTruthy();
  await tap('Not now');
  expect(screen.queryByText('Sorry about that')).toBeNull();
  expect(require('@/services/crashLog').readLastCrash()).toBeNull();
  healthy();
  app.unmount();
});
