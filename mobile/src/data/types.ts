import type { FlyerMotif } from '@/theme/tokens';

export type Role = 'guest' | 'host' | 'admin';
export type Plan = 'free' | 'silver' | 'gold' | 'platinum';
export type HostType = 'individual' | 'group' | 'commercial';
export type Category = 'Food' | 'Music' | 'Sports' | 'Fundraiser' | 'Food Truck' | 'Community' | 'Church';

export const INTERESTS = ['Food', 'Music', 'Sports', 'Fundraisers', 'Food trucks', 'Church', 'Family', 'Dancing', 'Games', 'Outdoors'] as const;
export const CATEGORIES: Category[] = ['Food', 'Music', 'Sports', 'Fundraiser', 'Food Truck', 'Community', 'Church'];

export type NotifPrefs = { messages: boolean; eventChanges: boolean; nearby: boolean; requests: boolean };

export type User = {
  id: string;
  name: string;
  email: string;
  password?: string; // demo only — real auth lives in Firebase
  /** False until the 6-digit email code is confirmed (new accounts). Missing = verified (older/sample accounts). */
  emailVerified?: boolean;
  avatarUri?: string;
  bio?: string;
  role: Role;
  interests: string[];
  area: string;
  notif: NotifPrefs;
  plan: Plan;
  trialEndsAt?: string;
  usedTrial?: boolean;
  hostType: HostType;
  groupName?: string;
  stripeConnected: boolean;
  blocked: string[];
  suspended?: boolean;
  /** Host ids this user follows — they hear first when those hosts post a new flyer. */
  following?: string[];
  /** Host reputation kept by the server from approved guest reviews (live builds). Demo builds work it out from reviews. */
  hostRating?: number;
  hostReviewCount?: number;
  /** Answers from the last volunteer form, so the next one is filled in already. Private to the user. */
  volunteerProfile?: VolunteerProfile;
  /** Passed a Stripe Identity check (photo ID + selfie). Set only by the server. */
  idVerified?: boolean;
  /** Documents an admin checked: cottage food registration, food handler card, truck permit, kitchen licence. */
  badges?: Badge[];
  /** How the host sells food, which decides which documents apply. */
  sellerType?: SellerType;
  /** Host's loyalty card: buy `every` plates, get one free. */
  loyalty?: { every: number } | null;
  /** Text reminders the day before and 2 hours before (number confirmed by code). */
  smsReminders?: boolean;
  /** Where reminders go: a normal text or WhatsApp. */
  smsChannel?: 'sms' | 'whatsapp';
  phoneLast4?: string;
  /** Bring-a-friend: free service fees waiting to be used, and how many friends came through. */
  feeCredits?: number;
  referrals?: number;
  referredBy?: string;
  referralRewarded?: boolean;
  /** Neighborhoods the user follows for new-event alerts. */
  followAreas?: string[];
  /** App language. */
  lang?: 'en' | 'es';
  /** Friends can see which events you're going to. On unless turned off. */
  showGoing?: boolean;
  joinedAt: string;
};

export type Badge = 'cottage' | 'handler' | 'truck' | 'kitchen';
export type SellerType = 'cottage' | 'licensed' | 'truck' | 'caterer' | 'none';
export const ALLERGENS = ['milk', 'eggs', 'fish', 'shellfish', 'tree-nuts', 'peanuts', 'wheat', 'soy', 'sesame'] as const;
export type Allergen = (typeof ALLERGENS)[number];
export type CohostRole = 'manager' | 'door';
export type Cohost = { uid: string; role: CohostRole; name?: string };
export type Friendship = { id: string; members: string[]; from: string; to: string; status: 'pending' | 'accepted'; createdAt: string };
export type Credential = { uid: string; kind: Badge; docUri: string; number?: string; issuer?: string; expires?: string; status: 'pending' | 'approved' | 'rejected'; note?: string; submittedAt: string };

