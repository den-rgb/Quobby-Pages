/**
 * Premium plan pricing shared between server and client code.
 *
 * PREMIUM_PLAN_CONFIG is the price the site advertises. It must match the
 * amounts on the Stripe Price objects referenced by
 * NEXT_PUBLIC_STRIPE_PRICE_MONTHLY / NEXT_PUBLIC_STRIPE_PRICE_YEARLY, because
 * checkout charges the Stripe amount. `premium-pricing-server.ts` logs a server
 * error whenever Stripe disagrees with this config.
 */

export type PremiumInterval = 'day' | 'week' | 'month' | 'year';

export interface PremiumPlanPrice {
  priceId: string;
  /** Amount in the currency's minor unit (e.g. cents for EUR). */
  amount: number;
  /** Lowercase ISO currency code, as returned by Stripe (e.g. "eur"). */
  currency: string;
  interval: PremiumInterval;
  intervalCount: number;
}

export interface PremiumPricing {
  monthly: PremiumPlanPrice | null;
  yearly: PremiumPlanPrice | null;
  trialDays: number;
}

export const PREMIUM_TRIAL_DAYS = 7;

/** Advertised Premium prices: €3.99/month and €39.99/year. */
export const PREMIUM_PLAN_CONFIG = {
  monthly: { amount: 399, currency: 'eur', interval: 'month', intervalCount: 1 },
  yearly: { amount: 3999, currency: 'eur', interval: 'year', intervalCount: 1 },
} satisfies Record<'monthly' | 'yearly', Omit<PremiumPlanPrice, 'priceId'>>;

export const EMPTY_PREMIUM_PRICING: PremiumPricing = {
  monthly: null,
  yearly: null,
  trialDays: PREMIUM_TRIAL_DAYS,
};

// Stripe treats these currencies as having no minor unit.
const ZERO_DECIMAL_CURRENCIES = new Set([
  'bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg',
  'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf',
]);

function minorUnitDivisor(currency: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toLowerCase()) ? 1 : 100;
}

/** Price value in major units, e.g. 499 EUR -> 4.99 (used for structured data). */
export function premiumAmountValue(amount: number, currency: string): number {
  return amount / minorUnitDivisor(currency);
}

export function formatPremiumAmount(amount: number, currency: string): string {
  const divisor = minorUnitDivisor(currency);
  const hasFraction = divisor === 100 && amount % 100 !== 0;
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount / divisor);
}

const INTERVAL_UNIT_LABEL: Record<PremiumInterval, string> = {
  day: 'day',
  week: 'wk',
  month: 'mo',
  year: 'yr',
};

/** "€4.99/mo", "€39.99/yr", "€0.99/3 mo". */
export function formatPremiumPlanPrice(plan: PremiumPlanPrice): string {
  const price = formatPremiumAmount(plan.amount, plan.currency);
  const unit = INTERVAL_UNIT_LABEL[plan.interval];
  const count = plan.intervalCount > 1 ? `${plan.intervalCount} ` : '';
  return `${price}/${count}${unit}`;
}

/** "per month", "per year", "every 3 months". */
export function formatPremiumPlanPeriod(plan: PremiumPlanPrice): string {
  const { interval, intervalCount } = plan;
  if (intervalCount > 1) {
    return `every ${intervalCount} ${interval}s`;
  }
  return `per ${interval}`;
}

/** Percentage saved by paying yearly instead of monthly, or null when unknown/not cheaper. */
export function premiumYearlySavingsPercent(
  monthly: PremiumPlanPrice | null,
  yearly: PremiumPlanPrice | null,
): number | null {
  if (!monthly || !yearly || monthly.amount <= 0) return null;
  if (monthly.currency.toLowerCase() !== yearly.currency.toLowerCase()) return null;
  const monthlyTotal = monthly.amount * 12;
  if (yearly.amount >= monthlyTotal) return null;
  return Math.round((1 - yearly.amount / monthlyTotal) * 100);
}

/** "€4.99/month or €39.99/year (save 33%)" — used in copy, metadata and llms.txt. */
export function premiumPricingSummary(pricing: PremiumPricing): string | null {
  const parts: string[] = [];
  if (pricing.monthly) {
    parts.push(`${formatPremiumAmount(pricing.monthly.amount, pricing.monthly.currency)}/month`);
  }
  if (pricing.yearly) {
    const savings = premiumYearlySavingsPercent(pricing.monthly, pricing.yearly);
    parts.push(
      `${formatPremiumAmount(pricing.yearly.amount, pricing.yearly.currency)}/year${savings ? ` (save ${savings}%)` : ''}`,
    );
  }
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  return `${parts[0]} or ${parts[1]}`;
}
