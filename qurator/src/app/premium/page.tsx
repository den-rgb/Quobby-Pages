import { PremiumCta } from '@/components/premium-cta';
import { PremiumPricingTiers } from '@/components/premium-pricing-tiers';
import { PREMIUM_FEATURES } from '@/lib/premium';
import {
  premiumAmountValue,
  premiumPricingSummary,
  premiumYearlySavingsPercent,
  type PremiumPricing,
} from '@/lib/premium-pricing';
import { getPremiumPricing } from '@/lib/premium-pricing-server';
import { CheckCircle2, Crown, HelpCircle, Sparkles } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

const PAGE_URL = 'https://qurator.quobby.com/premium';

// Prices come from Stripe, so re-render hourly instead of pinning them at deploy time.
export const revalidate = 3600;

function groupedFeatures() {
  const map = new Map<string, typeof PREMIUM_FEATURES[number][]>();
  for (const f of PREMIUM_FEATURES) {
    const list = map.get(f.category) ?? [];
    list.push(f);
    map.set(f.category, list);
  }
  return Array.from(map.entries());
}

function buildFaqs(pricing: PremiumPricing) {
  const summary = premiumPricingSummary(pricing);
  return [
    {
      question: 'How much does Quobby Premium cost?',
      answer: summary
        ? `Quobby Premium is ${summary}. New subscribers get a 7-day free trial, and you can cancel anytime. Prices are shown for subscribing on qurator.quobby.com; the Quobby iOS and Android apps show their own local price before purchase.`
        : 'Quobby Premium is a paid subscription. The current price is shown on the checkout page before you confirm, and new subscribers get a 7-day free trial. You can cancel anytime.',
    },
    {
      question: 'Is there a free trial for Quobby Premium?',
      answer:
        'Yes. New subscribers get a 7-day free trial. You are not charged until the trial ends, and you can cancel at any time from your profile before then.',
    },
    {
      question: 'What is included in Quobby Premium?',
      answer:
        'Premium unlocks larger video uploads (up to 1 GB), video splitting, tutorial analytics and up to 35% off paid Qurator tutorials, plus Quobby app extras: unlimited decks and cards, unlimited notes, unlimited mind maps, unlimited document scans, cloud sync, Classroom (create and join classrooms on the app and the web), AI vocabulary and AI document flashcards, profile customisation, streak saves, and priority customer support.',
    },
    {
      question: 'Does one Premium subscription cover Qurator and the Quobby app?',
      answer:
        'Yes. Quobby Premium is a single subscription across the Quobby app and Qurator, so the same account unlocks Premium features on both.',
    },
    {
      question: 'Can I cancel my Premium subscription?',
      answer:
        'Yes. You can cancel anytime from your Qurator profile. You keep Premium access until the end of the period you have already paid for.',
    },
    {
      question: 'Do Premium members get a discount on paid tutorials?',
      answer:
        'Paying Premium members get 5-35% off paid Qurator tutorials, growing with account age. Trial members are not included in the tutorial discount. T&C apply.',
    },
  ];
}

export async function generateMetadata(): Promise<Metadata> {
  const pricing = await getPremiumPricing();
  const summary = premiumPricingSummary(pricing);
  const description = summary
    ? `Quobby Premium is ${summary}. Unlock larger uploads, video splitting, tutorial analytics, up to 35% off paid tutorials, and Quobby app extras. 7-day free trial for new subscribers.`
    : 'Quobby Premium unlocks larger uploads, video splitting, tutorial analytics, up to 35% off paid tutorials, and Quobby app extras. 7-day free trial for new subscribers.';

  return {
    title: 'Quobby Premium Pricing & Features',
    description,
    alternates: { canonical: PAGE_URL },
    openGraph: {
      title: 'Quobby Premium Pricing & Features',
      description,
      url: PAGE_URL,
      siteName: 'Qurator',
      images: [{ url: '/app-icon.png', width: 512, height: 512, alt: 'Quobby Premium' }],
      type: 'website',
    },
  };
}

