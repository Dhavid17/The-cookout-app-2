/// <reference types="jest" />
/**
 * Volunteers and professionals, end to end on the sample neighborhood:
 * a guest fills the Volunteers Form → the host accepts → the spot is taken; a host books a DJ → the pro accepts →
 * they're on the event's team and can chat; and every new screen opens without errors in light use.
 */
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useApp } from '@/store/app';
import type { VolunteerProfile } from '@/data/types';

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
  useApp.setState({ seenIntro: true, tourDone: { 'u_guest:discover': true, 'u_dee:discover': true, 'u_dee:host': true, 'u_bree:discover': true } } as never);
});

const tick = async (ms: number) => { for (let t = 0; t < ms; t += 250) await act(async () => { jest.advanceTimersByTime(250); }); };
const as = (email: string) => { expect(useApp.getState().signIn(email, 'cookout').ok).toBe(true); };
const form: VolunteerProfile = {
  name: 'Jordan Ellis', email: 'guest@cookout.app', phone: '(404) 555-0101', city: 'Atlanta', emergencyName: 'Sam Ellis', emergencyRelation: 'Brother',
  emergencyPhone: '(404) 555-0102', volunteeredBefore: false, areas: ['Food'], level: 'beginner', preferredRole: 'volunteer', skills: ['Serving'],
};

test('volunteer: apply with the form → host accepts → spot taken → withdraw frees it', async () => {
  as('guest@cookout.app');
  expect(await useApp.getState().applyVolunteer('e_oxtail', 'vo2', form)).toBe(true);
  let app = useApp.getState().volunteerApps.find((a) => a.id === 'e_oxtail_u_guest')!;
  expect(app.status).toBe('pending');
  // Pending doesn't take a spot yet.
  expect(useApp.getState().events.find((e) => e.id === 'e_oxtail')!.volunteerRoles.find((r) => r.id === 'vo2')!.takenBy).not.toContain('u_guest');
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_dee' && n.title === 'New volunteer request')).toBe(true);
  // The form is remembered for next time.
  expect(useApp.getState().users.find((u) => u.id === 'u_guest')!.volunteerProfile?.emergencyName).toBe('Sam Ellis');

  useApp.getState().signOut(); as('host@cookout.app');
  useApp.getState().respondVolunteer('e_oxtail_u_guest', true);
  expect(useApp.getState().events.find((e) => e.id === 'e_oxtail')!.volunteerRoles.find((r) => r.id === 'vo2')!.takenBy).toContain('u_guest');
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_guest' && /on the team/.test(n.title))).toBe(true);

  useApp.getState().signOut(); as('guest@cookout.app');
  expect(await useApp.getState().applyVolunteer('e_oxtail', 'vo1', form)).toBe(false); // already on the team
  useApp.getState().withdrawVolunteer('e_oxtail');
  app = useApp.getState().volunteerApps.find((a) => a.id === 'e_oxtail_u_guest')!;
  expect(app.status).toBe('withdrawn');
  expect(useApp.getState().events.find((e) => e.id === 'e_oxtail')!.volunteerRoles.find((r) => r.id === 'vo2')!.takenBy).not.toContain('u_guest');
});

test('volunteer: a full shift can’t be over-filled', async () => {
  as('host@cookout.app');
  useApp.getState().respondVolunteer('e_oxtail_u_ana', true); // cleanup crew 1/2
  useApp.setState((s) => ({ events: s.events.map((e) => (e.id !== 'e_oxtail' ? e : { ...e, volunteerRoles: e.volunteerRoles.map((r) => (r.id === 'vo2' ? { ...r, slots: 1 } : r)) })) }));
  useApp.getState().signOut(); as('guest@cookout.app');
  expect(await useApp.getState().applyVolunteer('e_oxtail', 'vo2', form)).toBe(false);
});

