/** What is being paid for. Live builds send only ids and counts — the server prices the order from the database. */
export type PayRequest =
  | { kind: 'order'; amount: number; label: string; eventId: string; lines: { itemId: string; qty: number }[]; donation?: number; slotId?: string; useReward?: boolean; groupId?: string }
  | { kind: 'swap'; amount: number; label: string; eventId: string }
  | { kind: 'boost'; amount: number; label: string; eventId: string; days: 3 | 7 | 14 };

export type PayResult = { ok: true; demo: boolean; paymentIntentId?: string } | { ok: false; error: string; cancelled?: boolean };
