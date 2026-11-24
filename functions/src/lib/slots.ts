/** Pickup-window rules, kept pure so they can be unit tested. */
export type Slot = { id: string; start: string; capacity: number; taken: number };

/**
 * Merge the host's slot list with what is stored. `taken` always comes from the stored copy, booked
 * windows can't be removed, capacity can't drop below what is booked, and every window must sit inside the event.
 */
export function mergeSlots(input: { id: string; start: string; capacity: number }[], prev: Slot[], startMs: number, endMs: number): Slot[] {
  const ids = new Set<string>();
  const starts = new Set<number>();
  const out = input.map((s) => {
    const t = new Date(s.start).getTime();
    if (!(t >= startMs && t < endMs)) throw new Error('slot-outside-event');
    if (ids.has(s.id) || starts.has(t)) throw new Error('slot-duplicate');
    ids.add(s.id); starts.add(t);
    const taken = prev.find((p) => p.id === s.id)?.taken ?? 0;
    if (s.capacity < taken) throw new Error('slot-below-booked');
    return { id: s.id, start: new Date(t).toISOString(), capacity: s.capacity, taken };
  });
  for (const p of prev) if (p.taken > 0 && !ids.has(p.id)) throw new Error('slot-booked-removed');
  return out.sort((a, b) => +new Date(a.start) - +new Date(b.start));
}

/** Can one more order use this slot? Undefined slot id is fine only when the event has no open slots. */
export function slotOpen(slots: Slot[] | undefined, slotId: string | undefined): boolean {
  const open = (slots ?? []).filter((s) => s.taken < s.capacity);
  if (!slotId) return open.length === 0;
  return open.some((s) => s.id === slotId);
}
