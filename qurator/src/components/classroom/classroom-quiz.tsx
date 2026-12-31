'use client';

import { useAuth } from '@/lib/auth';
import {
  buildQuizOptions,
  formatShortDate,
  isOverdue,
  stripHighlights,
  TASK_CLOSED_MESSAGE,
  type ClassroomQuizAttempt,
  type ClassroomQuizSubmitResult,
} from '@/lib/classroom';
import * as api from '@/lib/classroom-api';
import { Check, CheckCircle2, ClipboardList, Loader2, X, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LIME, Loading, PremiumGate, QUIZ_PURPLE, SignInGate } from './ui';
import { useClassroom } from './use-classroom';

const CORRECT = '#34C759';
const WRONG = '#FF3B30';

export function ClassroomQuiz({ classroomId, assignmentId }: { classroomId: string; assignmentId: string }) {
  const { user, loading: authLoading, hasBillingPremium: isPremium } = useAuth();
  const router = useRouter();
  const data = useClassroom(classroomId, { enabled: !!user });
  const [attempt, setAttempt] = useState<ClassroomQuizAttempt | null>(null);
  const [options, setOptions] = useState<string[][]>([]);
  const [starting, setStarting] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ClassroomQuizSubmitResult | null>(null);
  const [showReview, setShowReview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const back = () => router.push(`/classroom/${classroomId}`);

  if (authLoading) return <Loading />;
  if (!user) return <SignInGate />;
  if (!isPremium) return <PremiumGate />;
  if (data.loading && !data.loaded) return <Loading label="Preparing your quiz…" />;

  const assignment = data.assignments.find((item) => item.id === assignmentId) ?? null;
  const loadError = !assignment
    ? 'This assignment is no longer available.'
    : !attempt && isOverdue(assignment)
      ? TASK_CLOSED_MESSAGE
      : null;
  const message = error ?? loadError;

  const start = async () => {
    setStarting(true);
    const outcome = await api.startQuiz(assignmentId);
    setStarting(false);
    if (outcome.kind === 'success') {
      setAttempt(outcome.attempt);
      setOptions(outcome.attempt.questions.map((_, i) => buildQuizOptions(outcome.attempt.questions, i)));
      setStartedAt(Date.now());
    } else if (outcome.kind === 'closed') setError(TASK_CLOSED_MESSAGE);
    else if (outcome.kind === 'exhausted') setError('You have used all attempts for this quiz.');
    else setError(outcome.message);
  };

  const next = async () => {
    if (!attempt || selected === null || submitting) return;
    const question = attempt.questions[index]!;
    const updated = { ...answers, [question.index]: selected };
    setAnswers(updated);
    if (index < attempt.questions.length - 1) {
      setIndex(index + 1);
      setSelected(null);
      return;
    }
    setSubmitting(true);
    const elapsed = startedAt > 0 ? Math.floor((Date.now() - startedAt) / 1000) : 0;
    const outcome = await api.submitQuiz(
      attempt.attemptId,
      Object.entries(updated).map(([key, answer]) => ({ index: Number(key), answer })),
      elapsed,
    );
    setSubmitting(false);
    if (outcome.kind === 'success') setResult(outcome.result);
    else if (outcome.kind === 'closed') setError(TASK_CLOSED_MESSAGE);
    else setError(outcome.message);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-background to-[#12121F]">
      <div className="max-w-xl mx-auto px-5 py-6">
        {result && showReview && attempt ? (
          <ReviewView attempt={attempt} answers={answers} onBack={() => setShowReview(false)} />
        ) : result ? (
          <CompleteView result={result} onReview={() => setShowReview(true)} onFinish={back} />
        ) : message ? (
          <div className="mt-24 rounded-2xl bg-card border border-border p-6 text-center">
            <p className="text-sm text-foreground">{message}</p>
            <Link href={`/classroom/${classroomId}`} className="inline-block mt-4 px-4 py-2 rounded-xl text-sm font-semibold text-black" style={{ background: LIME }}>Go back</Link>
          </div>
        ) : !attempt && assignment ? (
          <div className="mt-12 flex flex-col items-center text-center">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: `${QUIZ_PURPLE}29` }}>
              <ClipboardList className="w-7 h-7" style={{ color: QUIZ_PURPLE }} />
            </div>
            <h1 className="mt-4 text-2xl font-bold text-foreground">{assignment.title}</h1>
            <div className="mt-4 w-full rounded-2xl bg-card border border-border p-4 text-left space-y-2">
              {assignment.instructions && <p className="text-sm text-foreground">{assignment.instructions}</p>}
              {assignment.questionCount > 0 && <p className="text-xs text-foreground-muted">{assignment.questionCount} questions</p>}
              {assignment.maxAttempts !== null && (
                <p className="text-xs text-foreground-muted">{assignment.maxAttempts} {assignment.maxAttempts === 1 ? 'attempt allowed' : 'attempts allowed'}</p>
              )}
              {assignment.dueDate !== null && <p className="text-xs text-foreground-muted">Due: {formatShortDate(assignment.dueDate)}</p>}
            </div>
            <button
              onClick={() => void start()}
              disabled={starting}
              className="mt-5 w-full h-[52px] rounded-2xl font-semibold text-white disabled:opacity-60 inline-flex items-center justify-center gap-2"
              style={{ background: QUIZ_PURPLE }}
            >
              {starting && <Loader2 className="w-4 h-4 animate-spin" />} Start quiz
            </button>
          </div>
        ) : !attempt || submitting ? (
          <Loading label={submitting ? 'Scoring your answers…' : 'Preparing your quiz…'} />
        ) : (
          <QuestionView
            attempt={attempt}
            index={index}
            options={options[index] ?? []}
            selected={selected}
            onSelect={setSelected}
            onNext={() => void next()}
            onClose={back}
          />
        )}
      </div>
    </div>
  );
}

