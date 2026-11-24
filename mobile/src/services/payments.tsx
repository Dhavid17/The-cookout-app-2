/** Web build: Stripe's native sheet isn't available, so live payments happen in the phone app. */
import React from 'react';
import { LIVE } from './config';
import type { PayRequest, PayResult } from './payments.types';

export function PaymentsProvider({ children }: { children: React.ReactElement | React.ReactElement[] }) {
  return <>{children}</>;
}

export function usePay() {
  return async (_req: PayRequest): Promise<PayResult> => {
    if (LIVE) return { ok: false, error: 'Payments are in The Cookout app for Android and iPhone. Download it to get your plates.' };
    await new Promise((r) => setTimeout(r, 900));
    return { ok: true, demo: true };
  };
}
