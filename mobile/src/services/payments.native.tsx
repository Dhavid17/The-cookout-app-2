/**
 * Stripe PaymentSheet. With EXPO_PUBLIC_API_URL + EXPO_PUBLIC_STRIPE_KEY set, the app asks your backend
 * (Cloud Function `POST /payments/sheet`) for a PaymentIntent and presents Stripe's native sheet
 * (cards, Apple Pay, Google Pay). Without them it runs in demo mode so the flow can be reviewed.
 */
import React from 'react';
import { StripeProvider, useStripe } from '@stripe/stripe-react-native';
import type { PayRequest, PayResult } from './payments.types';

const API = process.env.EXPO_PUBLIC_API_URL;
const KEY = process.env.EXPO_PUBLIC_STRIPE_KEY;

export function PaymentsProvider({ children }: { children: React.ReactElement | React.ReactElement[] }) {
  if (!KEY) return <>{children}</>;
  return <StripeProvider publishableKey={KEY} merchantIdentifier="merchant.com.thecookout.app" urlScheme="thecookout">{children}</StripeProvider>;
}

export function usePay() {
  const stripe = KEY ? useStripe() : null; // eslint-disable-line react-hooks/rules-of-hooks
  return async (req: PayRequest): Promise<PayResult> => {
    if (!API || !stripe) {
      await new Promise((r) => setTimeout(r, 1100));
      return { ok: true, demo: true };
    }
    try {
      const res = await fetch(`${API}/payments/sheet`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: Math.round(req.amount * 100), metadata: req.metadata }) });
      const { paymentIntent, ephemeralKey, customer } = await res.json();
      const init = await stripe.initPaymentSheet({
        merchantDisplayName: 'The Cookout App', paymentIntentClientSecret: paymentIntent, customerEphemeralKeySecret: ephemeralKey, customerId: customer,
        applePay: { merchantCountryCode: 'US' }, googlePay: { merchantCountryCode: 'US', testEnv: __DEV__ }, returnURL: 'thecookout://stripe-redirect',
      });
      if (init.error) return { ok: false, error: init.error.message };
      const pay = await stripe.presentPaymentSheet();
      if (pay.error) return { ok: false, error: pay.error.message, cancelled: pay.error.code === 'Canceled' };
      return { ok: true, demo: false };
    } catch (e) {
      return { ok: false, error: 'We couldn’t reach the payment server. Check your connection and try again.' };
    }
  };
}