test('booking: host asks a pro → pro accepts → on the event team → host reviews after the event', async () => {
  as('host@cookout.app');
  expect(await useApp.getState().requestBooking('e_oxtail', 'u_bree', 'Need a run sheet and vendor setup for Saturday.', 450)).toBe(true);
  expect(await useApp.getState().requestBooking('e_oxtail', 'u_bree', 'Again please, same thing.')).toBe(false); // no duplicates
  useApp.getState().signOut(); as('pro@cookout.app');
  expect(useApp.getState().notifications.some((n) => n.userId === 'u_bree' && n.title === 'New booking request')).toBe(true);
  useApp.getState().respondBooking('e_oxtail_u_bree', true);
  const ev = useApp.getState().events.find((e) => e.id === 'e_oxtail')!;
  expect(ev.team?.map((m) => m.businessName)).toContain('Bree Carter Events');
  expect(useApp.getState().threads.some((t) => t.members.includes('u_bree') && t.members.includes('u_dee'))).toBe(true);

  // After the event, the host's review updates the pro's rating.
  useApp.setState((s) => ({ events: s.events.map((e) => (e.id === 'e_oxtail' ? { ...e, end: new Date(Date.now() - 3600000).toISOString() } : e)) }));
  useApp.getState().signOut(); as('host@cookout.app');
  const before = useApp.getState().pros.find((p) => p.id === 'u_bree')!;
  useApp.getState().reviewBooking('e_oxtail_u_bree', 3, 'Good, a bit late.');
  const after = useApp.getState().pros.find((p) => p.id === 'u_bree')!;
  expect(after.reviewCount).toBe(before.reviewCount + 1);
  expect(after.rating).toBeLessThan(before.rating);

  // Cancelling takes them off the team.
  useApp.getState().cancelBooking('e_oxtail_u_kool');
  expect(useApp.getState().events.find((e) => e.id === 'e_oxtail')!.team?.some((m) => m.proId === 'u_kool')).toBe(false);
});

test('anyone can list a business, and it shows in Find a pro', async () => {
  as('guest@cookout.app');
  expect(await useApp.getState().saveProProfile({ businessName: 'Jordan Cuts', category: 'Makeup artist', tagline: '', bio: 'Event makeup and touch-ups for the whole family.', area: 'West End', priceFrom: 40, priceUnit: 'hour', yearsExperience: 3, photos: [], listed: true })).toBe(true);
  expect(useApp.getState().pros.find((p) => p.id === 'u_guest')?.rating).toBe(0);
});

test.each([
  ['host@cookout.app', ['/pros', '/pros/u_kool', '/pros/bookings', '/hosting/manage/e_oxtail?tab=volunteers', '/event/e_oxtail', '/hostboard']],
  ['guest@cookout.app', ['/volunteer/e_oxtail?role=vo2', '/volunteering', '/pros/edit', '/event/e_fishfry', '/me']],
  ['pro@cookout.app', ['/pros/bookings', '/pros/u_bree', '/pros/edit']],
] as const)('new screens open cleanly for %s', async (email, paths) => {
  as(email);
  const app = await renderRouter('./src/app', { initialUrl: '/discover' });
  await tick(1500);
  for (const p of paths) {
    await act(async () => { router.navigate(p); });
    await tick(800);
    expect(app.getPathname()).toBe(p.split('?')[0]);
    expect(screen.queryByText('That didn’t load right.')).toBeNull();
  }
  expect(problems).toEqual([]);
  app.unmount();
});

test('the Volunteers Form checks required answers before sending', async () => {
  as('guest@cookout.app');
  const app = await renderRouter('./src/app', { initialUrl: '/discover' });
  await tick(1500);
  await act(async () => { router.navigate('/volunteer/e_oxtail?role=vo2'); });
  await tick(800);
  expect(screen.getByText('Volunteers Form')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByText(/Send to host/)); });
  await tick(500);
  expect(screen.getByText('A phone number the host can reach you on.')).toBeTruthy();
  expect(useApp.getState().volunteerApps.some((a) => a.userId === 'u_guest')).toBe(false);
  app.unmount();
});
