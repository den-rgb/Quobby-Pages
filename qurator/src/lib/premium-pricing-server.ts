import {
  PREMIUM_PLAN_CONFIG,
  PREMIUM_TRIAL_DAYS,
  type PremiumPlanPrice,
  type PremiumPricing,
} from '@/lib/premium-pricing';
import { getStripe } from '@/lib/stripe';

const VERIFY_TTL_MS = 10 * 60 * 1000;

let lastVerifiedAt = 0;
let verifying: Promise<void> | null = null;

function buildPlan(
  priceId: string | undefined,
  config: Omit<PremiumPlanPrice, 'priceId'>,
): PremiumPlanPrice {
  return { priceId: priceId ?? '', ...config };
}

async function verifyAgainstStripe(pricing: PremiumPricing): Promise<void> {
  if (!process.env.STRIPE_SECRET_KEY) return;

  const stripe = getStripe();
  const plans = [
    ['monthly', pricing.monthly],
    ['yearly', pricing.yearly],
  ] as const;

  await Promise.all(
    plans.map(async ([key, plan]) => {
      if (!plan?.priceId) return;
      try {
        const price = await stripe.prices.retrieve(plan.priceId);
        const sameAmount = price.unit_amount === plan.amount;
        const sameCurrency = price.currency.toLowerCase() === plan.currency.toLowerCase();
        if (!price.active) {
          console.error(`Premium ${key} Stripe price ${plan.priceId} is inactive — checkout will fail.`);
        } else if (!sameAmount || !sameCurrency) {
          console.error(
            `Premium ${key} price mismatch: the site advertises ${plan.amount} ${plan.currency} ` +
              `but Stripe price ${plan.priceId} is ${price.unit_amount} ${price.currency}. Update the Stripe price.`,
          );
        }
      } catch (error) {
        console.error(`Could not verify Premium ${key} Stripe price ${plan.priceId}:`, error);
      }
    }),
  );
}

function verifyInBackground(pricing: PremiumPricing) {
  if (verifying || Date.now() - lastVerifiedAt < VERIFY_TTL_MS) return;
  verifying = verifyAgainstStripe(pricing)
    .catch(() => {})
    .finally(() => {
      verifying = null;
      lastVerifiedAt = Date.now();
    });
}

/**
 * Public Premium pricing. The advertised amounts come from PREMIUM_PLAN_CONFIG
 * (€3.99/month, €39.99/year) and the Stripe price IDs come from the env vars
 * used by checkout, so the site can show a price before anyone signs in.
 */
export async function getPremiumPricing(): Promise<PremiumPricing> {
  const pricing: PremiumPricing = {
    monthly: buildPlan(process.env.NEXT_PUBLIC_STRIPE_PRICE_MONTHLY, PREMIUM_PLAN_CONFIG.monthly),
    yearly: buildPlan(process.env.NEXT_PUBLIC_STRIPE_PRICE_YEARLY, PREMIUM_PLAN_CONFIG.yearly),
    trialDays: PREMIUM_TRIAL_DAYS,
  };

  verifyInBackground(pricing);
  return pricing;
}
