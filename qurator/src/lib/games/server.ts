import 'server-only';

import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { createChallengeForDate, getUtcDate, isGameKey } from './challenges';
import { resolveProfileId } from './auth';
import { GAME_KEYS } from './types';
import { letterLedgerWinDistribution, toPublicChallengeData, type GameKey, type GameOutcome, type GameProfileStats, type PublicChallenge, type StoredChallenge } from './types';

interface ChallengeRow {
  puzzle_date: string;
  game_key: GameKey;
  challenge_id: string;
  public_data: StoredChallenge['data'];
  private_solution: Record<string, unknown>;
}

function fromRow(row: ChallengeRow): StoredChallenge {
  return {
    game: row.game_key,
    challengeId: row.challenge_id,
    date: row.puzzle_date,
    title: row.game_key === 'letter-ledger'
      ? 'Letter Ledger'
      : row.game_key === 'number-trail'
        ? 'Number Trail'
        : 'Riddle Master',
    data: row.public_data,
    solution: row.private_solution,
  };
}

/** How many previous days stay replayable as practice puzzles. */
export const GAME_ARCHIVE_DAYS = 30;

export interface GameArchiveEntry {
  date: string;
  challengeId: string;
  played: boolean;
}

function addUtcDays(date: string, days: number): string {
  const timestamp = Date.parse(`${date}T00:00:00.000Z`);
  return new Date(timestamp + days * 86_400_000).toISOString().slice(0, 10);
}

export function parsePuzzleDate(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10) === value ? value : null;
}

export function isPracticeDate(date: string): boolean {
  return date !== getUtcDate();
}

/** Past dates are replayable while they sit inside the practice window. */
export function isArchivedDate(date: string): boolean {
  const today = getUtcDate();
  return date < today && date >= addUtcDays(today, -GAME_ARCHIVE_DAYS);
}

export function parseChallengeId(value: string): { game: GameKey; date: string } | null {
  const [prefix, game, date] = value.split(':');
  if (prefix !== 'qurator' || !game || !date || !isGameKey(game)) return null;
  const parsed = parsePuzzleDate(date);
  return parsed && parsed === date ? { game, date } : null;
}

async function loadChallenge(game: GameKey, date: string): Promise<StoredChallenge | null> {
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from('qurator_game_daily_challenges')
    .select('puzzle_date, game_key, challenge_id, public_data, private_solution')
    .eq('puzzle_date', date)
    .eq('game_key', game)
    .maybeSingle();
  if (error) throw new Error(`Daily challenge lookup failed: ${error.message}`);
  return data ? fromRow(data as ChallengeRow) : null;
}

export async function getDailyChallenge(game: GameKey): Promise<StoredChallenge> {
  return getChallengeForDate(game, getUtcDate());
}

/** Loads a stored puzzle for a date, generating it deterministically when missing. */
export async function getChallengeForDate(game: GameKey, date: string): Promise<StoredChallenge> {
  const existing = await loadChallenge(game, date);
  if (existing) return existing;

  const generated = createChallengeForDate(game, date);
  const admin = supabaseAdmin();
  const { error } = await admin.from('qurator_game_daily_challenges').upsert(
    {
      puzzle_date: generated.date,
      game_key: generated.game,
      challenge_id: generated.challengeId,
      public_data: generated.data,
      private_solution: generated.solution,
    },
    { onConflict: 'puzzle_date,game_key', ignoreDuplicates: true },
  );
  if (error) throw new Error(`Daily challenge could not be stored: ${error.message}`);

  const persisted = await loadChallenge(game, date);
  if (!persisted) throw new Error('Daily challenge was not available after creation.');
  return persisted;
}

export async function getChallengeById(challengeId: string): Promise<StoredChallenge | null> {
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from('qurator_game_daily_challenges')
    .select('puzzle_date, game_key, challenge_id, public_data, private_solution')
    .eq('challenge_id', challengeId)
    .maybeSingle();
  if (error) throw new Error(`Challenge lookup failed: ${error.message}`);
  if (data) return fromRow(data as ChallengeRow);

  // Practice rounds reference past dates that were never played, so rebuild
  // the deterministic puzzle for archive dates only.
  const parsed = parseChallengeId(challengeId);
  if (!parsed || !isArchivedDate(parsed.date)) return null;
  return getChallengeForDate(parsed.game, parsed.date);
}

export async function getGameArchive(game: GameKey, profileId: string | null): Promise<GameArchiveEntry[]> {
  const today = getUtcDate();
  const dates = Array.from({ length: GAME_ARCHIVE_DAYS }, (_, index) => addUtcDays(today, -(index + 1)));
  const played = profileId ? await getPlayedArchiveDates(profileId, game, dates) : new Set<string>();
  return dates.map((date) => ({
    date,
    challengeId: `qurator:${game}:${date}`,
    played: played.has(date),
  }));
}