function QuestionView({
  attempt,
  index,
  options,
  selected,
  onSelect,
  onNext,
  onClose,
}: {
  attempt: ClassroomQuizAttempt;
  index: number;
  options: string[];
  selected: string | null;
  onSelect: (value: string) => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const question = attempt.questions[index]!;
  const correct = stripHighlights(question.back);
  const total = attempt.questions.length;
  const last = index >= total - 1;

  return (
    <div className="flex flex-col min-h-[calc(100vh-7rem)]">
      <div className="flex items-center">
        <button onClick={onClose} className="p-2 -ml-2 text-foreground" aria-label="Close"><X className="w-5 h-5" /></button>
        <p className="flex-1 text-center font-medium" style={{ color: QUIZ_PURPLE }}>{index + 1}/{total}</p>
        <span className="w-9" />
      </div>
      <div className="h-2 rounded bg-white/10 overflow-hidden mt-1">
        <div className="h-full rounded transition-all" style={{ width: `${((index + 1) / total) * 100}%`, background: QUIZ_PURPLE }} />
      </div>

      <p className="mt-6 text-xs text-foreground-muted">What is the answer?</p>
      <div className="mt-2 rounded-2xl bg-card border border-border p-5 text-center text-xl font-semibold text-foreground">
        {stripHighlights(question.front)}
      </div>

      <div className="mt-5 space-y-2.5">
        {options.map((option) => {
          const revealed = selected !== null;
          const isSelected = selected === option;
          const isCorrect = option === correct;
          const border = revealed && isCorrect ? CORRECT : revealed && isSelected ? WRONG : isSelected ? QUIZ_PURPLE : 'rgba(255,255,255,.12)';
          const background = revealed && isCorrect ? `${CORRECT}38` : revealed && isSelected ? `${WRONG}38` : undefined;
          return (
            <button
              key={option}
              disabled={revealed}
              onClick={() => onSelect(option)}
              className="w-full flex items-center gap-3 rounded-2xl border bg-card px-4 py-3.5 text-left text-[15px] text-foreground disabled:cursor-default"
              style={{ borderColor: border, background }}
            >
              <span className="flex-1">{option}</span>
              {revealed && isCorrect && <CheckCircle2 className="w-5 h-5" style={{ color: CORRECT }} />}
              {revealed && isSelected && !isCorrect && <XCircle className="w-5 h-5" style={{ color: WRONG }} />}
            </button>
          );
        })}
      </div>

      <div className="flex-1" />
      {selected !== null && (
        <button onClick={onNext} className="mt-6 w-full h-[52px] rounded-2xl font-semibold text-white" style={{ background: QUIZ_PURPLE }}>
          {last ? 'Finish quiz' : 'Next'}
        </button>
      )}
    </div>
  );
}

function CompleteView({ result, onReview, onFinish }: { result: ClassroomQuizSubmitResult; onReview: () => void; onFinish: () => void }) {
  const accuracy = result.total > 0 ? Math.trunc((result.score / result.total) * 100) : 0;
  const message = accuracy === 100
    ? 'Perfect score! 🎉'
    : accuracy >= 80
      ? 'Excellent work! 🌟'
      : accuracy >= 60
        ? 'Good job! Keep practicing 💪'
        : accuracy >= 40
          ? 'Not bad! Room for improvement 📚'
          : "Keep studying! You'll get better 🌱";

  return (
    <div className="mt-12 flex flex-col items-center text-center">
      <div className="w-[110px] h-[110px] rounded-full flex items-center justify-center bg-gradient-to-br from-[#9C27B0] to-[#E91E63]">
        <Check className="w-12 h-12 text-white" />
      </div>
      <h1 className="mt-7 text-2xl font-bold text-white">Quiz Complete!</h1>
      <p className="mt-2 text-[15px]" style={{ color: QUIZ_PURPLE }}>{message}</p>
      <div className="mt-7 flex gap-10">
        <div><p className="text-3xl font-bold text-white">{result.score}/{result.total}</p><p className="text-xs text-white/60">Correct</p></div>
        <div><p className="text-3xl font-bold" style={{ color: QUIZ_PURPLE }}>{accuracy}%</p><p className="text-xs text-white/60">Accuracy</p></div>
        {result.xpAwarded > 0 && (
          <div><p className="text-3xl font-bold" style={{ color: LIME }}>+{result.xpAwarded}</p><p className="text-xs text-white/60">XP</p></div>
        )}
      </div>
      <button onClick={onReview} className="mt-8 w-full h-12 rounded-2xl font-semibold text-white" style={{ background: `${QUIZ_PURPLE}59` }}>Review answers</button>
      <button onClick={onFinish} className="mt-3 w-full h-[52px] rounded-2xl font-semibold text-black" style={{ background: LIME }}>Finish</button>
    </div>
  );
}

function ReviewView({ attempt, answers, onBack }: { attempt: ClassroomQuizAttempt; answers: Record<number, string>; onBack: () => void }) {
  return (
    <div>
      <h1 className="py-4 text-2xl font-bold text-foreground">Review answers</h1>
      <div className="space-y-2.5">
        {attempt.questions.map((question) => {
          const given = answers[question.index] ?? '';
          const correct = stripHighlights(question.back);
          const right = given === correct;
          return (
            <div key={question.index} className="rounded-2xl bg-card border border-border p-3.5 space-y-1">
              <div className="flex items-center gap-2">
                {right ? <CheckCircle2 className="w-4 h-4" style={{ color: CORRECT }} /> : <XCircle className="w-4 h-4" style={{ color: WRONG }} />}
                <p className="flex-1 font-semibold text-foreground">{stripHighlights(question.front)}</p>
              </div>
              <p className="text-xs" style={{ color: right ? CORRECT : WRONG }}>Your answer: {given || '—'}</p>
              {!right && <p className="text-xs" style={{ color: CORRECT }}>Correct answer: {correct}</p>}
            </div>
          );
        })}
      </div>
      <button onClick={onBack} className="my-4 w-full h-12 rounded-2xl font-semibold text-black" style={{ background: LIME }}>Back to results</button>
    </div>
  );
}
