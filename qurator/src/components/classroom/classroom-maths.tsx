'use client';

import { useAuth } from '@/lib/auth';
import {
  isGraded,
  isOverdue,
  isReturned,
  TASK_CLOSED_MESSAGE,
  type ClassroomCard,
  type ClassroomMathsSubmission,
} from '@/lib/classroom';
import * as api from '@/lib/classroom-api';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { inputClass, LIME, Loading, MATHS_BLUE, PremiumGate, QUIZ_PURPLE, SignInGate } from './ui';
import { useClassroom } from './use-classroom';
import { WorkItOutPad } from './work-it-out';

export function ClassroomMaths({ classroomId, assignmentId }: { classroomId: string; assignmentId: string }) {
  const { user, loading: authLoading, hasBillingPremium: isPremium } = useAuth();
  const data = useClassroom(classroomId, { enabled: !!user && isPremium });
  const [questions, setQuestions] = useState<ClassroomCard[] | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [workings, setWorkings] = useState<Record<number, string>>({});
  const [index, setIndex] = useState(0);
  const [showWorking, setShowWorking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [revising, setRevising] = useState(false);
  const [error, setError] = useState<{ message: string; retry: boolean } | null>(null);
  const [startedAt] = useState(() => Date.now());

  useEffect(() => {
    if (!user || !isPremium) return;
    let active = true;
    api.fetchMathsQuestions(assignmentId).then((loaded) => {
      if (active) setQuestions(loaded ?? []);
    });
    return () => { active = false; };
  }, [assignmentId, isPremium, user]);

  if (authLoading) return <Loading />;
  if (!user) return <SignInGate />;
  if (!isPremium) return <PremiumGate />;
  if (data.loading && !data.loaded) return <Loading />;

  const assignment = data.assignments.find((item) => item.id === assignmentId) ?? null;
  const mySubmission: ClassroomMathsSubmission | null =
    data.mathsSubmissions.find((s) => s.assignmentId === assignmentId && s.userId === user.id) ?? null;
  const loadError = !assignment
    ? 'This assignment is no longer available.'
    : isOverdue(assignment) && !mySubmission && !submitted
      ? TASK_CLOSED_MESSAGE
      : null;
  const back = `/classroom/${classroomId}`;

  const submit = async () => {
    if (!questions) return;
    setSubmitting(true);
    setError(null);
    const payload = questions.map((_, i) => ({ index: i, answer: (answers[i] ?? '').trim(), working: (workings[i] ?? '').trim() }));
    const elapsed = Math.floor((Date.now() - startedAt) / 1000);
    const outcome = await api.submitMaths(assignmentId, payload, elapsed);
    setSubmitting(false);
    if (outcome.kind === 'success') {
      setSubmitted(true);
      setRevising(false);
      await data.reload(true);
    } else if (outcome.kind === 'closed') {
      setError({ message: TASK_CLOSED_MESSAGE, retry: false });
    } else {
      setError({ message: outcome.message, retry: true });
    }
  };

  const startRevision = (submission: ClassroomMathsSubmission) => {
    const nextAnswers: Record<number, string> = {};
    const nextWorkings: Record<number, string> = {};
    submission.answers.forEach((answer) => {
      nextAnswers[answer.index] = answer.answer;
      nextWorkings[answer.index] = answer.working;
    });
    setAnswers(nextAnswers);
    setWorkings(nextWorkings);
    setIndex(0);
    setRevising(true);
  };

  const body = (() => {
    const message = error?.message ?? loadError;
    if (message) {
      return (
        <div className="mt-20 text-center">
          <p className="text-foreground">{message}</p>
          {error?.retry && (
            <button onClick={() => void submit()} className="mt-4 w-full rounded-xl py-2.5 text-white" style={{ background: QUIZ_PURPLE }}>Try again</button>
          )}
          <Link href={back} className="inline-block mt-3 px-4 py-2 rounded-xl text-black font-semibold" style={{ background: LIME }}>Go back</Link>
        </div>
      );
    }
    if (mySubmission && isGraded(mySubmission)) {
      return (
        <StatusView emoji="✅" title="Maths task graded" back={back}>
          <p className="mt-2 text-lg font-semibold" style={{ color: QUIZ_PURPLE }}>{mySubmission.score ?? 0}/{mySubmission.total} correct</p>
          {mySubmission.feedback && <Feedback text={mySubmission.feedback} color={LIME} />}
        </StatusView>
      );
    }
    if (mySubmission && isReturned(mySubmission) && !revising && !submitted) {
      return (
        <StatusView emoji="↩️" title="Returned for revision" back={back} doneStyle="text">
          <p className="mt-2 text-sm text-foreground-muted">Your teacher asked you to revise this work.</p>
          {mySubmission.feedback && <Feedback text={mySubmission.feedback} color={MATHS_BLUE} />}
          <button onClick={() => startRevision(mySubmission)} className="mt-5 w-full rounded-2xl py-3 font-semibold text-white" style={{ background: MATHS_BLUE }}>
            Revise and resubmit
          </button>
        </StatusView>
      );
    }
    if ((submitted || mySubmission) && !revising) {
      return (
        <StatusView emoji="⏳" title="Submitted for grading" back={back}>
          <p className="mt-2 text-sm text-foreground-muted">
            Your teacher can now see your answers and Work it out notes. You&apos;ll get a grade once it has been marked.
          </p>
        </StatusView>
      );
    }
    if (!questions || questions.length === 0) {
      return questions && questions.length === 0
        ? <p className="mt-20 text-center text-foreground-muted">This maths task has no equations yet.</p>
        : <div className="mt-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-accent" /></div>;
    }

    const current = Math.min(index, questions.length - 1);
    const last = current >= questions.length - 1;
    return (
      <div className="text-center">
        <p className="mt-5 text-xs text-foreground-muted">Solve the equation</p>
        <div className="mt-2 rounded-2xl bg-card border border-border p-6 text-2xl font-semibold text-foreground">{questions[current]!.front}</div>
        <input
          value={answers[current] ?? ''}
          onChange={(e) => setAnswers((prev) => ({ ...prev, [current]: e.target.value }))}
          placeholder="Your answer"
          autoCapitalize="none"
          className={`${inputClass} mt-4 text-base`}
        />
        <button
          onClick={() => setShowWorking(true)}
          className="mt-2 w-full rounded-xl py-2.5 font-semibold"
          style={{ color: QUIZ_PURPLE, background: `${QUIZ_PURPLE}1F` }}
        >
          ✏️ Work it out
        </button>
        {(workings[current] ?? '').trim() && <p className="mt-1 text-[11px] text-foreground-muted">Notes saved</p>}

        <div className="mt-5 flex gap-2.5">
          {current > 0 && (
            <button onClick={() => setIndex(current - 1)} className="flex-1 rounded-2xl py-3 bg-white/[0.08] text-foreground">Back</button>
          )}
          <button
            disabled={submitting || !(answers[current] ?? '').trim()}
            onClick={() => (last ? void submit() : setIndex(current + 1))}
            className="flex-1 rounded-2xl py-3 font-semibold text-white disabled:opacity-40 inline-flex items-center justify-center gap-2"
            style={{ background: QUIZ_PURPLE }}
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {last ? 'Submit for grading' : 'Next'}
          </button>
        </div>
      </div>
    );
  })();

  const showProgress = questions && questions.length > 0 && !error && !loadError && (!mySubmission || revising) && !submitted;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-background to-[#12121F]">
      <div className="max-w-xl mx-auto px-5 py-6">
        <div className="flex items-center gap-2">
          <Link href={back} className="p-2 -ml-2 rounded-lg text-foreground-muted hover:text-foreground" aria-label="Back"><ArrowLeft className="w-5 h-5" /></Link>
          <h1 className="flex-1 font-semibold text-foreground truncate">{assignment?.title ?? 'Maths task'}</h1>
          {showProgress && <span className="font-semibold" style={{ color: QUIZ_PURPLE }}>{Math.min(index, questions.length - 1) + 1}/{questions.length}</span>}
        </div>
        {assignment?.instructions && !mySubmission && <p className="text-xs text-foreground-muted mt-1">{assignment.instructions}</p>}
        {body}
      </div>
      {showWorking && (
        <WorkItOutPad
          initialWorking={workings[index] ?? ''}
          onSave={(value) => {
            setWorkings((prev) => ({ ...prev, [index]: value }));
            setShowWorking(false);
          }}
        />
      )}
    </div>
  );
}

function Feedback({ text, color }: { text: string; color: string }) {
  return (
    <div className="mt-4 w-full rounded-xl p-3.5 text-left" style={{ background: `${color}1F` }}>
      <p className="text-[11px] font-semibold" style={{ color }}>Teacher feedback</p>
      <p className="text-sm text-foreground mt-0.5">{text}</p>
    </div>
  );
}

function StatusView({
  emoji,
  title,
  back,
  children,
  doneStyle = 'button',
}: {
  emoji: string;
  title: string;
  back: string;
  children: React.ReactNode;
  doneStyle?: 'button' | 'text';
}) {
  return (
    <div className="mt-16 flex flex-col items-center text-center">
      <span className="text-5xl">{emoji}</span>
      <h2 className="mt-3 text-2xl font-bold text-foreground">{title}</h2>
      {children}
      {doneStyle === 'button' ? (
        <Link href={back} className="mt-5 w-full rounded-2xl py-3 font-semibold text-black" style={{ background: LIME }}>Done</Link>
      ) : (
        <Link href={back} className="mt-2 text-sm text-foreground-muted">Done</Link>
      )}
    </div>
  );
}