async function getPlayedArchiveDates(profileId: string, game: GameKey, dates: string[]): Promise<Set<string>> {
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from('qurator_game_completions')
    .select('puzzle_date')
    .eq('profile_id', profileId)
    .eq('game_key', game)
    .in('puzzle_date', dates);
  if (error) throw new Error(`Game archive lookup failed: ${error.message}`);
  return new Set((data ?? []).map((row) => String(row.puzzle_date)));
}

export function toPublicChallenge(challenge: StoredChallenge): PublicChallenge {
  return {
    game: challenge.game,
    challengeId: challenge.challengeId,
    date: challenge.date,
    title: challenge.title,
    data: toPublicChallengeData(challenge.game, challenge.data),
  };
}

export async function getSignedInProfileId(request?: Pick<NextRequest, 'headers'>): Promise<string | null> {
  return resolveProfileId(
    request?.headers.get('authorization') ?? null,
    async (token) => {
      const supabase = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      const { data, error } = await supabase.auth.getUser(token);
      return error ? null : data.user?.id ?? null;
    },
    async () => {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.getUser();
      return error ? null : data.user?.id ?? null;
    },
  );
}

export async function getProfileGameCompletion(
  profileId: string,
  game: GameKey,
  date: string,
): Promise<null | { outcome: GameOutcome }> {
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from('qurator_game_completions')
    .select('outcome')
    .eq('profile_id', profileId)
    .eq('puzzle_date', date)
    .eq('game_key', game)
    .maybeSingle();
  if (error) throw new Error(`Game completion lookup failed: ${error.message}`);
  return data ? { outcome: data.outcome as GameOutcome } : null;
}

export async function getCompletedGamesToday(profileId: string): Promise<GameKey[]> {
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from('qurator_game_completions')
    .select('game_key')
    .eq('profile_id', profileId)
    .eq('puzzle_date', getUtcDate());
  if (error) throw new Error(`Today's game completions lookup failed: ${error.message}`);
  const completed = new Set((data ?? []).map((row) => row.game_key));
  return GAME_KEYS.filter((game) => completed.has(game));
}

export async function awardGameCompletion(
  profileId: string,
  challenge: StoredChallenge,
  outcome: 'won' | 'lost',
  attempts: number,
): Promise<{ awarded: boolean; stats: GameProfileStats }> {
  const admin = supabaseAdmin();
  const { data, error } = await admin.rpc('qurator_award_game_completion', {
    p_profile_id: profileId,
    p_game_key: challenge.game,
    p_puzzle_date: challenge.date,
    p_outcome: outcome,
    p_attempt_count: outcome === 'won' ? attempts : null,
  });
  if (error) throw new Error(`Game reward could not be recorded: ${error.message}`);

  const result = data as {
    awarded?: boolean;
    totalXp?: number;
    level?: number;
    currentStreak?: number;
    bestStreak?: number;
    totalCompleted?: number;
  } | null;
  if (!result) throw new Error('The game reward response was empty.');

  return {
    awarded: result.awarded === true,
    stats: {
      totalXp: Number(result.totalXp ?? 0),
      level: Number(result.level ?? 1),
      currentStreak: Number(result.currentStreak ?? 0),
      bestStreak: Number(result.bestStreak ?? 0),
      totalCompleted: Number(result.totalCompleted ?? 0),
    },
  };
}

export async function getLetterLedgerWinDistribution(profileId: string): Promise<number[]> {
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from('qurator_game_completions')
    .select('attempt_count')
    .eq('profile_id', profileId)
    .eq('game_key', 'letter-ledger')
    .eq('outcome', 'won');
  if (error) throw new Error(`Letter Ledger history lookup failed: ${error.message}`);
  return letterLedgerWinDistribution((data ?? []).map((row) => row.attempt_count as number | null | undefined));
}

export async function getProfileGameStats(profileId: string): Promise<GameProfileStats> {
  const admin = supabaseAdmin();
  const [profileResult, gameStatsResult] = await Promise.all([
    admin.from('profiles').select('total_xp, level').eq('id', profileId).maybeSingle(),
    admin
      .from('qurator_game_profile_stats')
      .select('current_streak, best_streak, total_completed')
      .eq('profile_id', profileId)
      .maybeSingle(),
  ]);
  if (profileResult.error) throw new Error(`Profile stats lookup failed: ${profileResult.error.message}`);
  if (gameStatsResult.error) throw new Error(`Games stats lookup failed: ${gameStatsResult.error.message}`);

  return {
    totalXp: Number(profileResult.data?.total_xp ?? 0),
    level: Number(profileResult.data?.level ?? 1),
    currentStreak: Number(gameStatsResult.data?.current_streak ?? 0),
    bestStreak: Number(gameStatsResult.data?.best_streak ?? 0),
    totalCompleted: Number(gameStatsResult.data?.total_completed ?? 0),
  };
}
