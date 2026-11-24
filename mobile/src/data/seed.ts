import { addDays, addHours, setHours, setMinutes, startOfDay, nextSaturday, nextSunday, nextFriday } from 'date-fns';
import { LIVE } from '@/services/config';
import type { AppNotification, CookoutEvent, JoinRequest, Report, Review, Thread, Ticket, User } from './types';

export const DEFAULT_CENTER = { lat: 33.749, lng: -84.388 }; // Atlanta, GA

const now = new Date();
const at = (d: Date, h: number, m = 0) => setMinutes(setHours(startOfDay(d), h), m).toISOString();
const plus = (iso: string, h: number) => addHours(new Date(iso), h).toISOString();
const ago = (days: number) => addDays(now, -days).toISOString();

const notif = { messages: true, eventChanges: true, nearby: true, requests: true };
/** Demo-only password. Never present in builds connected to the real backend (Firebase Auth handles passwords there). */
const DEMO_PW = LIVE ? undefined : 'cookout';

export const seedUsers: User[] = [
  { id: 'u_guest', name: 'Jordan Ellis', email: 'guest@cookout.app', password: DEMO_PW, role: 'guest', interests: ['Food', 'Music', 'Food trucks'], area: 'West End, Atlanta', notif, plan: 'free', hostType: 'individual', stripeConnected: false, blocked: [], following: ['u_dee', 'u_smoke'], joinedAt: ago(40) },
  { id: 'u_dee', name: "Mama Dee's Kitchen", email: 'host@cookout.app', password: DEMO_PW, bio: 'Soul food plates out of my backyard since 2011. Oxtails on Saturdays, fish on Fridays.', role: 'host', interests: ['Food', 'Family'], area: 'Southwest Atlanta', notif, plan: 'gold', hostType: 'individual', stripeConnected: true, blocked: [], joinedAt: ago(300) },
  { id: 'u_zion', name: 'Greater Mt. Zion Church', email: 'zion@cookout.app', password: DEMO_PW, bio: 'Fish fries, fellowship and fundraisers for our youth choir.', role: 'host', interests: ['Church', 'Fundraisers'], area: 'Vine City', notif, plan: 'platinum', hostType: 'group', groupName: 'Greater Mt. Zion', stripeConnected: true, blocked: [], joinedAt: ago(200) },
  { id: 'u_smoke', name: 'Smoke Signal BBQ', email: 'smoke@cookout.app', password: DEMO_PW, bio: 'Texas-style brisket on wheels. Follow the smoke.', role: 'host', interests: ['Food trucks'], area: 'Old Fourth Ward', notif, plan: 'gold', hostType: 'commercial', stripeConnected: true, blocked: [], joinedAt: ago(150) },
  { id: 'u_rec', name: 'Westside Rec League', email: 'rec@cookout.app', password: DEMO_PW, bio: 'Pickup games, field days and the best hot dogs in the county.', role: 'host', interests: ['Sports'], area: 'Adair Park', notif, plan: 'silver', hostType: 'group', stripeConnected: false, blocked: [], joinedAt: ago(120) },
  { id: 'u_kool', name: 'DJ Kool Breeze', email: 'kool@cookout.app', password: DEMO_PW, bio: 'Old school, new school, block party school.', role: 'host', interests: ['Music', 'Dancing'], area: 'East Point', notif, plan: 'free', hostType: 'individual', stripeConnected: false, blocked: [], joinedAt: ago(90) },
  { id: 'u_admin', name: 'Cookout Team', email: 'admin@cookout.app', password: DEMO_PW, role: 'admin', interests: [], area: 'HQ', notif, plan: 'free', hostType: 'individual', stripeConnected: false, blocked: [], joinedAt: ago(400) },
  { id: 'u_tasha', name: 'Tasha M.', email: 'tasha@example.com', role: 'guest', interests: ['Food'], area: 'Decatur', notif, plan: 'free', hostType: 'individual', stripeConnected: false, blocked: [], joinedAt: ago(60) },
  { id: 'u_marcus', name: 'Marcus B.', email: 'marcus@example.com', role: 'guest', interests: ['Sports'], area: 'College Park', notif, plan: 'free', hostType: 'individual', stripeConnected: false, blocked: [], joinedAt: ago(30) },
];

const sat = nextSaturday(now);
const sun = nextSunday(now);
const fri = nextFriday(now);

const base = { capacity: 120, isPrivate: false, donations: false, volunteerRoles: [], rsvps: [], status: 'approved' as const, createdAt: ago(10), updatedAt: ago(2) };

