import { getPremiumPricing } from '@/lib/premium-pricing-server';
import { NextResponse } from 'next/server';

export const revalidate = 3600;

export async function GET() {
  const pricing = await getPremiumPricing();
  return NextResponse.json(pricing, {
    headers: {
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
