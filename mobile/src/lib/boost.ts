/**
 * "Pin it on top" rules, shared by the screen and the store (the server applies the same rules in
 * functions/src/lib/plans.ts):
 * - A pin that lasts until the event starts keeps it on top through the event's end ("on top through your event").
 * - It never runs past the event's end.
 * - An option is offered only if it buys time a shorter option doesn't.
 * - Buying again while on top extends from the current end.
 */
export const DAY = 86_400_000;

type Ctx = { now: number; eventStart: number; eventEnd: number; featuredFrom?: number | null; featuredUntil?: number | null };

export function boostWindow(o: Ctx & { days: number }) {
  const active = !!o.featuredUntil && o.featuredUntil > o.now;
  const start = active ? o.featuredUntil! : o.now;
  const raw = start + o.days * DAY;
  const throughEvent = raw >= o.eventStart;
  return { from: active && o.featuredFrom ? o.featuredFrom : o.now, until: throughEvent ? o.eventEnd : Math.min(raw, o.eventEnd), throughEvent };
}

/** The day options with `useful` set: false when a shorter option already lasts until the event starts. */
export function boostChoices<T extends { days: number }>(options: T[], o: Ctx) {
  const start = o.featuredUntil && o.featuredUntil > o.now ? o.featuredUntil : o.now;
  const sorted = [...options].sort((a, b) => a.days - b.days);
  let reached = start >= o.eventEnd || o.now >= o.eventEnd;
  return sorted.map((opt) => {
    const useful = !reached;
    if (start + opt.days * DAY >= o.eventStart) reached = true;
    return { ...opt, useful };
  });
}

/** Progress of an active pin, for "Day 3 of 7". */
export function boostProgress(now: number, from: number, until: number) {
  const total = Math.max(1, Math.round((until - from) / DAY));
  const day = Math.min(total, Math.max(1, Math.floor((now - from) / DAY) + 1));
  return { day, total, fraction: Math.min(1, Math.max(0, (now - from) / Math.max(1, until - from))) };
}