export const seedEvents: CookoutEvent[] = [
  {
    ...base, id: 'e_oxtail', hostId: 'u_dee', title: 'Oxtail Saturday', tagline: 'Plates until they run out', category: 'Food',
    start: at(sat, 12), end: at(sat, 17),
    venue: { name: "Mama Dee's backyard", address: '1184 Cascade Ave SW, Atlanta, GA', lat: 33.7316, lng: -84.4372 },
    description: 'Slow-braised oxtails over rice and peas, cabbage, cornbread and a slice of pound cake. Pick-up or eat under the tent. Bring your own chair if you plan to stay a while.',
    items: [
      { id: 'i1', name: 'Oxtail plate', description: 'Oxtails, rice & peas, cabbage, cornbread', kind: 'plate', price: 22, qty: 80, sold: 51, tags: ['gluten-free', 'dairy-free'] },
      { id: 'i2', name: 'Half plate', description: 'Smaller portion, same sides', kind: 'plate', price: 14, qty: 40, sold: 18, tags: ['gluten-free', 'dairy-free'] },
      { id: 'i3', name: 'Pound cake slice', kind: 'plate', price: 5, qty: 60, sold: 22, tags: ['vegetarian'], allergens: 'Eggs, milk, wheat' },
    ],
    isFree: false, flyer: { palette: 0, motif: 'sun' },
    pickupSlots: [
      { id: 's1', start: at(sat, 12), capacity: 25, taken: 21 },
      { id: 's2', start: at(sat, 13), capacity: 25, taken: 17 },
      { id: 's3', start: at(sat, 14), capacity: 25, taken: 9 },
      { id: 's4', start: at(sat, 15), capacity: 25, taken: 3 },
      { id: 's5', start: at(sat, 16), capacity: 25, taken: 0 },
    ],
  },
  {
    ...base, id: 'e_fishfry', hostId: 'u_zion', title: 'Friday Fish Fry', tagline: 'Youth choir fundraiser', category: 'Fundraiser',
    start: at(fri, 16), end: at(fri, 20),
    venue: { name: 'Greater Mt. Zion fellowship hall', address: '512 Joseph E. Boone Blvd, Atlanta, GA', lat: 33.7601, lng: -84.4129 },
    description: 'Whiting and catfish, spaghetti, coleslaw and white bread. Every plate sends a kid from the youth choir to the state competition.',
    items: [
      { id: 'i1', name: 'Whiting plate', kind: 'plate', price: 15, qty: 150, sold: 87, tags: ['dairy-free'], allergens: 'Fish, wheat' },
      { id: 'i2', name: 'Catfish plate', kind: 'plate', price: 18, qty: 100, sold: 64, tags: ['dairy-free'], allergens: 'Fish, wheat' },
    ],
    isFree: false, donations: true, flyer: { palette: 4, motif: 'wave' },
    volunteerRoles: [
      { id: 'v1', title: 'Fry station', shift: '3:00 – 6:00 PM', slots: 4, takenBy: ['u_marcus'] },
      { id: 'v2', title: 'Plate packing', shift: '4:00 – 8:00 PM', slots: 6, takenBy: [] },
      { id: 'v3', title: 'Cash & greeting', shift: '4:00 – 8:00 PM', slots: 2, takenBy: ['u_tasha'] },
    ],
  },
  {
    ...base, id: 'e_brisket', hostId: 'u_smoke', title: 'Brisket at the Beltline', tagline: 'Truck parked till sold out', category: 'Food Truck',
    start: at(now, 11), end: at(now, 21),
    venue: { name: 'Beltline Eastside Trail', address: 'Irwin St NE & Beltline, Atlanta, GA', lat: 33.7586, lng: -84.3640 },
    description: '14-hour post oak brisket, burnt ends, mac and cheese and banana pudding. We post our exact spot on the live map.',
    items: [
      { id: 'i1', name: 'Brisket plate', kind: 'plate', price: 19, qty: 120, sold: 77, tags: ['gluten-free'], allergens: 'Milk (mac and cheese)' },
      { id: 'i2', name: 'Burnt ends cup', kind: 'plate', price: 12, qty: 60, sold: 41, tags: ['gluten-free', 'dairy-free', 'spicy'] },
    ],
    isFree: false, flyer: { palette: 3, motif: 'flame' },
    truck: { live: true, mode: 'gps', lat: 33.7591, lng: -84.3634, updatedAt: new Date().toISOString() },
  },
  {
    ...base, id: 'e_tacos', hostId: 'u_smoke', title: 'Taco Tuesday Takeover', category: 'Food Truck',
    start: at(addDays(now, 3), 17), end: at(addDays(now, 3), 21),
    venue: { name: 'Pittsburgh Yards', address: '352 University Ave SW, Atlanta, GA', lat: 33.7287, lng: -84.4008 },
    description: 'Smoked brisket tacos, elote and horchata. Three tacos for $12.',
    items: [{ id: 'i1', name: '3 brisket tacos', kind: 'plate', price: 12, qty: 200, sold: 9, tags: ['dairy-free', 'spicy'] }, { id: 'i2', name: 'Elote & horchata', kind: 'plate', price: 8, qty: 80, sold: 4, tags: ['vegetarian', 'gluten-free'], allergens: 'Milk' }],
    isFree: false, flyer: { palette: 1, motif: 'checker' },
    truck: { live: false, mode: 'pin', lat: 33.7287, lng: -84.4008, updatedAt: ago(1) },
  },
  {
    ...base, id: 'e_block', hostId: 'u_kool', title: 'Westview Block Party', tagline: 'Old school on the ones and twos', category: 'Music',
    start: at(sat, 15), end: at(sat, 22),
    venue: { name: 'Westview Dr cul-de-sac', address: '1500 Westview Dr SW, Atlanta, GA', lat: 33.7462, lng: -84.4344 },
    description: 'Bring a dish, bring a chair, bring your dancing shoes. Free and open to the whole neighborhood. Kids zone until 7.',
    items: [], isFree: true, flyer: { palette: 5, motif: 'dots' }, rsvps: ['u_tasha', 'u_marcus'],
  },
  {
    ...base, id: 'e_field', hostId: 'u_rec', title: 'Family Field Day', tagline: 'Sack races. Hot dogs. Bragging rights.', category: 'Sports',
    start: at(sun, 10), end: at(sun, 15),
    venue: { name: 'Adair Park', address: '701 Lexington Ave SW, Atlanta, GA', lat: 33.7255, lng: -84.4103 },
    description: 'Three-legged races, kickball, tug of war and a hot dog grill. Teams of 4. Winners get the trophy and the group chat.',
    items: [], isFree: true, flyer: { palette: 2, motif: 'stripes' }, rsvps: ['u_marcus'],
  },
  {
    ...base, id: 'e_supper', hostId: 'u_dee', title: 'Sunday Supper Club', tagline: '12 seats. One long table.', category: 'Food',
    start: at(sun, 17), end: at(sun, 20),
    venue: { name: 'Private home (shared on approval)', address: 'Cascade Heights, Atlanta, GA', lat: 33.7212, lng: -84.4519 },
    description: 'A family-style, four-course supper with neighbors you have not met yet. Ask to come — Mama Dee picks the table.',
    capacity: 12,
    items: [{ id: 'i1', name: 'Seat at the table', kind: 'ticket', price: 45, qty: 12, sold: 12 }],
    waitlist: ['u_tasha'],
    isFree: false, isPrivate: true, flyer: { palette: 6, motif: 'sun' },
  },
  {
    ...base, id: 'e_jazz', hostId: 'u_zion', title: 'Jazz & Jerk on the Lawn', category: 'Music',
    start: at(addDays(sat, 7), 14), end: at(addDays(sat, 7), 19),
    venue: { name: 'Mt. Zion lawn', address: '512 Joseph E. Boone Blvd, Atlanta, GA', lat: 33.7601, lng: -84.4129 },
    description: 'Live quartet, jerk chicken from the drum smoker and lemonade by the gallon.',
    items: [
      { id: 'i1', name: 'Lawn ticket', kind: 'ticket', price: 10, qty: 200, sold: 23 },
      { id: 'i2', name: 'Jerk chicken plate', kind: 'plate', price: 16, qty: 150, sold: 12, tags: ['halal', 'dairy-free', 'spicy'] },
    ],
    isFree: false, flyer: { palette: 2, motif: 'wave' },
  },
  {
    ...base, id: 'e_pending', hostId: 'u_kool', title: 'Roller Skate Night', category: 'Community',
    start: at(addDays(sat, 7), 19), end: at(addDays(sat, 7), 23),
    venue: { name: 'Lakewood lot', address: 'Lakewood Ave SE, Atlanta, GA', lat: 33.7104, lng: -84.3795 },
    description: 'Skate rental on site. Hot wings and funnel cakes. All ages till 9.',
    items: [], isFree: true, status: 'pending', flyer: { palette: 0, motif: 'checker' }, createdAt: ago(0.2), updatedAt: ago(0.2),
  },
  {
    ...base, id: 'e_pending2', hostId: 'u_rec', title: '3-on-3 Hoops Classic', category: 'Sports',
    start: at(addDays(sun, 7), 11), end: at(addDays(sun, 7), 17),
    venue: { name: 'Rosa Burney Park courts', address: '477 Windsor St SW, Atlanta, GA', lat: 33.7378, lng: -84.4007 },
    description: 'Bracket tournament, $20 per team. Grill going all day.',
    items: [{ id: 'i1', name: 'Team entry', kind: 'ticket', price: 20, qty: 16, sold: 0 }],
    isFree: false, status: 'pending', flyer: { palette: 4, motif: 'stripes' }, createdAt: ago(0.5), updatedAt: ago(0.5),
  },
  {
    ...base, id: 'e_past', hostId: 'u_dee', title: 'Fried Chicken Friday', category: 'Food',
    start: ago(6), end: plus(ago(6), 4),
    venue: { name: "Mama Dee's backyard", address: '1184 Cascade Ave SW, Atlanta, GA', lat: 33.7316, lng: -84.4372 },
    description: 'Buttermilk fried chicken, greens, mac.',
    items: [{ id: 'i1', name: 'Chicken plate', kind: 'plate', price: 16, qty: 100, sold: 100 }],
    isFree: false, flyer: { palette: 1, motif: 'flame' },
  },
];

