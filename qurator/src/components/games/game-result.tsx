'use client';

import type { GameKey, RoundResult } from '@/lib/games/types';
import { letterLedgerDisplayDistribution } from '@/lib/games/letter-ledger-state';
import { useAuth } from '@/lib/auth';
import { Check, Flame, Gamepad2, Share2, Trophy, Zap } from 'lucide-react';
import { useState } from 'react';

const GAME_TITLES: Record<GameKey, string> = {
  'letter-ledger': 'Letter Ledger',
  'number-trail': 'Number Trail',
  'riddle-master': 'Riddle Master',
};

export function GameResult({ result, practice = false }: { result: RoundResult; practice?: boolean }) {
  const { user, signIn, openSignIn } = useAuth();
  const [shareLabel, setShareLabel] = useState('Share result');
  const solved = result.outcome === 'won';

  const shareResult = async () => {
    const outcome = solved ? 'solved' : 'finished';
    const attemptText = result.attempts === 0
      ? 'without a guess'
      : `in ${result.attempts} ${result.attempts === 1 ? 'guess' : 'guesses'}`;
    const modeText = practice ? ' (practice)' : '';
    const text = `Qurator ${GAME_TITLES[result.game]} · ${result.date} · ${outcome} ${attemptText}${modeText}.`;
    try {
      if (navigator.share) {
        await navigator.share({ text });
        setShareLabel('Shared');
      } else {
        await navigator.clipboard.writeText(text);
        setShareLabel('Copied');
      }
    } catch {
      setShareLabel('Could not share');
    }
    window.setTimeout(() => setShareLabel('Share result'), 1800);
  };

  return (
    <section className="space-y-5" aria-live="polite">
      <div className={`p-5 sm:p-7 rounded-2xl border ${solved ? 'border-green-400/20 bg-green-400/[0.05]' : 'border-orange-300/20 bg-orange-300/[0.04]'}`}>
        <div className="flex items-start gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${solved ? 'bg-green-400/15' : 'bg-orange-300/15'}`}>
            {solved ? <Trophy className="w-5 h-5 text-green-300" /> : <Flame className="w-5 h-5 text-orange-200" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-widest text-foreground-faint font-bold mb-1">
              {solved ? 'Well solved' : 'Round complete'}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-foreground">
              {solved ? 'You found it.' : 'Here’s the answer.'}
            </h2>
            <p className="text-sm text-foreground-muted mt-1">
              {result.attempts === 0 ? 'No guesses' : `${result.attempts} ${result.attempts === 1 ? 'guess' : 'guesses'}`}
            </p>
          </div>
        </div>

        <div className="mt-5 p-4 rounded-xl bg-black/[0.12] border border-white/[0.06]">
          <p className="text-[10px] uppercase tracking-widest text-foreground-faint font-bold mb-1">
            {result.game === 'number-trail' ? 'Target' : 'Answer'}
          </p>
          <p className="text-lg font-bold text-foreground break-words">
            {result.game === 'letter-ledger' ? result.answer.toUpperCase() : result.answer}
          </p>
          {result.game === 'number-trail' && result.solution && (
            <p className="mt-1 text-sm text-foreground-muted">One solution: <code className="text-foreground-secondary">{result.solution}</code></p>
          )}
        </div>

        {result.game === 'letter-ledger' && solved && !practice && (
          <LetterLedgerWinDistribution
            distribution={result.letterLedgerWinDistribution ?? []}
            attempts={result.attempts}
            currentWinRecorded={result.rewarded && Boolean(result.letterLedgerWinDistribution?.some((count) => count > 0))}
          />
        )}

        <button type="button" onClick={shareResult} className="mt-4 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/[0.06] text-sm font-medium text-foreground-secondary hover:bg-white/10 transition-colors">
          {shareLabel === 'Copied' || shareLabel === 'Shared' ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
          {shareLabel}
        </button>
      </div>

      {practice ? (
        <div className="p-5 rounded-2xl border border-white/[0.07] bg-white/[0.025]">
          <h3 className="font-semibold text-foreground">Practice round</h3>
          <p className="mt-1 text-sm text-foreground-muted">
            Practice rounds don&apos;t change your XP, streaks or today&apos;s result.
          </p>
        </div>
      ) : user && result.stats ? (
        <div className="p-5 rounded-2xl border border-white/[0.07] bg-white/[0.025]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-semibold text-foreground">Your stats</h3>
              {result.rewarded && (
                <p className="text-xs text-foreground-faint mt-1">
                  {result.alreadyRewarded ? 'Daily reward already claimed.' : '+25 XP added to your Quobby profile.'}
                </p>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-sm font-bold text-green-300"><Zap className="w-4 h-4" /> Level {result.stats.level}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            <Stat value={result.stats.currentStreak} label="Games streak" icon={<Flame className="w-3.5 h-3.5" />} />
            <Stat value={result.stats.bestStreak} label="Best streak" icon={<Trophy className="w-3.5 h-3.5" />} />
            <Stat value={result.stats.totalCompleted.toLocaleString()} label="Games completed" icon={<Gamepad2 className="w-3.5 h-3.5" />} />
            <Stat value={result.stats.totalXp.toLocaleString()} label="Shared XP" icon={<Zap className="w-3.5 h-3.5" />} />
          </div>
        </div>
      ) : !user ? (
        <div className="p-5 rounded-2xl border border-accent/20 bg-accent/[0.045]">
          <h3 className="font-semibold text-foreground mb-4">Sign in to earn 25 XP</h3>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void signIn('google')} className="px-4 py-2.5 rounded-lg bg-accent text-black text-sm font-semibold hover:bg-accent-light transition-colors">
              Create profile / Sign in
            </button>
            <button type="button" onClick={() => void signIn('apple')} className="px-4 py-2.5 rounded-lg bg-white/[0.06] border border-white/[0.08] text-sm font-semibold text-foreground hover:bg-white/10 transition-colors">
              Continue with Apple
            </button>
            <button type="button" onClick={() => openSignIn('email')} className="px-4 py-2.5 rounded-lg bg-white/[0.06] border border-white/[0.08] text-sm font-semibold text-foreground hover:bg-white/10 transition-colors">
              Continue with email
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function LetterLedgerWinDistribution({
  distribution,
  attempts,
  currentWinRecorded,
}: {
  distribution: number[];
  attempts: number;
  currentWinRecorded: boolean;
}) {
  const buckets = letterLedgerDisplayDistribution(distribution, attempts, currentWinRecorded);
  const maximum = Math.max(...buckets, 1);

  return (
    <section className="mt-5" aria-label="Letter Ledger history">
      <h3 className="text-sm font-semibold text-foreground">Letter Ledger history</h3>
      <p className="mt-1 text-xs text-foreground-faint">Your wins by number of guesses</p>
      <div className="mt-3 space-y-1.5">
        {buckets.map((count, index) => (
          <div key={index} role="group" className="flex h-6 items-center gap-2" aria-label={`${count} wins in ${index + 1} guesses`}>
            <span className="w-4 text-right text-xs font-semibold text-foreground-muted">{index + 1}</span>
            <div className="h-[18px] flex-1 overflow-hidden rounded-md bg-white/[0.05]">
              {count > 0 && <div className="h-full rounded-md bg-accent" style={{ width: `${(count / maximum) * 100}%` }} />}
            </div>
            <span className="w-6 text-right text-xs font-semibold text-foreground-muted">{count}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Stat({ value, label, icon }: { value: string | number; label: string; icon: React.ReactNode }) {
  return (
    <div className="p-3 rounded-xl bg-white/[0.035] text-center">
      <div className="flex justify-center text-foreground-faint mb-1">{icon}</div>
      <p className="text-lg font-bold text-foreground">{value}</p>
      <p className="text-[10px] leading-tight text-foreground-faint">{label}</p>
    </div>
  );
}
