/** Sample data for the console when it runs without Firebase keys (review and screenshots only). */
import type { AdminEvent, AuditEntry, Broadcast, Member, Order, Report, Review, SupportMsg, Ticket } from '@/lib/types';

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
const H = 3600000; const D = 24 * H;
const future = (days: number, hour: number) => { const d = new Date(Date.now() + days * D); d.setHours(hour, 0, 0, 0); return d.toISOString(); };

const FIRST = ['Jordan', 'Tasha', 'Marcus', 'Keisha', 'Andre', 'Imani', 'Darnell', 'Aaliyah', 'Terrence', 'Monique', 'Jamal', 'Brianna', 'Malik', 'Nia', 'Corey', 'Jasmine', 'Devon', 'Kiara', 'Andrea', 'Xavier', 'Tiana', 'Reggie', 'Simone', 'Hakeem', 'Gloria', 'Omar', 'Destiny', 'Byron', 'Latoya', 'Quincy', 'Renee', 'Tyrell', 'Ebony', 'Victor', 'Shay', 'Elijah', 'Raven', 'Curtis'];
const LAST = ['Williams', 'Johnson', 'Brown', 'Jones', 'Davis', 'Jackson', 'Harris', 'Robinson', 'Walker', 'Coleman', 'Brooks', 'Price', 'Reed', 'Hayes', 'Bell'];
const AREAS = ['West End, Atlanta', 'Old Fourth Ward, Atlanta', 'Decatur', 'East Point', 'Kirkwood, Atlanta', 'College Park'];