export const seedTickets: Ticket[] = [
  { id: 't_past', code: 'CK-7Q2M-K8PD', eventId: 'e_past', userId: 'u_guest', kind: 'paid', lines: [{ itemId: 'i1', name: 'Chicken plate', qty: 2, unitPrice: 16 }], subtotal: 32, fee: 5, total: 37, createdAt: ago(8), checkedInAt: ago(6) },
];

export const seedReviews: Review[] = [
  { id: 'r1', eventId: 'e_past', hostId: 'u_dee', userId: 'u_tasha', rating: 5, text: 'The chicken was crackling and the greens tasted like my grandmother made them. Line moved fast.', status: 'approved', createdAt: ago(5) },
  { id: 'r2', eventId: 'e_past', hostId: 'u_dee', userId: 'u_marcus', rating: 4, text: 'Sold out by 6 so come early. Worth it.', status: 'approved', createdAt: ago(5) },
  { id: 'r3', eventId: 'e_past', hostId: 'u_dee', userId: 'u_marcus', rating: 1, text: 'Terrible!!! Go to my cousin’s spot instead, link in bio', status: 'pending', createdAt: ago(1) },
];

export const seedRequests: JoinRequest[] = [
  { id: 'jr1', eventId: 'e_supper', userId: 'u_tasha', note: 'I just moved to the neighborhood and love a long table!', status: 'pending', createdAt: ago(1) },
];

