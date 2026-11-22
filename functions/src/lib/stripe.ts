import Stripe from 'stripe';
import { defineSecret } from 'firebase-functions/params';

export const STRIPE_SECRET_KEY = defineSecret('STRIPE_SECRET_KEY');
export const STRIPE_WEBHOOK_SECRET = defineSecret('STRIPE_WEBHOOK_SECRET');

let client: Stripe | null = null;
export function stripe() {
  if (!client) client = new Stripe(STRIPE_SECRET_KEY.value(), { maxNetworkRetries: 2, timeout: 20_000 });
  return client;
}