// ---------- volunteers ----------
export const VOLUNTEER_SKILLS = ['Cooking & food prep', 'Serving', 'Setup & teardown', 'Cleanup', 'Greeting & check-in', 'Kids area', 'Parking & traffic', 'First aid', 'Education', 'Awareness', 'Photos & social media', 'Sound & music'] as const;
export const VOLUNTEER_AREAS = ['Food', 'Hospitality', 'Logistics', 'Kids & family', 'Health & safety', 'Media'] as const;
/** The Volunteers Form (from the Figma design). Street address and zip are left out on purpose: hosts don't need them. */
export type VolunteerProfile = {
  name: string;
  email: string;
  phone: string;
  city: string;
  state?: string;
  gender?: 'female' | 'male' | 'other' | 'prefer-not';
  emergencyName: string;
  emergencyRelation: string;
  emergencyPhone: string;
  volunteeredBefore: boolean;
  experienceNote?: string;
  areas: string[];
  level: 'beginner' | 'experienced';
  preferredRole: 'volunteer' | 'lead';
  skills: string[];
};
export type VolunteerAppStatus = 'pending' | 'approved' | 'declined' | 'withdrawn';
/** One person's application to help at one event (id = `${eventId}_${userId}`). */
export type VolunteerApp = {
  id: string;
  eventId: string;
  hostId: string;
  roleId: string;
  userId: string;
  status: VolunteerAppStatus;
  form: VolunteerProfile;
  createdAt: string;
  decidedAt?: string;
};

// ---------- professionals (DJs, planners, caterers…) ----------
export const PRO_CATEGORIES = ['DJ', 'Event planner', 'Caterer', 'Photographer', 'Videographer', 'MC / Host', 'Live band', 'Decor & rentals', 'Bartender', 'Security', 'Makeup artist', 'Sound & lighting'] as const;
export type ProCategory = (typeof PRO_CATEGORIES)[number];
export type ProProfile = {
  /** Same id as the user who owns it. */
  id: string;
  businessName: string;
  category: ProCategory;
  tagline: string;
  bio: string;
  area: string;
  priceFrom: number;
  priceUnit: 'event' | 'hour';
  yearsExperience: number;
  photos: string[];
  instagram?: string;
  website?: string;
  listed: boolean;
  /** Server-managed from host reviews after completed bookings. */
  rating: number;
  reviewCount: number;
  bookingsDone: number;
  createdAt: string;
  updatedAt: string;
};
export type BookingStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';
/** A host asking a pro to work an event (id = `${eventId}_${proId}`). */
export type Booking = {
  id: string;
  eventId: string;
  hostId: string;
  proId: string;
  note: string;
  budget?: number;
  status: BookingStatus;
  createdAt: string;
  decidedAt?: string;
  /** The host's review of the pro after the event. */
  review?: { rating: number; text: string; at: string };
};
export type ProReview = { id: string; proId: string; hostId: string; rating: number; text: string; eventTitle: string; createdAt: string };
/** Pros who accepted a booking, shown on the event page ("On the decks: DJ Kool"). Kept by the server. */
export type TeamMember = { proId: string; businessName: string; category: ProCategory };

export type Venue = { name: string; address: string; lat: number; lng: number };

export type SaleItem = {
  id: string;
  name: string;
  description?: string;
  kind: 'plate' | 'ticket';
  price: number;
  qty: number;
  sold: number;
  /** Diet labels the host declares, so guests can filter and eat safely. */
  tags?: DietTag[];
  /** Free text, e.g. "Contains peanuts, shellfish". */
  allergens?: string;
  /** Which of the nine major allergens the dish contains. */
  allergenTags?: Allergen[];
  /** When the last one sold (host insights). */
  soldOutAt?: string;
};

export const DIET_TAGS = ['vegan', 'vegetarian', 'halal', 'gluten-free', 'dairy-free', 'nut-free', 'spicy'] as const;
export type DietTag = (typeof DIET_TAGS)[number];
export const DIET_LABEL: Record<DietTag, string> = {
  vegan: 'Vegan', vegetarian: 'Vegetarian', halal: 'Halal', 'gluten-free': 'Gluten-free', 'dairy-free': 'Dairy-free', 'nut-free': 'Nut-free', spicy: 'Spicy',
};

/** A pickup window, so plates are ready when guests arrive and lines stay short. */
export type PickupSlot = { id: string; start: string; capacity: number; taken: number };

export type EventStatus = 'draft' | 'pending' | 'changes' | 'approved' | 'rejected' | 'cancelled';

export type VolunteerRole = { id: string; title: string; shift: string; slots: number; takenBy: string[] };

/** holdUntil: the host left the live screen; the last spot stays on the map until then (20 minutes). */
export type TruckLocation = { live: boolean; mode: 'gps' | 'pin'; lat: number; lng: number; updatedAt: string; holdUntil?: string | null };

