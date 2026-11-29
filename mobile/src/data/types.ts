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
  joinedAt: string;
};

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
};

export type JoinRequest = { id: string; eventId: string; userId: string; note: string; status: 'pending' | 'accepted' | 'declined'; createdAt: string };

export type Review = { id: string; eventId: string; hostId: string; userId: string; rating: number; text: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string };

export type Message = { id: string; from: string; text: string; at: string };
export type Thread = { id: string; members: [string, string]; messages: Message[]; readBy: Record<string, string> };

export type NotifType = 'message' | 'eventChange' | 'nearby' | 'request' | 'review' | 'system' | 'admin' | 'reminder' | 'order' | 'follow' | 'waitlist';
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
