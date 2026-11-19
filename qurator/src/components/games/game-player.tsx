'use client';

import { LetterLedger } from '@/components/games/letter-ledger';
import { GameResult } from '@/components/games/game-result';
import { NumberTrail } from '@/components/games/number-trail';
import { RiddleMaster } from '@/components/games/riddle-master';
import { useAuth } from '@/lib/auth';
import { createClient } from '@/lib/supabase/client';
import {
  claimGuestRound,
  getLocalRoundEntryForProfile,
  localRoundStorageKey,
  pendingRoundEntriesForProfile,
  type LocalGameRound,
} from '@/lib/games/local-rounds';
import type {
  DailyGameResponse,
  GameArchiveEntry,
  GameArchiveResponse,
  GameKey,
  GuessFeedback,
  LetterMark,
  NumberChallengeData,
  NumberFeedback,
  RoundResult,
  RiddleChallengeData,
  RiddleFeedback,
  WordChallengeData,
  WordFeedback,
} from '@/lib/games/types';
import { track } from '@vercel/analytics';
import { ArrowLeft, Loader2, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'qurator-games:rounds:v1';

type LocalRound = LocalGameRound;

interface ActiveResponse {
  ended: false;
  feedback: GuessFeedback;
  guessesRemaining: number | null;
  error?: string;
  code?: string;
}

type RoundResponse = ActiveResponse | (RoundResult & { ended: true; error?: string; code?: string });

function readRounds(): Record<string, LocalRound> {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, LocalRound>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    // Ownerless records predate profile scoping. Keep them distinguishable
    // from explicit guest rounds and never claim them for a signed-in profile.
    return parsed;
  } catch {
    return {};
  }
}

function writeRound(round: LocalRound): void {
  try {
    const rounds = readRounds();
    if (round.ownerProfileId === undefined) {
      // Migrate an ambiguous ownerless record without turning it into a guest
      // record that a later signed-in profile could claim.
      for (const [key, saved] of Object.entries(rounds)) {
        if (key === round.challengeId && saved.challengeId === round.challengeId && saved.ownerProfileId === undefined) {
          delete rounds[key];
        }
      }
    }
    rounds[localRoundStorageKey(round)] = round;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rounds));
  } catch {
    // The current round can still finish in memory if browser storage is unavailable.
  }
}

function titleFor(game: GameKey): string {
  if (game === 'letter-ledger') return 'Letter Ledger';
  if (game === 'number-trail') return 'Number Trail';
  return 'Riddle Master';
}