export type CookoutEvent = {
  id: string;
  hostId: string;
  title: string;
  tagline?: string;
  category: Category;
  start: string;
  end: string;
  venue: Venue;
  description: string;
  capacity: number;
  items: SaleItem[];
  isFree: boolean;
  isPrivate: boolean;
  donations: boolean;
  status: EventStatus;
  adminNote?: string;
  flyer: { palette: number; motif: FlyerMotif };
  coverUri?: string;
  featuredUntil?: string;
  /** When the current "on top" pin started (for "Day 3 of 7"). */
  featuredFrom?: string;
  truck?: TruckLocation;
  volunteerRoles: VolunteerRole[];
  /** Booked professionals working this event. */
  team?: TeamMember[];
  /** Neighborhood, for area pages. Defaults to the host's area. */
  area?: string;
  /** Last call: a discount the host switches on near the end. */
  lastCall?: { pct: number; from: string } | null;
  /** Plates people can't use, up for others at face value. */
  swapsOpen?: number;
  /** Shared by the weekly copies of one event. */
  seriesId?: string;
  /** People helping run this event: managers can edit, door helpers can scan tickets. */
  cohosts?: Cohost[];
  rsvps: string[];
  /** Optional pickup windows (plate sales). Empty = no slots, pick up any time. */
  pickupSlots?: PickupSlot[];
  /** Guests waiting for more plates once everything sells out. */
  waitlist?: string[];
  /** How many people are waiting (live mode: names stay on the server). */
  waitlistCount?: number;
  /** Short promo clip shown on the event page. */
  videoUri?: string;
  createdAt: string;
  updatedAt: string;
};

export type Ticket = {
  id: string;
  code: string;
  eventId: string;
  userId: string;
  kind: 'paid' | 'rsvp';
  lines: { itemId: string; name: string; qty: number; unitPrice: number }[];
  subtotal: number;
  fee: number;
  total: number;
  createdAt: string;
  checkedInAt?: string;
  slotId?: string;
  slotStart?: string;
  refundedAt?: string;
  /** Up for swap: someone else can buy it at face value and this holder is refunded. */
  swap?: { status: 'open'; at: string } | null;
  /** Paid as part of a group order. */
  groupId?: string | null;
  /** Pickup progress set by the host's team. */
  prepStatus?: 'preparing' | 'ready' | 'collected';
  /** Loyalty reward taken off this order. */
  reward?: number;
};

export type JoinRequest = { id: string; eventId: string; userId: string; note: string; status: 'pending' | 'accepted' | 'declined'; createdAt: string };

export type Review = { id: string; eventId: string; hostId: string; userId: string; rating: number; text: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string };

export type Message = { id: string; from: string; text: string; at: string };
export type Thread = { id: string; members: [string, string]; messages: Message[]; readBy: Record<string, string> };

export type NotifType = 'message' | 'eventChange' | 'nearby' | 'request' | 'review' | 'system' | 'admin' | 'reminder' | 'order' | 'follow' | 'waitlist' | 'booking' | 'volunteer';
export type AppNotification = { id: string; userId: string; type: NotifType; title: string; body: string; at: string; read: boolean; href?: string };

export type Report = {
  id: string;
  reporterId: string;
  targetType: 'user' | 'event' | 'review' | 'message';
  targetId: string;
  reason: string;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
};

export type SupportTicket = { id: string; userId: string; subject: string; body: string; createdAt: string };

export type Group = { id: string; eventId: string; name: string; ownerId: string; members: string[]; paid: Record<string, number>; createdAt: string };
export type LoyaltyCard = { hostId: string; uid: string; stamps: number; every: number };
export type EventPhoto = { id: string; eventId: string; uid: string; uri: string; caption: string; at: string };
export type EventComment = { id: string; eventId: string; uid: string; text: string; at: string };
export type CateringRequest = { id: string; uid: string; date: string; headcount: number; budget: number; area: string; occasion: string; notes?: string; diet: string[]; status: 'open' | 'booked' | 'closed'; quotes: number; acceptedUid?: string; createdAt: string };
export type CateringQuote = { requestId: string; uid: string; requesterId: string; price: number; message: string; at: string; status: 'sent' | 'accepted' };