export function makeDemo() {
  seed = 7;
  const members: Member[] = [
    { id: 'u_admin', name: 'Desmond Cole', email: 'desmond@thecookout.app', role: 'admin', plan: 'platinum', joinedAt: iso(300 * D), area: 'Atlanta' },
    { id: 'u_ade', name: 'Adeola Martins', email: 'ade@thecookout.app', role: 'admin', plan: 'platinum', joinedAt: iso(200 * D), area: 'Atlanta' },
    { id: 'u_dee', name: 'Mama Dee', email: 'dee@example.com', role: 'host', plan: 'gold', hostType: 'individual', groupName: 'Mama Dee’s Kitchen', joinedAt: iso(120 * D), stripeConnected: true, area: 'West End, Atlanta' },
    { id: 'u_smoke', name: 'Big Ron', email: 'ron@example.com', role: 'host', plan: 'platinum', hostType: 'commercial', groupName: 'Smoke Ring BBQ', joinedAt: iso(90 * D), stripeConnected: true, area: 'Old Fourth Ward, Atlanta' },
    { id: 'u_fish', name: 'Pastor Earl', email: 'earl@example.com', role: 'host', plan: 'silver', hostType: 'group', groupName: 'Greater Hope Men’s Ministry', joinedAt: iso(60 * D), stripeConnected: true, area: 'East Point' },
    { id: 'u_taco', name: 'Luis Ortega', email: 'luis@example.com', role: 'host', plan: 'free', hostType: 'commercial', groupName: 'Taco Bros Truck', joinedAt: iso(8 * D), stripeConnected: false, area: 'Decatur', trialEndsAt: future(22, 12) },
    { id: 'u_new', name: 'Kim Tran', email: 'kim@example.com', role: 'host', plan: 'platinum', hostType: 'individual', groupName: 'Auntie Kim’s Pho Pop-up', joinedAt: iso(2 * D), stripeConnected: false, area: 'College Park', trialEndsAt: future(28, 12) },
  ];
  for (let i = 0; i < 46; i++) {
    const f = FIRST[i % FIRST.length]; const l = pick(LAST);
    members.push({ id: `u_g${i}`, name: `${f} ${l}`, email: `${f.toLowerCase()}.${l.toLowerCase()}${i}@example.com`, role: 'guest', plan: 'free', joinedAt: iso(rnd() * 40 * D), area: pick(AREAS), following: rnd() > 0.5 ? ['u_dee'] : [] });
  }
  members[members.length - 3].suspended = true;

  const ev = (o: Partial<AdminEvent> & Pick<AdminEvent, 'id' | 'hostId' | 'title' | 'category' | 'status'>): AdminEvent => ({
    tagline: '', description: '', start: future(3, 12), end: future(3, 18), venue: { name: 'Westview Park', address: '1680 Westview Dr SW, Atlanta, GA', lat: 33.74, lng: -84.43 },
    capacity: 150, items: [], isFree: false, isPrivate: false, donations: false, rsvps: [], createdAt: iso(5 * D), updatedAt: iso(2 * D), flyer: { palette: 0, motif: 'sun' }, ...o,
  });
  const events: AdminEvent[] = [
    ev({ id: 'e_pho', hostId: 'u_new', title: 'Pho Night Pop-up', tagline: 'Bone broth simmered 12 hours', category: 'Food', status: 'pending', updatedAt: iso(26 * H),
      description: 'Beef pho, chicken pho and a vegan mushroom pho. Spring rolls on the side. Bring your own chair — we have a few tables under the tent.',
      start: future(4, 17), end: future(4, 21), venue: { name: 'Kim’s driveway', address: '2210 Princeton Ave, College Park, GA', lat: 33.65, lng: -84.45 }, flyer: { palette: 3, motif: 'wave' },
      items: [{ id: 'i1', name: 'Beef pho', kind: 'plate', price: 14, qty: 60, sold: 0, tags: ['dairy-free'], allergens: 'Fish sauce' }, { id: 'i2', name: 'Vegan mushroom pho', kind: 'plate', price: 13, qty: 30, sold: 0, tags: ['vegan', 'dairy-free'] }, { id: 'i3', name: 'Spring rolls (2)', kind: 'plate', price: 6, qty: 80, sold: 0, allergens: 'Peanuts, shrimp' }],
      pickupSlots: [{ id: 's1', start: future(4, 17), capacity: 30, taken: 0 }, { id: 's2', start: future(4, 18), capacity: 30, taken: 0 }, { id: 's3', start: future(4, 19), capacity: 30, taken: 0 }] }),
    ev({ id: 'e_taco', hostId: 'u_taco', title: 'Taco Tuesday on Ponce', category: 'Food Truck', status: 'pending', updatedAt: iso(5 * H), flyer: { palette: 2, motif: 'checker' },
      description: 'Brisket tacos, elote and horchata. We park by the BeltLine entrance from 5 until we sell out.', start: future(7, 17), end: future(7, 21),
      venue: { name: 'Ponce City lot', address: '675 Ponce De Leon Ave NE, Atlanta, GA', lat: 33.77, lng: -84.36 },
      items: [{ id: 'i1', name: '3 brisket tacos', kind: 'plate', price: 12, qty: 200, sold: 0, tags: ['dairy-free', 'spicy'] }, { id: 'i2', name: 'Elote', kind: 'plate', price: 6, qty: 80, sold: 0, tags: ['vegetarian'] }] }),
    ev({ id: 'e_block', hostId: 'u_fish', title: 'Block Party Fish Fry', category: 'Fundraiser', status: 'pending', updatedAt: iso(50 * H), flyer: { palette: 1, motif: 'flame' }, donations: true,
      description: 'Fried whiting and catfish to raise money for the youth choir trip. Music, games for the kids.', start: future(5, 12), end: future(5, 17),
      venue: { name: 'Greater Hope parking lot', address: '1501 Washington Rd, East Point, GA', lat: 33.68, lng: -84.44 },
      items: [{ id: 'i1', name: 'Whiting plate', kind: 'plate', price: 15, qty: 150, sold: 0, allergens: 'Fish, wheat' }, { id: 'i2', name: 'Catfish plate', kind: 'plate', price: 18, qty: 100, sold: 0, allergens: 'Fish, wheat' }] }),
    ev({ id: 'e_oxtail', hostId: 'u_dee', title: 'Oxtail Saturday', tagline: 'Plates until they run out', category: 'Food', status: 'approved', start: future(4, 12), end: future(4, 17), reviewedAt: iso(3 * D), featuredUntil: future(4, 0),
      description: 'Slow-braised oxtails over rice and peas, cabbage, cornbread and a slice of pound cake.', venue: { name: 'Mama Dee’s porch', address: '1124 Lawton St SW, Atlanta, GA', lat: 33.73, lng: -84.42 },
      items: [{ id: 'i1', name: 'Oxtail plate', kind: 'plate', price: 22, qty: 80, sold: 51, tags: ['gluten-free'] }, { id: 'i2', name: 'Half plate', kind: 'plate', price: 14, qty: 40, sold: 18 }] }),
    ev({ id: 'e_bbq', hostId: 'u_smoke', title: 'Brisket at the BeltLine', category: 'Food Truck', status: 'approved', start: iso(2 * H), end: future(0, 23), reviewedAt: iso(6 * D), flyer: { palette: 4, motif: 'stripes' },
      items: [{ id: 'i1', name: 'Brisket plate', kind: 'plate', price: 19, qty: 120, sold: 77 }, { id: 'i2', name: 'Burnt ends cup', kind: 'plate', price: 12, qty: 60, sold: 41 }] }),
    ev({ id: 'e_jazz', hostId: 'u_smoke', title: 'Jazz & Jerk in the Park', category: 'Music', status: 'approved', start: future(9, 15), end: future(9, 21), reviewedAt: iso(4 * D), flyer: { palette: 5, motif: 'dots' },
      items: [{ id: 'i1', name: 'Lawn ticket', kind: 'ticket', price: 10, qty: 300, sold: 112 }, { id: 'i2', name: 'Jerk chicken plate', kind: 'plate', price: 16, qty: 150, sold: 12 }] }),
    ev({ id: 'e_supper', hostId: 'u_dee', title: 'Sunday Supper Club', category: 'Food', status: 'approved', isPrivate: true, start: future(5, 17), end: future(5, 20), reviewedAt: iso(8 * D),
      items: [{ id: 'i1', name: 'Seat at the table', kind: 'ticket', price: 45, qty: 12, sold: 12 }] }),
    ev({ id: 'e_hoops', hostId: 'u_fish', title: '3-on-3 Hoops & Hot Dogs', category: 'Sports', status: 'approved', isFree: true, start: future(12, 10), end: future(12, 15), reviewedAt: iso(2 * D), rsvps: members.slice(10, 34).map((m) => m.id) }),
    ev({ id: 'e_wings', hostId: 'u_taco', title: 'Wing Wednesday', category: 'Food', status: 'changes', adminNote: 'Add the street address and a real photo of the wings.', updatedAt: iso(30 * H) }),
    ev({ id: 'e_raffle', hostId: 'u_new', title: 'Cash Raffle Cookout', category: 'Fundraiser', status: 'rejected', adminNote: 'Cash raffles aren’t allowed on The Cookout.', updatedAt: iso(4 * D) }),
    ev({ id: 'e_old', hostId: 'u_dee', title: 'Fried Chicken Friday', category: 'Food', status: 'approved', start: iso(9 * D), end: iso(9 * D - 5 * H), reviewedAt: iso(15 * D),
      items: [{ id: 'i1', name: 'Chicken plate', kind: 'plate', price: 15, qty: 100, sold: 100 }] }),
    ev({ id: 'e_cx', hostId: 'u_smoke', title: 'Rib Fest (rain-out)', category: 'Food', status: 'cancelled', start: iso(3 * D), end: iso(3 * D - 6 * H), adminNote: 'Cancelled by host — storms' }),
  ];

  const guests = members.filter((m) => m.role === 'guest');
  const tickets: Ticket[] = []; const orders: Order[] = [];
  const paidEvents = events.filter((e) => e.items.length && e.status !== 'pending' && e.status !== 'rejected' && e.status !== 'changes');
  for (let i = 0; i < 260; i++) {
    const e = pick(paidEvents); const it = pick(e.items); const qty = 1 + Math.floor(rnd() * 3); const g = pick(guests);
    const at = iso(rnd() * rnd() * 30 * D);
    const total = it.price * qty + 2.5 * qty; const pi = `pi_3Q${(1e9 + Math.floor(rnd() * 9e9)).toString(36)}`;
    const refunded = e.status === 'cancelled' || rnd() < 0.03;
    tickets.push({ id: `pi_${pi}`, code: Math.floor(rnd() * 1e8).toString(36).toUpperCase().padStart(6, 'K'), eventId: e.id, hostId: e.hostId, userId: g.id, kind: 'paid', total, fee: 2.5 * qty,
      lines: [{ name: it.name, qty, unitPrice: it.price }], createdAt: at, paymentIntentId: pi, refundedAt: refunded ? iso(rnd() * 2 * D) : undefined, checkedInAt: new Date(e.end) < new Date() && rnd() > 0.2 ? e.start : undefined });
    orders.push({ id: pi, kind: 'order', uid: g.id, eventId: e.id, hostId: e.hostId, eventTitle: e.title, amountCents: Math.round(total * 100), count: qty, status: refunded ? 'refunded' : 'fulfilled', createdAt: at, updatedAt: at, ticketId: `pi_${pi}` });
  }
  orders.push(
    { id: 'pi_3QstuckPaid01', kind: 'order', uid: 'u_g4', eventId: 'e_oxtail', hostId: 'u_dee', eventTitle: 'Oxtail Saturday', amountCents: 4900, count: 2, status: 'paid', createdAt: iso(3 * H), updatedAt: iso(3 * H), paidAt: iso(3 * H) },
    { id: 'pi_3QstuckPend02', kind: 'order', uid: 'u_g9', eventId: 'e_jazz', hostId: 'u_smoke', eventTitle: 'Jazz & Jerk in the Park', amountCents: 2500, count: 2, status: 'pending', createdAt: iso(70 * 60000), updatedAt: iso(70 * 60000) },
    { id: 'pi_3QfailedCard3', kind: 'order', uid: 'u_g12', eventId: 'e_bbq', hostId: 'u_smoke', eventTitle: 'Brisket at the BeltLine', amountCents: 2150, count: 1, status: 'failed', createdAt: iso(5 * H), updatedAt: iso(5 * H) },
    { id: 'pi_3QboostDee04', kind: 'boost', uid: 'u_dee', eventId: 'e_oxtail', hostId: 'u_dee', eventTitle: 'Oxtail Saturday', amountCents: 1500, count: 7, status: 'fulfilled', createdAt: iso(3 * D), updatedAt: iso(3 * D) },
  );
  orders.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  tickets.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));

  const reviews: Review[] = [
    { id: 'r1', eventId: 'e_old', hostId: 'u_dee', userId: 'u_g3', rating: 5, text: 'Best fried chicken in the city. Line moved fast and Mama Dee remembered my name!', status: 'pending', createdAt: iso(7 * H) },
    { id: 'r2', eventId: 'e_old', hostId: 'u_dee', userId: 'u_g7', rating: 2, text: 'Food was good but they ran out an hour early and I had already paid for two plates. Got refunded though.', status: 'pending', createdAt: iso(20 * H) },
    { id: 'r3', eventId: 'e_cx', hostId: 'u_smoke', userId: 'u_g15', rating: 1, text: 'This guy is a scam call me at 404-555-0199 for the real story', status: 'pending', createdAt: iso(2 * H) },
    { id: 'r4', eventId: 'e_old', hostId: 'u_dee', userId: 'u_g21', rating: 5, text: 'Worth every penny.', status: 'approved', createdAt: iso(8 * D) },
  ];
  const reports: Report[] = [
    { id: 'rp1', reporterId: 'u_g5', targetType: 'event', targetId: 'e_bbq', reason: 'Wrong location', details: 'Truck isn’t at the pin, it’s 2 blocks north.', status: 'open', createdAt: iso(40 * 60000) },
    { id: 'rp2', reporterId: 'u_g18', targetType: 'user', targetId: 'u_g15', reason: 'Harassment', details: 'Keeps messaging me after I said stop.', status: 'open', createdAt: iso(9 * H) },
    { id: 'rp3', reporterId: 'u_g2', targetType: 'review', targetId: 'r3', reason: 'Spam or scam', status: 'open', createdAt: iso(90 * 60000) },
    { id: 'rp4', reporterId: 'u_g30', targetType: 'event', targetId: 'e_jazz', reason: 'Other', details: 'Is parking free?', status: 'dismissed', createdAt: iso(4 * D) },
  ];
  const support: SupportMsg[] = [
    { id: 'sp1', userId: 'u_g4', subject: 'Paid but no ticket', body: 'I paid $49 for two oxtail plates about 3 hours ago, my card was charged but nothing shows in Tickets.', status: 'open', createdAt: iso(2.5 * H) },
    { id: 'sp2', userId: 'u_taco', subject: 'How do I connect my bank?', body: 'I’m on the free trial and want to start selling. Where do I add my bank account?', status: 'open', createdAt: iso(20 * H) },
    { id: 'sp3', userId: 'u_g26', subject: 'Change my email', body: 'I got a new email address, how do I change it?', status: 'open', createdAt: iso(2 * D) },
    { id: 'sp4', userId: 'u_g8', subject: 'Refund question', body: 'Rib Fest was cancelled, when will I see my money?', status: 'done', createdAt: iso(3 * D), replies: [{ by: 'u_ade', text: 'Refunds went out the same day — banks usually show them in 5–10 days.', at: iso(3 * D - 2 * H) }] },
  ];
  const audit: AuditEntry[] = [
    { id: 'a1', at: iso(45 * 60000), by: 'u_ade', action: 'review.approve', target: 'r4' },
    { id: 'a2', at: iso(2 * D), by: 'u_admin', action: 'event.approve', target: 'e_hoops' },
    { id: 'a3', at: iso(30 * H), by: 'u_ade', action: 'event.changes', target: 'e_wings', note: 'Add the street address and a real photo of the wings.' },
    { id: 'a4', at: iso(3 * D), by: 'u_admin', action: 'event.approve', target: 'e_oxtail' },
    { id: 'a5', at: iso(4 * D), by: 'u_admin', action: 'event.reject', target: 'e_raffle', note: 'Cash raffles aren’t allowed on The Cookout.' },
    { id: 'a6', at: iso(5 * D), by: 'u_ade', action: 'user.suspend', target: members[members.length - 3].id },
    { id: 'a7', at: iso(6 * D), by: 'u_admin', action: 'broadcast.send', target: 'b1', sent: 312 },
  ];
  const broadcasts: Broadcast[] = [
    { id: 'b1', title: 'Cookout season is here 🔥', body: 'Over 20 cookouts near you this weekend. Open the app and find your plate.', audience: 'all', by: 'u_admin', at: iso(6 * D), sent: 312 },
  ];
  return { members, events, tickets, orders, reviews, reports, support, audit, broadcasts };
}
