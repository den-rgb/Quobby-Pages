'use client';

import { PremiumUpsell } from '@/components/premium-upsell';
import { useAuth } from '@/lib/auth';
import { Crown } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

interface Props {
  label?: string;
  className?: string;
  feature?: string;
}

const DEFAULT_CLASS =
  'inline-flex items-center justify-center gap-2.5 px-7 py-3.5 bg-yellow-400 text-black font-semibold rounded-[14px] transition-all hover:bg-yellow-300 hover:-translate-y-0.5 hover:shadow-[0_8px_30px_rgba(255,214,10,0.2)]';

/** Subscribe CTA that works before sign-in: it advertises the price, then hands off to checkout. */
export function PremiumCta({ label, className, feature }: Props) {
  const { user, isPremium, loading, signIn } = useAuth();
  const [showUpsell, setShowUpsell] = useState(false);

  if (isPremium) {
    return (
      <Link href="/profile" className={className ?? DEFAULT_CLASS}>
        <Crown className="w-5 h-5" />
        Manage Premium
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={loading}
        onClick={() => {
          if (user) setShowUpsell(true);
          else void signIn('google');
        }}
        className={`${className ?? DEFAULT_CLASS} cursor-pointer disabled:opacity-60 disabled:cursor-default`}
      >
        <Crown className="w-5 h-5" />
        {user ? (label ?? 'Start 7-day free trial') : 'Sign in to start free trial'}
      </button>
      {showUpsell && (
        <PremiumUpsell feature={feature} onClose={() => setShowUpsell(false)} />
      )}
    </>
  );
}
