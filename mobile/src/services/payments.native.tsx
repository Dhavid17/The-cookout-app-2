/**
 * Stripe PaymentSheet (cards, Apple Pay, Google Pay).
 * Live builds: the `createCheckout` / `createBoostCheckout` Cloud Functions price the order from the database
 * and return a PaymentIntent; the ticket is created by the Stripe webhook once Stripe confirms the charge.
 * Demo builds (no Firebase keys): payment is simulated so the flow can be reviewed.
 */
import React from 'react';
import { StripeProvider, useStripe } from '@stripe/stripe-react-native';
import { LIVE } from './config';
import type { PayRequest, PayResult } from './payments.types';

const KEY = process.env.EXPO_PUBLIC_STRIPE_KEY;

export function PaymentsProvider({ children }: { children: React.ReactElement | React.ReactElement[] }) {
  if (!KEY) return <>{children}</>;
  return <StripeProvider publishableKey={KEY} merchantIdentifier="merchant.com.thecookout.app" urlScheme="thecookout">{children}</StripeProvider>;
}

export function usePay() {
  const stripe = KEY ? useStripe() : null; // eslint-disable-line react-hooks/rules-of-hooks
  return async (req: PayRequest): Promise<PayResult> => {
    if (!LIVE) {
      await new Promise((r) => setTimeout(r, 1100));
      return { ok: true, demo: true };
    }
    if (!stripe) return { ok: false, error: 'Card payments aren’t set up in this build yet.' };
    try {
      const { api } = await import('./api');
      const { newCheckoutId, friendlyError } = await import('./remote');
      let sheet: { paymentIntent: string; ephemeralKey?: string; customer?: string };
      try {
        sheet = req.kind === 'order'
          ? await api.createCheckout({ checkoutId: newCheckoutId(), eventId: req.eventId, lines: req.lines, donation: req.donation ?? 0, ...(req.slotId ? { slotId: req.slotId } : {}), ...(req.useReward ? { useReward: true } : {}), ...(req.groupId ? { groupId: req.groupId } : {}) })
          : req.kind === 'swap'
            ? await (await import('./api2')).api2.createSwapCheckout({ checkoutId: newCheckoutId(), eventId: req.eventId })
            : await api.createBoostCheckout({ checkoutId: newCheckoutId(), eventId: req.eventId, days: req.days });
      } catch (e) {
        return { ok: false, error: friendlyError(e) };
      }
      const init = await stripe.initPaymentSheet({
        merchantDisplayName: 'The Cookout App', paymentIntentClientSecret: sheet.paymentIntent, ...(sheet.customer && sheet.ephemeralKey ? { customerEphemeralKeySecret: sheet.ephemeralKey, customerId: sheet.customer } : {}),
        applePay: { merchantCountryCode: 'US' }, googlePay: { merchantCountryCode: 'US', testEnv: __DEV__ }, returnURL: 'thecookout://stripe-redirect',
      });
      if (init.error) return { ok: false, error: init.error.message };
      const pay = await stripe.presentPaymentSheet();
      if (pay.error) return { ok: false, error: pay.error.message, cancelled: pay.error.code === 'Canceled' };
      return { ok: true, demo: false, paymentIntentId: sheet.paymentIntent.split('_secret_')[0] };
    } catch {
      return { ok: false, error: 'We couldn’t reach the payment server. Check your connection and try again.' };
    }
  };
}
