export const money = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const dollars = (n: number) => money(Math.round(n * 100));
export const num = (n: number) => n.toLocaleString('en-US');

export function ago(iso?: string | null, now = Date.now()) {
  if (!iso) return '—';
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60); if (h < 48) return `${h}h ago`;
  const d = Math.round(h / 24); if (d < 60) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Hours since a timestamp, for the review-time target (aim for under a day). */
export const hoursSince = (iso?: string | null) => (iso ? (Date.now() - new Date(iso).getTime()) / 3600000 : 0);

export const when = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';

export const ACTIONS: Record<string, string> = {
  'event.approve': 'approved an event', 'event.changes': 'asked for changes', 'event.reject': 'rejected an event', 'event.cancel': 'cancelled an event',
  'event.takedown': 'took down an event', 'review.approve': 'published a review', 'review.reject': 'hid a review', 'report.resolved': 'resolved a report',
  'report.dismissed': 'dismissed a report', 'user.role': 'changed a role', 'user.suspend': 'suspended an account', 'user.restore': 'restored an account',
  'order.sync': 'checked an order with Stripe', 'order.refund': 'refunded an order', 'support.reply': 'replied to support', 'support.close': 'closed a support message',
  'broadcast.send': 'sent an announcement', 'profiles.backfill': 'filled in missing profiles',
};
