'use client';

import { PremiumUpsell } from '@/components/premium-upsell';
import { useAuth } from '@/lib/auth';
import {
  formatPremiumPlanPrice,
  premiumYearlySavingsPercent,
} from '@/lib/premium-pricing';
import { usePremiumPricing } from '@/lib/use-premium-pricing';
import { ArrowRight, Crown, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

const DISMISS_KEY = 'qurator:premium-nudge-dismissed-at';
const SESSION_SHOWN_KEY = 'qurator:premium-nudge-shown';
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
/** How long someone browses before the offer appears. */
const NUDGE_DELAY_MS = 45_000;

// Pages where a Premium nudge would get in the way of the task at hand.
const EXCLUDED_PATHS = ['/premium', '/create', '/admin', '/profile', '/embed', '/auth'];

function isExcludedPath(pathname: string): boolean {
  if (pathname.startsWith('/tutorials/')) return true;
  return EXCLUDED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function readDismissedAt(): number {
  try {
    const value = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function wasShownThisSession(): boolean {
  try {
    return window.sessionStorage.getItem(SESSION_SHOWN_KEY) === '1';
  } catch {
    return true;
  }
}

/**
 * Gentle, time-based upsell for visitors who browse for a while without
 * subscribing. Shows at most once per session and is suppressed for 7 days after
 * being dismissed or after opening the Premium details.
 */
export function PremiumNudge() {
  const pathname = usePathname();
  const { user, loading, isAdmin, isPremium } = useAuth();
  const [visible, setVisible] = useState(false);
  const [showUpsell, setShowUpsell] = useState(false);
  const { pricing } = usePremiumPricing(visible || showUpsell);

  const excluded = isExcludedPath(pathname);
  const excludedRef = useRef(excluded);

  useEffect(() => {
    excludedRef.current = excluded;
  }, [excluded]);

  useEffect(() => {
    if (loading || isPremium || isAdmin) return;
    if (wasShownThisSession()) return;
    if (Date.now() - readDismissedAt() < COOLDOWN_MS) return;

    let timer = 0;

    const check = () => {
      if (excludedRef.current || wasShownThisSession()) return;
      // Wait for the tab to be visible again rather than wasting the one nudge.
      if (document.visibilityState === 'hidden') {
        timer = window.setTimeout(check, 15_000);
        return;
      }
      setVisible(true);
      try {
        window.sessionStorage.setItem(SESSION_SHOWN_KEY, '1');
      } catch {
        // Storage can be unavailable in private modes; showing once is enough.
      }
    };

    timer = window.setTimeout(check, NUDGE_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [loading, isPremium, isAdmin]);

  const dismiss = useCallback(() => {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage failures.
    }
  }, []);

  const openUpsell = useCallback(() => {
    dismiss();
    setShowUpsell(true);
  }, [dismiss]);

  // Navigating to an excluded page hides the offer without extra state.
  const showCard = visible && !excluded;

  if (!showCard && !showUpsell) return null;

  const monthlyLabel = pricing.monthly ? formatPremiumPlanPrice(pricing.monthly) : null;
  const yearlyLabel = pricing.yearly ? formatPremiumPlanPrice(pricing.yearly) : null;
  const savings = premiumYearlySavingsPercent(pricing.monthly, pricing.yearly);

  return (
    <>
      {showCard && (
        <aside
          aria-label="Quobby Premium offer"
          className="fixed z-40 bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:w-[360px]"
        >
          <div className="relative bg-[#16162a] border border-yellow-500/25 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.55)] p-5">
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss Premium offer"
              className="absolute top-3 right-3 p-1 text-foreground-faint hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-yellow-400">
              <Crown className="w-3.5 h-3.5" />
              Quobby Premium
            </div>

            <h2 className="mt-3 text-lg font-bold text-foreground leading-snug pr-6">
              Get more out of Qurator
            </h2>
            <p className="mt-1.5 text-xs text-foreground-muted leading-relaxed">
              Bigger video uploads, video splitting, tutorial analytics and up to 35% off paid
              tutorials - plus Quobby app extras.
            </p>

            <div className="mt-3 rounded-xl bg-yellow-400/[0.06] border border-yellow-400/15 px-3 py-2">
              {monthlyLabel ? (
                <>
                  <p className="text-sm font-semibold text-foreground">
                    {monthlyLabel}
                    {yearlyLabel && (
                      <>
                        <span className="text-foreground-faint font-normal"> or </span>
                        {yearlyLabel}
                      </>
                    )}
                  </p>
                  {savings != null && (
                    <p className="text-[10px] font-medium text-green mt-0.5">
                      Save {savings}% with yearly billing
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm font-semibold text-foreground">
                  {pricing.trialDays}-day free trial
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={openUpsell}
              className="mt-3 w-full px-4 py-2.5 text-xs font-semibold text-black bg-yellow-400 rounded-xl hover:bg-yellow-300 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {user ? 'Start 7-day free trial' : 'Sign up & start free trial'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="mt-2 w-full px-4 py-1.5 text-[11px] text-foreground-faint hover:text-foreground transition-colors cursor-pointer"
            >
              Not now
            </button>
            <p className="mt-1 text-center text-[10px] text-foreground-faint">
              Cancel anytime &middot; New subscribers only
            </p>
          </div>
        </aside>
      )}

      {showUpsell && <PremiumUpsell onClose={() => setShowUpsell(false)} />}
    </>
  );
}