export const seedThreads: Thread[] = [
  {
    id: 'th1', members: ['u_guest', 'u_dee'], readBy: { u_guest: ago(2) },
    messages: [
      { id: 'm1', from: 'u_guest', text: 'Hi! Do the oxtail plates come with gravy on the side?', at: ago(1.2) },
      { id: 'm2', from: 'u_dee', text: 'Gravy on top unless you tell me otherwise baby. Just leave a note when you pick up.', at: ago(1.1) },
    ],
  },
  {
    id: 'th2', members: ['u_guest', 'u_smoke'], readBy: { u_guest: ago(0) },
    messages: [{ id: 'm3', from: 'u_smoke', text: 'We moved two blocks north — check the live map 🔥', at: ago(0.05) }],
  },
];

export const seedNotifications: AppNotification[] = [
  { id: 'n1', userId: 'u_guest', type: 'eventChange', title: 'Time change', body: 'Friday Fish Fry now starts at 4:00 PM.', at: ago(0.3), read: false, href: '/event/e_fishfry' },
  { id: 'n2', userId: 'u_guest', type: 'nearby', title: '4 new cookouts near you', body: 'Oxtail Saturday, Westview Block Party and more this weekend.', at: ago(1), read: false, href: '/discover' },
  { id: 'n3', userId: 'u_dee', type: 'request', title: 'New request to join', body: 'Tasha M. asked to come to Sunday Supper Club.', at: ago(1), read: false, href: '/hosting/manage/e_supper' },
  { id: 'n4', userId: 'u_admin', type: 'admin', title: '2 events waiting for review', body: 'Roller Skate Night, 3-on-3 Hoops Classic', at: ago(0.2), read: false, href: '/console' },
];

export const seedReports: Report[] = [
  { id: 'rp1', reporterId: 'u_tasha', targetType: 'review', targetId: 'r3', reason: 'Spam or advertising', status: 'open', createdAt: ago(0.8) },
  { id: 'rp2', reporterId: 'u_guest', targetType: 'user', targetId: 'u_marcus', reason: 'Harassment', details: 'Kept messaging after I said no thanks.', status: 'open', createdAt: ago(2) },
];
