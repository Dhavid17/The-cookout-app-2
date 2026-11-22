import * as logger from 'firebase-functions/logger';

/** Keys whose values must never reach logs. Matched case-insensitively, anywhere in the key. */
const SENSITIVE = /pass|secret|token|authorization|cookie|card|cvc|iban|account_number|email|phone|address|client_secret|ephemeral|key/i;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[depth]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = SENSITIVE.test(k) ? '[redacted]' : redact(v, depth + 1);
    return out;
  }
  if (typeof value === 'string') {
    // Mask anything that looks like an email, a bearer token or a Stripe secret inside free text.
    return value
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
      .replace(/\b(sk|rk|pk|whsec)_(live|test)_[A-Za-z0-9]+/g, '[stripe-key]')
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [token]')
      .slice(0, 2000);
  }
  return value;
}

export const log = {
  info: (msg: string, data?: object) => logger.info(msg, data ? redact(data) : undefined),
  warn: (msg: string, data?: object) => logger.warn(msg, data ? redact(data) : undefined),
  error: (msg: string, data?: object) => logger.error(msg, data ? redact(data) : undefined),
};
