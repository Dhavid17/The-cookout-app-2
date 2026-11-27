export type Role = 'guest' | 'host' | 'admin';
export type EventStatus = 'draft' | 'pending' | 'changes' | 'approved' | 'rejected' | 'cancelled';

export type Member = {
  id: string; name: string; email: string; role: Role; plan: string; hostType?: string; groupName?: string; area?: string;
  avatarUri?: string; joinedAt: string; suspended?: boolean; stripeConnected?: boolean; trialEndsAt?: string; following?: string[];
};

export type SaleItem = { id: string; name: string; kind: 'plate' | 'ticket'; price: number; qty: number; sold: number; tags?: string[]; allergens?: string; description?: string };
export type PickupSlot = { id: string; start: string; capacity: number; taken: number };

export type AdminEvent = {
  id: string; hostId: string; title: string; tagline?: string; category: string; description: string; start: string; end: string;
  venue: { name: string; address: string; lat: number; lng: number }; capacity: number; items: SaleItem[]; isFree: boolean; isPrivate: boolean;
  donations: boolean; status: EventStatus; adminNote?: string; coverUri?: string; videoUri?: string; flyer?: { palette: number; motif: string };
  rsvps: string[]; pickupSlots?: PickupSlot[]; featuredUntil?: string; createdAt: string; updatedAt: string; reviewedAt?: string;
};

export type Ticket = {
  id: string; code: string; eventId: string; hostId: string; userId: string; kind: 'paid' | 'rsvp'; total: number; fee: number;
  lines: { name: string; qty: number; unitPrice?: number }[]; createdAt: string; checkedInAt?: string; refundedAt?: string; paymentIntentId?: string;
};

export type OrderStatus = 'pending' | 'paid' | 'fulfilled' | 'refunded' | 'failed' | 'canceled' | 'abandoned';
export type Order = {
  id: string; kind: 'order' | 'boost'; uid: string; eventId: string; hostId: string; eventTitle: string; amountCents: number; count: number;
  status: OrderStatus; createdAt: string; updatedAt: string; paidAt?: string; ticketId?: string; note?: string; refundReason?: string;
};

export type Review = { id: string; eventId: string; hostId: string; userId: string; rating: number; text: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string };
export type Report = { id: string; reporterId: string; targetType: 'event' | 'user' | 'message' | 'review'; targetId: string; reason: string; details?: string; status: 'open' | 'resolved' | 'dismissed'; createdAt: string };
export type SupportMsg = { id: string; userId: string; subject: string; body: string; status: 'open' | 'done'; createdAt: string; replies?: { by: string; text: string; at: string }[] };
export type AuditEntry = { id: string; at: string; by: string; action: string; target: string; [k: string]: unknown };
export type Broadcast = { id: string; title: string; body: string; audience: 'all' | 'hosts' | 'guests'; by: string; at: string; sent: number };

export type Stats = {
  queue: { eventsPending: number; oldestPendingAt: string | null; reviewsPending: number; reportsOpen: number; supportOpen: number; stuckOrders: number };
  totals: { users: number; hosts: number; liveEvents: number; revenue30Cents: number; fees30Cents: number; orders30: number; refunds30: number; signups30: number };
  series: { day: string; revenueCents: number; feeCents: number; orders: number; signups: number }[];
  topEvents: { eventId: string; title: string; revenueCents: number; orders: number }[];
};
