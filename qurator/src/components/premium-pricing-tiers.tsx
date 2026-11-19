import {
  formatPremiumAmount,
  formatPremiumPlanPeriod,
  premiumYearlySavingsPercent,
  type PremiumPricing,
} from '@/lib/premium-pricing';
import { Check, Crown } from 'lucide-react';

interface Props {
  pricing: PremiumPricing;
  className?: string;
}

const PLAN_COPY = {
  monthly: {
    name: 'Monthly',
    bullets: ['Billed every month', 'Cancel anytime', 'All Premium features'],
  },
  yearly: {
    name: 'Yearly',
    bullets: ['Billed once a year', 'Cancel anytime', 'All Premium features'],
  },
} as const;

/**
 * Public price cards for Quobby Premium. Rendered on /premium and the home page,
 * and inside the upsell modal, so the price is visible before signing in.
 */
export function PremiumPricingTiers({ pricing, className }: Props) {
  if (!pricing.monthly && !pricing.yearly) return null;

  const savings = premiumYearlySavingsPercent(pricing.monthly, pricing.yearly);

  const plans = (['monthly', 'yearly'] as const).map((key) => {
    const plan = pricing[key];
    if (!plan) return null;
    const isYearly = key === 'yearly';
    return {
      key,
      plan,
      isYearly,
      copy: PLAN_COPY[key],
      highlight: isYearly && savings != null,
    };
  }).filter((entry) => entry != null);

  return (
    <div className={`grid gap-4 ${plans.length > 1 ? 'sm:grid-cols-2' : ''} ${className ?? ''}`}>
      {plans.map(({ key, plan, copy, highlight }) => (
        <div
          key={key}
          className={`relative rounded-2xl border p-5 ${
            highlight
              ? 'border-yellow-400/40 bg-yellow-400/[0.06]'
              : 'border-border bg-card'
          }`}
        >
          {highlight && savings != null && (
            <span className="absolute -top-2.5 right-4 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-yellow-400 text-black rounded-full">
              Save {savings}%
            </span>
          )}
          <div className="flex items-center gap-2 mb-2">
            <Crown className="w-4 h-4 text-yellow-400" />
            <p className="text-sm font-semibold text-foreground">{copy.name}</p>
          </div>
          <p className="text-3xl font-bold text-foreground tracking-tight">
            {formatPremiumAmount(plan.amount, plan.currency)}
          </p>
          <p className="text-xs text-foreground-faint">{formatPremiumPlanPeriod(plan)}</p>
          <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-medium text-green">
            <Check className="w-3 h-3" />
            {pricing.trialDays}-day free trial for new subscribers
          </p>
          <ul className="mt-4 space-y-1.5 list-none">
            {copy.bullets.map((bullet) => (
              <li key={bullet} className="flex items-center gap-2 text-xs text-foreground-muted">
                <Check className="w-3 h-3 text-foreground-faint shrink-0" />
                {bullet}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
