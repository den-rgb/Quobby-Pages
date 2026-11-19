import { NextRequest, NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { isGameKey } from '@/lib/games/challenges';
import {
  getChallengeForDate,
  getDailyChallenge,
  getProfileGameCompletion,
  getSignedInProfileId,
  isArchivedDate,
  parsePuzzleDate,
  toPublicChallenge,
} from '@/lib/games/server';
import type { DailyGameResponse } from '@/lib/games/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, { maxRequests: 30, windowMs: 60_000 });
  if (limited) return limited;

  const game = request.nextUrl.searchParams.get('game') ?? '';
  if (!isGameKey(game)) return NextResponse.json({ error: 'Unknown game mode.' }, { status: 400 });

  const rawDate = request.nextUrl.searchParams.get('date');
  let practiceDate: string | null = null;
  if (rawDate !== null) {
    practiceDate = parsePuzzleDate(rawDate);
    if (!practiceDate || !isArchivedDate(practiceDate)) {
      return NextResponse.json({ error: 'That practice date is not available.' }, { status: 400 });
    }
  }

  try {
    const challenge = practiceDate
      ? await getChallengeForDate(game, practiceDate)
      : await getDailyChallenge(game);
    // Practice rounds replay a past puzzle for fun, so they never report or
    // block on the profile's completion for that date.
    const profileId = practiceDate ? null : await getSignedInProfileId(request);
    const profileCompletion = profileId
      ? await getProfileGameCompletion(profileId, game, challenge.date)
      : null;
    return NextResponse.json({ ...toPublicChallenge(challenge), profileCompletion } satisfies DailyGameResponse, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Daily game challenge failed:', error instanceof Error ? error.message : 'unknown');
    return NextResponse.json(
      { error: 'Today’s challenge is temporarily unavailable. Please retry shortly.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
