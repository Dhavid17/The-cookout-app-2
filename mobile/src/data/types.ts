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
};

export type EventStatus = 'draft' | 'pending' | 'changes' | 'approved' | 'rejected' | 'cancelled';

export type VolunteerRole = { id: string; title: string; shift: string; slots: number; takenBy: string[] };

export type TruckLocation = { live: boolean; mode: 'gps' | 'pin'; lat: number; lng: number; updatedAt: string };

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
  truck?: TruckLocation;
  volunteerRoles: VolunteerRole[];
  rsvps: string[];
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
};

export type JoinRequest = { id: string; eventId: string; userId: string; note: string; status: 'pending' | 'accepted' | 'declined'; createdAt: string };

export type Review = { id: string; eventId: string; hostId: string; userId: string; rating: number; text: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string };

export type Message = { id: string; from: string; text: string; at: string };
export type Thread = { id: string; members: [string, string]; messages: Message[]; readBy: Record<string, string> };

export type NotifType = 'message' | 'eventChange' | 'nearby' | 'request' | 'review' | 'system' | 'admin' | 'reminder' | 'order';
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
