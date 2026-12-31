'use client';

import { useAuth } from '@/lib/auth';
import {
  REVIEW_QUALITIES,
  shuffled,
  stripHighlights,
  TASK_CLOSED_MESSAGE,
  type ClassroomCard,
  type ClassroomCardResponseDraft,
  type ClassroomStudyActivity,
} from '@/lib/classroom';
import * as api from '@/lib/classroom-api';
import { ArrowLeft, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { inputClass, LIME, Loading, MATHS_BLUE, PremiumGate, SignInGate } from './ui';
import { useClassroom } from './use-classroom';

type Recorded = { status: 'saving' } | { status: 'done'; result: api.StudyRecordResult } | { status: 'error'; message: string };

export function ClassroomStudy({ classroomId, deckId, mode }: { classroomId: string; deckId: string; mode: ClassroomStudyActivity }) {
  const { user, loading: authLoading, hasBillingPremium: isPremium } = useAuth();
  const data = useClassroom(classroomId, { enabled: !!user && isPremium });

  if (authLoading) return <Loading />;
  if (!user) return <SignInGate />;
  if (!isPremium) return <PremiumGate />;
  if (data.loading && !data.loaded) return <Loading />;

  const deck = data.decks.find((item) => item.id === deckId);
  const back = `/classroom/${classroomId}`;
  if (!deck || deck.cards.length === 0) {
    return (
      <div className="max-w-md mx-auto px-6 py-24 text-center">
        <p className="text-foreground-muted">{deck ? 'This classroom deck has no cards yet.' : 'This deck is no longer available.'}</p>
        <Link href={back} className="inline-block mt-5 text-accent">Back to classroom</Link>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-background to-[#12121F]">
      <div className="max-w-xl mx-auto px-5 py-6">
        <div className="flex items-center gap-2">
          <Link href={back} className="p-2 -ml-2 rounded-lg text-foreground-muted hover:text-foreground" aria-label="Back"><ArrowLeft className="w-5 h-5" /></Link>
          <div className="flex-1 min-w-0">
            <h1 className="font-semibold text-foreground truncate">{deck.name}</h1>
            <p className="text-xs text-foreground-muted">{mode === 'typing' ? 'Typing practice' : 'Flashcards'}</p>
          </div>
        </div>
        {mode === 'typing'
          ? <TypingSession classroomId={classroomId} deckId={deckId} cards={deck.cards} back={back} />
          : <FlashcardSession classroomId={classroomId} deckId={deckId} cards={deck.cards} back={back} />}
      </div>
    </div>
  );
}

/** Records the session once: on completion, on "End session", or when leaving the page. */
function useSessionRecorder(classroomId: string, deckId: string, activityType: ClassroomStudyActivity) {
  const [startedAt] = useState(() => Date.now());
  const recordedRef = useRef(false);
  const [recorded, setRecorded] = useState<Recorded | null>(null);

  const record = useCallback(async (cardsReviewed: number, responses: ClassroomCardResponseDraft[], onUnmount = false) => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    if (!onUnmount) setRecorded({ status: 'saving' });
    try {
      const result = await api.recordStudySession({ classroomId, deckId, activityType, startedAt, endedAt: Date.now(), cardsReviewed, responses });
      if (!onUnmount) setRecorded({ status: 'done', result });
    } catch (error) {
      if (!onUnmount) setRecorded({ status: 'error', message: error instanceof Error ? error.message : 'Could not save this study session.' });
    }
  }, [activityType, classroomId, deckId, startedAt]);

  return { startedAt, record, recorded };
}

function SessionSummary({ recorded, lines, back }: { recorded: Recorded | null; lines: string[]; back: string }) {
  return (
    <div className="mt-16 flex flex-col items-center text-center">
      <CheckCircle2 className="w-14 h-14" style={{ color: LIME }} />
      <h2 className="mt-3 text-2xl font-bold text-foreground">Session complete</h2>
      {lines.map((line) => <p key={line} className="mt-1 text-sm text-foreground-muted">{line}</p>)}
      {recorded?.status === 'saving' && <p className="mt-4 text-xs text-foreground-muted inline-flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving to your classroom…</p>}
      {recorded?.status === 'done' && recorded.result.completedAssignments > 0 && (
        <p className="mt-4 text-sm font-semibold" style={{ color: LIME }}>Assignment complete! Your teacher can see it now.</p>
      )}
      {recorded?.status === 'done' && recorded.result.closedAssignments > 0 && (
        <p className="mt-4 text-sm text-red-300">{TASK_CLOSED_MESSAGE}</p>
      )}
      {recorded?.status === 'error' && <p className="mt-4 text-sm text-red-300">{recorded.message}</p>}
      <Link href={back} className="mt-6 w-full rounded-2xl py-3 font-semibold text-black" style={{ background: LIME }}>Done</Link>
    </div>
  );
}

/** One per-card response, timed from the previous review (same shape as mobile). */
function reviewDraft(card: ClassroomCard, quality: (typeof REVIEW_QUALITIES)[number], since: number): ClassroomCardResponseDraft {
  const now = Date.now();
  return {
    cardFront: card.front,
    response: quality.name,
    isCorrect: quality.correct,
    timeSpentSeconds: Math.min(3600, Math.max(0, Math.floor((now - since) / 1000))),
    reviewedAt: now,
  };
}

function FlashcardSession({ classroomId, deckId, cards, back }: { classroomId: string; deckId: string; cards: ClassroomCard[]; back: string }) {
  const { startedAt, record, recorded } = useSessionRecorder(classroomId, deckId, 'flashcards');
  const [queue, setQueue] = useState<ClassroomCard[]>(cards);
  const [flipped, setFlipped] = useState(false);
  const [finished, setFinished] = useState(false);
  const responsesRef = useRef<ClassroomCardResponseDraft[]>([]);
  const lastReviewRef = useRef(startedAt);
  const [reviewed, setReviewed] = useState(0);

  useEffect(() => () => {
    // Leaving mid-session still records what was reviewed, as on mobile.
    if (responsesRef.current.length > 0) void record(responsesRef.current.length, responsesRef.current, true);
  }, [record]);

  const finish = () => {
    setFinished(true);
    if (responsesRef.current.length > 0) void record(responsesRef.current.length, responsesRef.current);
  };

  const grade = (quality: (typeof REVIEW_QUALITIES)[number]) => {
    const card = queue[0];
    if (!card) return;
    const draft = reviewDraft(card, quality, lastReviewRef.current);
    responsesRef.current = [...responsesRef.current, draft];
    lastReviewRef.current = draft.reviewedAt;
    setReviewed((count) => count + 1);
    // "Forgot" shows the card again at the end of the session.
    const rest = queue.slice(1);
    const next = quality.name === 'FORGOT' ? [...rest, card] : rest;
    setQueue(next);
    setFlipped(false);
    if (next.length === 0) finish();
  };

  if (finished) {
    return <SessionSummary recorded={recorded} back={back} lines={[`${reviewed} cards reviewed`]} />;
  }

  const card = queue[0]!;
  const done = cards.length - new Set(queue.map((item) => item.front)).size;
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between text-xs text-foreground-muted">
        <span>{done}/{cards.length} cards</span>
        <button onClick={finish} className="hover:text-foreground">End session</button>
      </div>
      <div className="h-2 rounded bg-white/10 overflow-hidden mt-2">
        <div className="h-full rounded transition-all" style={{ width: `${(done / cards.length) * 100}%`, background: LIME }} />
      </div>
      <button
        onClick={() => setFlipped((value) => !value)}
        className="mt-6 w-full min-h-[260px] rounded-3xl bg-card border border-border p-6 flex flex-col items-center justify-center text-center"
        aria-label={flipped ? 'Show front' : 'Show answer'}
      >
        <p className="text-2xl font-semibold text-foreground">{stripHighlights(flipped ? card.back : card.front)}</p>
        {flipped && card.example && <p className="mt-4 text-sm italic text-foreground-muted">{stripHighlights(card.example)}</p>}
        {!flipped && <p className="mt-6 text-xs text-foreground-faint">Click to reveal the answer</p>}
      </button>
      {flipped && (
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {REVIEW_QUALITIES.map((quality) => (
            <button
              key={quality.name}
              onClick={() => grade(quality)}
              className="rounded-2xl py-3 px-2 text-center border"
              style={{ borderColor: `${quality.color}66`, background: `${quality.color}1F` }}
            >
              <p className="text-sm font-semibold" style={{ color: quality.color }}>{quality.label}</p>
              <p className="text-[10px] text-foreground-muted">{quality.subtitle}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function TypingSession({ classroomId, deckId, cards: deckCards, back }: { classroomId: string; deckId: string; cards: ClassroomCard[]; back: string }) {
  const { startedAt, record, recorded } = useSessionRecorder(classroomId, deckId, 'typing');
  // Same practice set as the app: up to 10 shuffled cards.
  const [cards] = useState(() => shuffled(deckCards).slice(0, 10));
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState('');
  const [checked, setChecked] = useState<boolean | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [practiced, setPracticed] = useState(0);
  const [finished, setFinished] = useState(false);
  const practicedRef = useRef(0);

  useEffect(() => () => {
    // Leaving early records the time but no cards, and skips sessions under
    // 10 seconds, exactly as the app does.
    if (Date.now() - startedAt >= 10_000) void record(0, [], true);
  }, [record, startedAt]);

  // Like the apps: a completed run records every practice card; ending early
  // records the time with 0 cards (and skips sessions under 10 seconds).
  const finish = (completed: boolean) => {
    setFinished(true);
    if (completed) void record(cards.length, []);
    else if (Date.now() - startedAt >= 10_000) void record(0, []);
  };

  const card = cards[index]!;
  const check = () => {
    if (checked !== null || !input.trim()) return;
    const right = input.trim().toLowerCase() === stripHighlights(card.back).toLowerCase();
    practicedRef.current += 1;
    setPracticed(practicedRef.current);
    if (right) setCorrectCount((count) => count + 1);
    setChecked(right);
  };
  const next = () => {
    if (index >= cards.length - 1) {
      finish(true);
      return;
    }
    setIndex(index + 1);
    setInput('');
    setChecked(null);
  };

  if (finished) {
    return <SessionSummary recorded={recorded} back={back} lines={[`${practiced} cards practised`, `${correctCount} correct`]} />;
  }

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between text-xs text-foreground-muted">
        <span>{index + 1}/{cards.length}</span>
        <button onClick={() => finish(false)} className="hover:text-foreground">End session</button>
      </div>
      <div className="h-2 rounded bg-white/10 overflow-hidden mt-2">
        <div className="h-full rounded transition-all" style={{ width: `${((index + 1) / cards.length) * 100}%`, background: MATHS_BLUE }} />
      </div>
      <div className="mt-6 rounded-3xl bg-card border border-border p-6 text-center">
        <p className="text-xs text-foreground-muted">Type the answer</p>
        <p className="mt-2 text-2xl font-semibold text-foreground">{stripHighlights(card.front)}</p>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); if (checked === null) check(); else next(); }}>
        <input
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={checked !== null}
          placeholder="Your answer"
          autoCapitalize="none"
          className={`${inputClass} mt-4 text-base`}
        />
        {checked !== null && (
          <div className="mt-3 flex items-start gap-2 text-sm">
            {checked ? <CheckCircle2 className="w-5 h-5 text-[#34C759]" /> : <XCircle className="w-5 h-5 text-[#FF3B30]" />}
            <p className={checked ? 'text-[#34C759]' : 'text-foreground'}>
              {checked ? 'Correct!' : <>Correct answer: <span className="font-semibold">{stripHighlights(card.back)}</span></>}
            </p>
          </div>
        )}
        <button
          type="submit"
          disabled={checked === null && !input.trim()}
          className="mt-5 w-full rounded-2xl py-3 font-semibold text-white disabled:opacity-40"
          style={{ background: MATHS_BLUE }}
        >
          {checked === null ? 'Check' : index >= cards.length - 1 ? 'Finish' : 'Next'}
        </button>
      </form>
    </div>
  );
}
