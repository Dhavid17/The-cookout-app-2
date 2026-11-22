export type PayRequest = { amount: number; label: string; metadata?: Record<string, string> };
export type PayResult = { ok: true; demo: boolean } | { ok: false; error: string; cancelled?: boolean };