export function GamePlayer({ game }: { game: GameKey }) {
  const { user, loading: authLoading } = useAuth();
  const [practiceDate, setPracticeDate] = useState<string | null>(null);
  const [archive, setArchive] = useState<GameArchiveEntry[] | null>(null);
  const archiveLoading = archive === null;
  const [challengeAttempt, setChallengeAttempt] = useState(0);
  const requestKey = `${game}:${user?.id ?? 'guest'}:${practiceDate ?? 'daily'}:${challengeAttempt}`;
  const practiceRef = useRef<string | null>(practiceDate);
  useLayoutEffect(() => { practiceRef.current = practiceDate; }, [practiceDate]);
  const [challengeEntry, setChallengeEntry] = useState<{ requestKey: string; data: DailyGameResponse } | null>(null);
  const challenge = challengeEntry?.requestKey === requestKey ? challengeEntry.data : null;
  const [round, setRound] = useState<LocalRound | null>(null);
  const [feedback, setFeedback] = useState<GuessFeedback>([]);
  const [result, setResult] = useState<RoundResult | null>(null);
  const [loadedRequestKey, setLoadedRequestKey] = useState<string | null>(null);
  const loading = authLoading || loadedRequestKey !== requestKey;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingRequest, setPendingRequest] = useState<LocalRound | null>(null);
  const pendingRollbacks = useRef(new Map<string, LocalRound>());
  const autoRetryAttempt = useRef(0);
  const hydratedChallenge = useRef<string | null>(null);
  const claimedUser = useRef<string | null>(null);
  const activeRequestKey = useRef(requestKey);
  const activeProfileId = useRef(user?.id ?? null);
  const requestGenerations = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    activeRequestKey.current = requestKey;
    activeProfileId.current = user?.id ?? null;
    return () => {
      if (activeRequestKey.current === requestKey) activeRequestKey.current = '';
    };
  }, [requestKey, user?.id]);

  useEffect(() => {
    let active = true;
    if (authLoading) return () => { active = false; };

    const dateQuery = practiceDate ? `&date=${encodeURIComponent(practiceDate)}` : '';
    fetch(`/api/games/daily?game=${encodeURIComponent(game)}${dateQuery}`, { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? 'Today’s challenge could not be loaded.');
        return data as DailyGameResponse;
      })
      .then((data) => {
        if (active) {
          hydratedChallenge.current = null;
          claimedUser.current = null;
          setRound(practiceDate ? {
            game,
            challengeId: data.challengeId,
            date: data.date,
            guesses: [],
            giveUp: false,
            ownerProfileId: activeProfileId.current,
          } : null);
          setFeedback([]);
          setResult(null);
          setBusy(false);
          setPendingRequest(null);
          setError(null);
          track('game_opened', { game });
          setChallengeEntry({ requestKey, data });
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Today’s challenge could not be loaded.');
      })
      .finally(() => {
        if (active) setLoadedRequestKey(requestKey);
      });
    return () => { active = false; };
  }, [authLoading, game, practiceDate, requestKey]);

  useEffect(() => {
    if (game !== 'letter-ledger') return;
    let active = true;
    fetch(`/api/games/archive?game=${encodeURIComponent(game)}`, { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? 'Past puzzles could not be loaded.');
        return data as GameArchiveResponse;
      })
      .then((data) => {
        if (active) setArchive(data.entries ?? []);
      })
      .catch(() => {
        if (active) setArchive([]);
      });
    return () => { active = false; };
  }, [game]);

  const persistRound = useCallback((record: LocalRound) => {
    if (practiceRef.current) return;
    writeRound(record);
  }, []);

  const sendRound = useCallback(async (record: LocalRound, rollback: LocalRound | null = null): Promise<boolean> => {
    const requestKeyAtStart = activeRequestKey.current;
    const profileId = activeProfileId.current;
    const isPracticeRequest = practiceRef.current !== null;
    let requestRecord = record;
    let requestRollback = rollback;
    if (requestRecord.ownerProfileId === undefined && profileId) return false;
    if (requestRecord.ownerProfileId !== undefined && requestRecord.ownerProfileId !== null && requestRecord.ownerProfileId !== profileId) return false;
    if (requestRecord.ownerProfileId === null && profileId) {
      requestRecord = claimGuestRound(requestRecord, profileId);
      persistRound(requestRecord);
      if (requestRollback && requestRollback.ownerProfileId === null) {
        requestRollback = claimGuestRound(requestRollback, profileId);
      }
    }

    const recordKey = localRoundStorageKey(requestRecord);
    const generation = (requestGenerations.current.get(recordKey) ?? 0) + 1;
    requestGenerations.current.set(recordKey, generation);
    const isCurrentRequest = () =>
      activeRequestKey.current === requestKeyAtStart &&
      requestGenerations.current.get(recordKey) === generation;

    setBusy(true);
    setError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (profileId) {
        const { data: { session } } = await createClient().auth.getSession();
        if (session?.user.id !== profileId || activeRequestKey.current !== requestKeyAtStart) return false;
        headers.Authorization = `Bearer ${session.access_token}`;
      }
      const response = await fetch('/api/games/round', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          game: requestRecord.game,
          challengeId: requestRecord.challengeId,
          guesses: requestRecord.guesses,
          giveUp: requestRecord.giveUp,
        }),
      });
      const data = await response.json() as RoundResponse;
      if (!isCurrentRequest()) return false;
      if (!response.ok) {
        const message = data.error ?? 'Your guess could not be checked.';
        setError(message);
        const retryableStatus = [401, 408, 425, 429].includes(response.status);
        if (response.status < 500 && !retryableStatus) {
          const rejectedRollback = requestRollback ?? pendingRollbacks.current.get(recordKey) ??
            (data.code === 'invalid_word' && requestRecord.guesses.length > 0
              ? { ...requestRecord, guesses: requestRecord.guesses.slice(0, -1), giveUp: false, result: undefined }
              : null);
          if (data.code === 'invalid_word') {
            if (requestRecord.result) setFeedback(requestRecord.result.feedback.slice(0, -1));
            setResult(null);
          }
          setPendingRequest(null);
          pendingRollbacks.current.delete(recordKey);
          autoRetryAttempt.current = 0;
          if (rejectedRollback) {
            persistRound(rejectedRollback);
            setRound(rejectedRollback);
          }
          return false;
        }
        if (isPracticeRequest) {
          // Practice rounds stay in memory, so an unconfirmed guess is dropped
          // instead of being queued for an automatic retry.
          const rollbackRecord = requestRollback ?? pendingRollbacks.current.get(recordKey) ?? null;
          pendingRollbacks.current.delete(recordKey);
          setPendingRequest(null);
          if (rollbackRecord) setRound(rollbackRecord);
          return false;
        }
        if (requestRollback) pendingRollbacks.current.set(recordKey, requestRollback);
        persistRound(requestRecord);
        setRound(requestRecord);
        setPendingRequest(requestRecord);
        return true;
      }

      setPendingRequest(null);
      pendingRollbacks.current.delete(recordKey);
      if (!data.ended || !data.rewardPending) autoRetryAttempt.current = 0;
      if (data.ended) {
        if (!requestRecord.result) {
          track('game_finished', { game: requestRecord.game, outcome: data.outcome });
        }
        const saved = { ...requestRecord, result: data as RoundResult };
        persistRound(saved);
        setRound(saved);
        setFeedback(data.feedback);
        setResult(data as RoundResult);
      } else {
        const saved = { ...requestRecord, result: undefined };
        persistRound(saved);
        setRound(saved);
        setFeedback(data.feedback);
        setResult(null);
      }
      return true;
    } catch {
      if (!isCurrentRequest()) return false;
      setError('Could not reach Qurator.');
      if (isPracticeRequest) {
        pendingRollbacks.current.delete(recordKey);
        setPendingRequest(null);
        if (requestRollback) setRound(requestRollback);
        return false;
      }
      if (requestRollback) pendingRollbacks.current.set(recordKey, requestRollback);
      persistRound(requestRecord);
      setRound(requestRecord);
      setPendingRequest(requestRecord);
      return true;
    } finally {
      if (isCurrentRequest()) setBusy(false);
    }
  }, [persistRound]);

  useEffect(() => {
    if (busy || practiceDate) return;
    const retryRound = pendingRequest ?? (
      result && user && (result.rewardPending || result.claimable) ? round : null
    );
    if (!retryRound) {
      autoRetryAttempt.current = 0;
      return;
    }
    const retryKey = localRoundStorageKey(retryRound);
    const rollback = pendingRollbacks.current.get(retryKey) ?? null;
    const delayMs = Math.min(1_000 * (2 ** Math.min(autoRetryAttempt.current, 6)), 60_000);
    const timer = window.setTimeout(() => {
      autoRetryAttempt.current += 1;
      void sendRound(retryRound, rollback);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [busy, pendingRequest, practiceDate, result, round, sendRound, user]);

  useEffect(() => {
    if (!challenge || challenge.profileCompletion || authLoading || practiceDate) return;
    const profileId = user?.id ?? null;
    const hydrationKey = `${challenge.challengeId}:${profileId ?? 'guest'}`;
    if (hydratedChallenge.current === hydrationKey) return;
    hydratedChallenge.current = hydrationKey;

    const entry = getLocalRoundEntryForProfile(readRounds(), challenge.challengeId, profileId);
    let saved: LocalRound;
    if (entry) {
      saved = entry.round;
      if (profileId && saved.ownerProfileId === null) {
        saved = claimGuestRound(saved, profileId);
        writeRound(saved);
        try {
          const rounds = readRounds();
          delete rounds[entry.key];
          rounds[localRoundStorageKey(saved)] = saved;
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rounds));
        } catch {
          // The claimed transcript stays in memory and can still be retried.
        }
      }
    } else {
      saved = {
        game,
        challengeId: challenge.challengeId,
        date: challenge.date,
        guesses: [],
        giveUp: false,
        ownerProfileId: profileId,
      };
    }

    setRound(saved);
    setFeedback(saved.result?.feedback ?? []);
    setResult(saved.result ?? null);
    if (saved.guesses.length > 0 || saved.giveUp) {
      const restoreTimer = window.setTimeout(() => void sendRound(saved), 0);
      return () => {
        window.clearTimeout(restoreTimer);
        if (hydratedChallenge.current === hydrationKey) hydratedChallenge.current = null;
      };
    }
  }, [authLoading, challenge, game, practiceDate, sendRound, user]);

  const claimOtherPendingRounds = useCallback(async (skipChallengeId: string, profileId: string) => {
    const requestKeyAtStart = requestKey;
    const pending = pendingRoundEntriesForProfile(readRounds(), profileId);

    for (const entry of pending) {
      if (activeRequestKey.current !== requestKeyAtStart) return;
      if (entry.round.challengeId === skipChallengeId) continue;
      let candidate = entry.round;
      if (candidate.ownerProfileId === null) {
        candidate = claimGuestRound(candidate, profileId);
        try {
          const rounds = readRounds();
          delete rounds[entry.key];
          rounds[localRoundStorageKey(candidate)] = candidate;
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rounds));
        } catch {
          // The request still uses this profile-bound snapshot.
        }
      }
      if (candidate.ownerProfileId !== profileId) continue;

      let retryDelayMs = 1_000;
      while (activeRequestKey.current === requestKeyAtStart) {
        try {
          const { data: { session } } = await createClient().auth.getSession();
          if (session?.user.id !== profileId || activeRequestKey.current !== requestKeyAtStart) return;
          const response = await fetch('/api/games/round', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: "Bearer " + session.access_token,
            },
            body: JSON.stringify({
              game: candidate.game,
              challengeId: candidate.challengeId,
              guesses: candidate.guesses,
              giveUp: candidate.giveUp,
            }),
          });
          const data = await response.json() as RoundResponse;
          if (activeRequestKey.current !== requestKeyAtStart) return;
          if (!response.ok) {
            if (data.code === 'invalid_word' && candidate.guesses.length > 0) {
              writeRound({
                ...candidate,
                guesses: candidate.guesses.slice(0, -1),
                giveUp: false,
                result: undefined,
              });
              break;
            }
            if (response.status < 500 && ![401, 408, 425, 429].includes(response.status)) break;
          } else {
            candidate = data.ended
              ? { ...candidate, result: data as RoundResult }
              : { ...candidate, result: undefined };
            writeRound(candidate);
            if (!data.ended || (!data.claimable && !data.rewardPending)) break;
          }
        } catch {
          // Keep the profile-owned transcript for the next automatic attempt.
        }
        if (activeRequestKey.current !== requestKeyAtStart) return;
        await new Promise<void>((resolve) => window.setTimeout(resolve, retryDelayMs));
        retryDelayMs = Math.min(retryDelayMs * 2, 60_000);
      }
    }
  }, [requestKey]);

  useEffect(() => {
    if (!user || !challenge || authLoading || practiceDate || claimedUser.current === user.id) return;
    claimedUser.current = user.id;
    void claimOtherPendingRounds(challenge.challengeId, user.id);
  }, [authLoading, challenge, claimOtherPendingRounds, practiceDate, user]);

  const submitGuess = useCallback(async (guess: string): Promise<boolean> => {
    if (!challenge || challenge.profileCompletion || result || busy) return false;
    const previous: LocalRound = round ?? {
      game,
      challengeId: challenge.challengeId,
      date: challenge.date,
      guesses: [],
      giveUp: false,
      ownerProfileId: user?.id ?? null,
    };
    const next: LocalRound = {
      ...previous,
      guesses: [...previous.guesses, guess],
      giveUp: false,
      result: undefined,
    };
    persistRound(next);
    return sendRound(next, previous);
  }, [busy, challenge, game, persistRound, result, round, sendRound, user]);

  const giveUp = useCallback(() => {
    if (!challenge || challenge.profileCompletion || result || busy) return;
    const previous: LocalRound = round ?? {
      game,
      challengeId: challenge.challengeId,
      date: challenge.date,
      guesses: [],
      giveUp: false,
      ownerProfileId: user?.id ?? null,
    };
    const next: LocalRound = { ...previous, giveUp: true, result: undefined };
    persistRound(next);
    void sendRound(next, previous);
  }, [busy, challenge, game, persistRound, result, round, sendRound, user]);

  const updateLetterMarks = useCallback((markings: Record<string, LetterMark | null>) => {
    if (!challenge) return;
    const currentRound: LocalRound = round ?? {
      game,
      challengeId: challenge.challengeId,
      date: challenge.date,
      guesses: [],
      giveUp: false,
      ownerProfileId: user?.id ?? null,
    };
    const letterMarks = { ...currentRound.letterMarks };
    for (const [letterKey, mark] of Object.entries(markings)) {
      if (mark) {
        letterMarks[letterKey] = mark;
      } else {
        delete letterMarks[letterKey];
      }
    }
    const updatedRound = { ...currentRound, letterMarks };
    persistRound(updatedRound);
    setRound(updatedRound);
  }, [challenge, game, persistRound, round, user]);

  const clearLetterMarks = useCallback(() => {
    if (!challenge || !round?.letterMarks || Object.keys(round.letterMarks).length === 0) return;
    const updatedRound = { ...round, letterMarks: {} };
    persistRound(updatedRound);
    setRound(updatedRound);
  }, [challenge, persistRound, round]);

  const restartPractice = useCallback(() => {
    if (!challenge) return;
    setRound({
      game,
      challengeId: challenge.challengeId,
      date: challenge.date,
      guesses: [],
      giveUp: false,
      ownerProfileId: user?.id ?? null,
    });
    setFeedback([]);
    setResult(null);
    setPendingRequest(null);
    setError(null);
    autoRetryAttempt.current = 0;
  }, [challenge, game, user]);

  const exitPractice = useCallback(() => {
    setPracticeDate(null);
  }, []);

  if (loading || authLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center px-5 py-12 text-center">
        <div className="max-w-2xl mb-7">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">{titleFor(game)}</h1>
        </div>
        <p className="flex items-center text-foreground-faint">
          <Loader2 className="w-5 h-5 animate-spin mr-3" />
          Loading…
        </p>
      </div>
    );
  }

  if (!challenge) {
    return (
      <div className="px-5 py-16 text-center">
        <div className="max-w-md mx-auto p-7 rounded-2xl border border-white/[0.07] bg-white/[0.025]">
          <h1 className="text-xl font-bold text-foreground">Challenge unavailable</h1>
          <p className="text-sm text-foreground-muted mt-2">{error ?? 'Please try again in a moment.'}</p>
          <button
            type="button"
            onClick={() => setChallengeAttempt((attempt) => attempt + 1)}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent text-black text-sm font-semibold"
          >
            <RotateCcw className="w-4 h-4" /> Retry
          </button>
          {practiceDate && (
            <button
              type="button"
              onClick={exitPractice}
              className="mt-3 block mx-auto min-h-11 px-3.5 py-2 rounded-lg bg-white/[0.06] text-sm font-semibold text-foreground-secondary hover:bg-white/10 transition-colors"
            >
              Back to today
            </button>
          )}
        </div>
      </div>
    );
  }

  if (challenge.profileCompletion) {
    return (
      <div className="px-5 sm:px-6 py-8 sm:py-12">
        <div className="max-w-[760px] mx-auto">
          <Link href="/games" className="inline-flex items-center gap-2 text-sm text-foreground-faint hover:text-foreground transition-colors mb-6">
            <ArrowLeft className="w-4 h-4" /> All games
          </Link>
          <div className="p-6 sm:p-8 rounded-3xl border border-green-400/20 bg-green-500/[0.06] text-center">
            <p className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 text-green-200 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-green-300" aria-hidden="true" /> Played today
            </p>
            <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">{titleFor(game)}</h1>
          </div>
          {game === 'letter-ledger' && (
            <PracticePicker
              entries={archive ?? []}
              loading={archiveLoading}
              onSelect={setPracticeDate}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="px-5 sm:px-6 py-8 sm:py-12">
      <div className="max-w-[760px] mx-auto">
        <Link href="/games" className="inline-flex items-center gap-2 text-sm text-foreground-faint hover:text-foreground transition-colors mb-6">
          <ArrowLeft className="w-4 h-4" /> All games
        </Link>
        <div className="mb-6 flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.18em] font-bold text-accent mb-2">
              {practiceDate ? 'Practice' : 'Daily challenge'} · {result?.date ?? challenge.date} UTC
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">{titleFor(game)}</h1>
          </div>
          {practiceDate && (
            <button
              type="button"
              onClick={exitPractice}
              className="shrink-0 min-h-11 px-3.5 py-2 rounded-lg bg-white/[0.06] text-sm font-semibold text-foreground-secondary hover:bg-white/10 transition-colors"
            >
              Back to today
            </button>
          )}
        </div>

        <div className="p-4 sm:p-6 rounded-3xl border border-white/[0.07] bg-white/[0.025]">
          {result ? (
            <div className="space-y-4">
              <GameResult result={result} practice={Boolean(practiceDate)} />
              {practiceDate && (
                <button
                  type="button"
                  onClick={restartPractice}
                  className="inline-flex min-h-11 items-center gap-2 px-4 py-2.5 rounded-lg bg-white/[0.06] text-sm font-semibold text-foreground hover:bg-white/10 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" /> Play again
                </button>
              )}
            </div>
          ) : game === 'letter-ledger' ? (
            <LetterLedger
              data={challenge.data as WordChallengeData}
              feedback={feedback as WordFeedback[]}
              letterMarks={round?.letterMarks ?? {}}
              busy={busy}
              completed={Boolean(result)}
              error={error}
              onGuess={submitGuess}
              onGiveUp={giveUp}
              onLetterMarksChange={updateLetterMarks}
              onClearLetterMarks={clearLetterMarks}
            />
          ) : game === 'number-trail' ? (
            <NumberTrail
              data={challenge.data as NumberChallengeData}
              feedback={feedback as NumberFeedback[]}
              busy={busy}
              error={error}
              onGuess={submitGuess}
              onGiveUp={giveUp}
            />
          ) : (
            <RiddleMaster
              data={challenge.data as RiddleChallengeData}
              feedback={feedback as RiddleFeedback[]}
              busy={busy}
              error={error}
              onGuess={submitGuess}
              onGiveUp={giveUp}
            />
          )}
        </div>

        {game === 'letter-ledger' && !practiceDate && (
          <PracticePicker
            entries={archive ?? []}
            loading={archiveLoading}
            onSelect={setPracticeDate}
          />
        )}
      </div>
    </div>
  );
}

function PracticePicker({
  entries,
  loading,
  onSelect,
}: {
  entries: GameArchiveEntry[];
  loading: boolean;
  onSelect: (date: string) => void;
}) {
  return (
    <section aria-label="Practise a past puzzle" className="mt-6 p-5 sm:p-6 rounded-3xl border border-white/[0.07] bg-white/[0.025]">
      <h2 className="text-lg font-bold text-foreground">Practise a past puzzle</h2>
      <p className="mt-1 text-sm text-foreground-muted">
        Practice rounds don&apos;t change XP, streaks or today&apos;s result.
      </p>
      {entries.length === 0 ? (
        <p className="mt-4 text-sm text-foreground-faint">
          {loading ? 'Loading past puzzles…' : 'No past puzzles are available yet.'}
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {entries.map((entry) => (
            <button
              key={entry.date}
              type="button"
              onClick={() => onSelect(entry.date)}
              disabled={loading}
              className="min-h-11 px-3.5 rounded-lg bg-white/[0.05] border border-white/[0.07] text-sm font-medium text-foreground-secondary hover:bg-white/[0.09] hover:text-foreground transition-colors disabled:opacity-50"
            >
              {formatPracticeDate(entry.date)}
              {entry.played ? ' ✓' : ''}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function formatPracticeDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
}