export default async function PremiumPage() {
  const pricing = await getPremiumPricing();
  const faqs = buildFaqs(pricing);
  const savings = premiumYearlySavingsPercent(pricing.monthly, pricing.yearly);
  const categories = groupedFeatures();

  const offers = [pricing.monthly, pricing.yearly]
    .filter((plan): plan is NonNullable<typeof plan> => plan != null)
    .map((plan) => ({
      '@type': 'Offer',
      url: PAGE_URL,
      price: premiumAmountValue(plan.amount, plan.currency),
      priceCurrency: plan.currency.toUpperCase(),
      availability: 'https://schema.org/InStock',
      category: 'subscription',
    }));

  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: 'Quobby Premium',
    description:
      'Quobby Premium subscription: larger video uploads, video splitting, tutorial analytics, up to 35% off paid Qurator tutorials, and Quobby app extras.',
    brand: { '@type': 'Brand', name: 'Quobby' },
    url: PAGE_URL,
    ...(offers.length > 0 ? { offers } : {}),
  };

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };

  return (
    <>
      <section className="px-6 pt-24 pb-12 text-center relative">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-[radial-gradient(ellipse,rgba(255,214,10,0.07),transparent_70%)] pointer-events-none -z-10" />
        <div className="max-w-[820px] mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-yellow-500/10 border border-yellow-500/20 rounded-full text-sm text-yellow-400 font-medium mb-6">
            <Crown className="w-4 h-4" />
            Quobby Premium
          </div>
          <h1 className="text-[clamp(2.25rem,5vw,3.25rem)] font-extrabold text-foreground leading-[1.15] tracking-tight mb-5">
            One subscription.
            <br />
            <span className="bg-gradient-to-r from-yellow-400 to-green bg-clip-text text-transparent">
              More to learn with.
            </span>
          </h1>
          <p className="text-[clamp(1.05rem,2vw,1.2rem)] text-foreground-muted max-w-[620px] mx-auto leading-relaxed">
            Premium powers up Qurator and the Quobby app: bigger video uploads, video
            splitting, tutorial analytics, up to 35% off paid tutorials, plus
            unlimited decks, notes, mind maps and document scans, Classroom,
            and priority support.
          </p>
        </div>
      </section>

      <section className="px-6 pb-12" id="pricing">
        <div className="max-w-[720px] mx-auto">
          {pricing.monthly || pricing.yearly ? (
            <>
              <PremiumPricingTiers pricing={pricing} />
              <p className="text-center text-xs text-foreground-faint mt-4">
                {pricing.trialDays}-day free trial for new subscribers. Cancel anytime before it ends and you
                won&apos;t be charged.
                {savings != null && ` Yearly billing saves ${savings}%.`}
              </p>
              <p className="text-center text-[11px] text-foreground-faint mt-2 max-w-[560px] mx-auto leading-relaxed">
                Prices shown are for subscribing on qurator.quobby.com. The Quobby iOS and
                Android apps show their own local price before purchase.
              </p>
            </>
          ) : (
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <Crown className="w-8 h-8 text-yellow-400 mx-auto mb-3" />
              <h2 className="text-lg font-semibold text-foreground mb-2">Quobby Premium</h2>
              <p className="text-sm text-foreground-muted">
                The current price is always shown on the checkout page before you confirm.
                New subscribers get a {pricing.trialDays}-day free trial.
              </p>
            </div>
          )}

          <div className="flex justify-center mt-8">
            <PremiumCta label="Start 7-day free trial" />
          </div>
        </div>
      </section>

      <section className="px-6 py-16" id="features">
        <div className="max-w-[900px] mx-auto">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-white/[0.04] border border-border rounded-full text-sm text-foreground-muted font-medium mb-5">
              <Sparkles className="w-4 h-4" />
              What you get
            </div>
            <h2 className="text-[clamp(1.5rem,3.5vw,2rem)] font-bold text-foreground tracking-tight">
              Every Premium benefit
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {categories.map(([category, features]) => (
              <div key={category} className="bg-card border border-border rounded-2xl p-6">
                <p className="text-[10px] font-semibold text-foreground-faint uppercase tracking-wider mb-3">
                  {category}
                </p>
                <div className="space-y-3">
                  {features.map((f) => (
                    <div key={f.title} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-foreground">{f.title}</p>
                        <p className="text-xs text-foreground-faint leading-relaxed">{f.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <p className="text-center text-xs text-foreground-faint mt-6">
            The 35% tutorial discount applies to paying Premium members and grows with account
            age. <Link href="/tutorials" className="underline hover:text-foreground transition-colors">Browse tutorials</Link>.
          </p>
        </div>
      </section>

      <section className="px-6 py-16" id="premium-faq">
        <div className="max-w-[700px] mx-auto">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-white/[0.04] border border-border rounded-full text-sm text-foreground-muted font-medium mb-5">
              <HelpCircle className="w-4 h-4" />
              Premium questions
            </div>
            <h2 className="text-[clamp(1.5rem,3.5vw,2rem)] font-bold text-foreground tracking-tight">
              Pricing &amp; billing FAQs
            </h2>
          </div>
          <div className="space-y-3">
            {faqs.map((f) => (
              <details
                key={f.question}
                className="group bg-card border border-border rounded-2xl transition-all hover:bg-card-hover hover:border-accent/10 overflow-hidden"
              >
                <summary className="flex items-center gap-4 px-6 py-5 list-none [&::-webkit-details-marker]:hidden cursor-pointer">
                  <h3 className="text-base font-semibold text-foreground flex-1 text-left">
                    {f.question}
                  </h3>
                  <span className="text-foreground-faint group-open:rotate-180 transition-transform shrink-0">
                    &#9662;
                  </span>
                </summary>
                <div className="px-6 pb-5 pt-0">
                  <p className="text-sm text-foreground-muted leading-relaxed">{f.answer}</p>
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="px-6 pb-20">
        <div className="max-w-[1100px] mx-auto text-center p-12 md:p-16 bg-gradient-to-br from-yellow-500/[0.06] to-accent/[0.05] border border-yellow-500/[0.12] rounded-3xl relative overflow-hidden">
          <div className="absolute -top-1/2 right-[-20%] w-[400px] h-[400px] bg-[radial-gradient(ellipse_at_center,rgba(255,214,10,0.05),transparent_70%)] pointer-events-none" />
          <h2 className="text-[clamp(1.5rem,3vw,2rem)] font-bold text-foreground mb-3 relative">
            Try Quobby Premium free for {pricing.trialDays} days
          </h2>
          <p className="text-lg text-foreground-muted mb-8 relative">
            {premiumPricingSummary(pricing)
              ? `Then ${premiumPricingSummary(pricing)}. Cancel anytime.`
              : 'Cancel anytime. The current price is confirmed before you pay.'}
          </p>
          <div className="flex justify-center">
            <PremiumCta label="Start 7-day free trial" />
          </div>
        </div>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
    </>
  );
}
