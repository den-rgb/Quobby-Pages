import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-expect-error Node's strip-types test runner needs the explicit .ts extension.
import { formatPremiumAmount, premiumAmountValue, formatPremiumPlanPeriod, formatPremiumPlanPrice, premiumPricingSummary, premiumYearlySavingsPercent, PREMIUM_PLAN_CONFIG } from './premium-pricing.ts';

const monthly = { priceId: 'price_m', amount: 499, currency: 'eur', interval: 'month', intervalCount: 1 } as const;
const yearly = { priceId: 'price_y', amount: 3999, currency: 'eur', interval: 'year', intervalCount: 1 } as const;

test('formats EUR amounts with and without cents', () => {
  assert.equal(formatPremiumAmount(499, 'eur'), '€4.99');
  assert.equal(formatPremiumAmount(500, 'eur'), '€5');
});

test('handles zero-decimal currencies and structured-data values', () => {
  assert.equal(formatPremiumAmount(500, 'jpy'), 'JP¥500');
  assert.equal(premiumAmountValue(3999, 'eur'), 39.99);
  assert.equal(premiumAmountValue(500, 'jpy'), 500);
});

test('formats per-period plan prices', () => {
  assert.equal(formatPremiumPlanPrice(monthly), '€4.99/mo');
  assert.equal(formatPremiumPlanPrice(yearly), '€39.99/yr');
  assert.equal(
    formatPremiumPlanPrice({ priceId: 'p', amount: 999, currency: 'eur', interval: 'month', intervalCount: 3 }),
    '€9.99/3 mo',
  );
  assert.equal(formatPremiumPlanPeriod(yearly), 'per year');
});

test('computes yearly savings only when yearly is cheaper', () => {
  assert.equal(premiumYearlySavingsPercent(monthly, yearly), 33);
  assert.equal(premiumYearlySavingsPercent(monthly, { ...yearly, amount: 499 * 12 }), null);
  assert.equal(premiumYearlySavingsPercent(null, yearly), null);
});

test('advertises €3.99/month and €39.99/year', () => {
  assert.equal(formatPremiumAmount(PREMIUM_PLAN_CONFIG.monthly.amount, PREMIUM_PLAN_CONFIG.monthly.currency), '€3.99');
  assert.equal(formatPremiumAmount(PREMIUM_PLAN_CONFIG.yearly.amount, PREMIUM_PLAN_CONFIG.yearly.currency), '€39.99');
  assert.equal(
    premiumPricingSummary({
      monthly: { priceId: 'm', ...PREMIUM_PLAN_CONFIG.monthly },
      yearly: { priceId: 'y', ...PREMIUM_PLAN_CONFIG.yearly },
      trialDays: 7,
    }),
    '€3.99/month or €39.99/year (save 16%)',
  );
});

test('summarises both plans for public copy', () => {
  assert.equal(
    premiumPricingSummary({ monthly, yearly, trialDays: 7 }),
    '€4.99/month or €39.99/year (save 33%)',
  );
  assert.equal(premiumPricingSummary({ monthly, yearly: null, trialDays: 7 }), '€4.99/month');
  assert.equal(premiumPricingSummary({ monthly: null, yearly: null, trialDays: 7 }), null);
});
