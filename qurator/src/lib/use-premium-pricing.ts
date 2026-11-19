'use client';

import { useEffect, useState } from 'react';
import { EMPTY_PREMIUM_PRICING, type PremiumPricing } from './premium-pricing';

/** Loads the public Premium prices from /api/pricing for client components. */
export function usePremiumPricing(enabled = true): { pricing: PremiumPricing; loading: boolean } {
  const [pricing, setPricing] = useState<PremiumPricing>(EMPTY_PREMIUM_PRICING);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    fetch('/api/pricing')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<PremiumPricing> | null) => {
        if (!cancelled && data) {
          setPricing({ ...EMPTY_PREMIUM_PRICING, ...data });
        }
      })
      .catch(() => {
        // Prices are an enhancement — keep the trial-only copy if this fails.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { pricing, loading };
}
