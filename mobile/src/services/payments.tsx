/** Web build: no native Stripe SDK — demo mode only. */
import React from 'react';
import type { PayRequest, PayResult } from './payments.types';

export function PaymentsProvider({ children }: { children: React.ReactElement | React.ReactElement[] }) {
  return <>{children}</>;
}

export function usePay() {
  return async (_req: PayRequest): Promise<PayResult> => {
    await new Promise((r) => setTimeout(r, 900));
    return { ok: true, demo: true };
  };
}
