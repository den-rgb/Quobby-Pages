'use client';

import { useAuth } from '@/lib/auth';
import {
  assignmentTypeLabel,
  buildCardStats,
  buildDailyActivity,
  formatDateKey,
  formatDuration,
  formatShortDate,
  isOverdue,
  isScored,
  reviewLabel,
  type ClassroomAssignment,
  type ClassroomResult,
} from '@/lib/classroom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { DANGER, EmptyRow, LIME, Loading, SectionTitle, SignInGate } from './ui';
import { useClassroom } from './use-classroom';

export function ClassroomStudentProgress({ classroomId, userId }: { classroomId: string; userId: string }) {
  const { user, loading: authLoading } = useAuth();
  const data = useClassroom(classroomId, { enabled: !!user });
  const { members, assignments, results, studySessions, cardResponses } = data;

  if (authLoading) return <Loading />;
  if (!user) return <SignInGate />;
  if (data.loading && !data.loaded) return <Loading />;

  const member = members.find((item) => item.userId === userId);
  const studentResults = results.filter((result) => result.userId === userId);
  const scored = studentResults.filter(isScored);
  const percentages = scored.map((result) => result.percentage).filter((value): value is number => value !== null);
  const average = percentages.length === 0 ? 0 : Math.trunc(percentages.reduce((a, b) => a + b, 0) / percentages.length);
  const completed = new Set(studentResults.map((result) => result.assignmentId)).size;
  const studySeconds = studySessions.filter((s) => s.userId === userId).reduce((sum, s) => sum + s.durationSeconds, 0);
  const quizSeconds = scored.reduce((sum, result) => sum + result.timeSpentSeconds, 0);
  const cardsReviewed = studySessions.filter((s) => s.userId === userId).reduce((sum, s) => sum + s.cardsReviewed, 0);
  const dailyActivity = buildDailyActivity(studySessions, results, userId);
  const cardStats = buildCardStats(cardResponses, userId).slice(0, 30);

  return (
    <div className="max-w-3xl mx-auto px-6 py-8 space-y-3">
      <div className="flex items-center gap-2">
        <Link href={`/classroom/${classroomId}`} className="p-2 -ml-2 rounded-lg text-foreground-muted hover:text-foreground hover:bg-white/5" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-lg font-bold text-foreground">Student progress</h1>
      </div>

      <div className="flex items-center gap-4 rounded-2xl p-4 bg-gradient-to-br from-[#BFFF80]/15 to-[#2196F3]/10 border border-border">
        <span className="w-14 h-14 rounded-full bg-white/[0.08] flex items-center justify-center text-2xl">{member?.avatarEmoji ?? '🎓'}</span>
        <div>
          <p className="text-lg font-bold text-foreground">{member?.displayName ?? 'Student'}</p>
          <p className="text-xs text-foreground-muted">{completed} completed • {average}% average</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <StatTile label="Study time" value={formatDuration(studySeconds)} />
        <StatTile label="Quiz time" value={formatDuration(quizSeconds)} />
        <StatTile label="Cards reviewed" value={String(cardsReviewed)} />
        <StatTile label="Quiz average" value={`${average}%`} />
      </div>

      <SectionTitle>Daily activity</SectionTitle>
      {dailyActivity.length === 0 ? (
        <EmptyRow message="No study or quiz activity yet." />
      ) : (
        dailyActivity.map((day) => {
          const parts = [
            day.studySeconds > 0 ? `${formatDuration(day.studySeconds)} studying` : null,
            day.cardsReviewed > 0 ? `${day.cardsReviewed} cards` : null,
            day.quizAttempts > 0 ? `${day.quizAttempts} quizzes` : null,
          ].filter(Boolean);
          return (
            <div key={day.dateKey} className="flex items-center gap-3 rounded-xl bg-card border border-border px-3.5 py-2.5">
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">{formatDateKey(day.dateKey)}</p>
                {parts.length > 0 && <p className="text-[11px] text-foreground-muted">{parts.join(' • ')}</p>}
              </div>
              {day.quizSeconds > 0 && <span className="text-[11px] font-semibold text-accent">{formatDuration(day.quizSeconds)}</span>}
            </div>
          );
        })
      )}

      <SectionTitle>Flashcard responses</SectionTitle>
      {cardStats.length === 0 ? (
        <EmptyRow message="No flashcard responses recorded yet." />
      ) : (
        cardStats.map((stat) => (
          <div key={stat.cardFront} className="flex items-center gap-3 rounded-xl bg-card border border-border px-3.5 py-2.5">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{stat.cardFront}</p>
              <p className="text-[11px] text-foreground-muted">{stat.correct} correct • {stat.incorrect} incorrect</p>
            </div>
            <span
              className="text-[11px] font-semibold"
              style={{ color: stat.lastResponse === 'GOT_IT' || stat.lastResponse === 'PERFECT' ? LIME : undefined }}
            >
              {reviewLabel(stat.lastResponse)}
            </span>
          </div>
        ))
      )}

      <SectionTitle>Assignment history</SectionTitle>
      {assignments.length === 0 ? (
        <EmptyRow message="No assignments have been set." />
      ) : (
        assignments.map((assignment) => (
          <AssignmentHistoryRow
            key={assignment.id}
            assignment={assignment}
            attempts={studentResults.filter((result) => result.assignmentId === assignment.id)}
          />
        ))
      )}
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-card border border-border p-3">
      <p className="text-lg font-bold text-foreground">{value}</p>
      <p className="text-[11px] text-foreground-muted">{label}</p>
    </div>
  );
}

function AssignmentHistoryRow({ assignment, attempts }: { assignment: ClassroomAssignment; attempts: ClassroomResult[] }) {
  const best = attempts.filter(isScored).reduce<ClassroomResult | null>(
    (top, result) => (!top || (result.percentage ?? 0) > (top.percentage ?? 0) ? result : top),
    null,
  );
  const done = attempts.length > 0;
  const percent = best?.percentage ?? 0;
  const accent = best
    ? percent >= 80 ? LIME : percent >= 50 ? '#FFD60A' : DANGER
    : done ? LIME : isOverdue(assignment) ? DANGER : undefined;
  const label = best ? `${Math.trunc(percent)}%` : done ? 'Done' : isOverdue(assignment) ? 'Overdue' : 'Pending';

  return (
    <div className="rounded-xl bg-card border border-border p-3.5">
      <div className="flex items-center gap-3">
        <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: done ? accent : 'rgba(255,255,255,.2)' }} />
        <div className="flex-1 min-w-0">
          <p className="font-medium text-foreground truncate">{assignment.title}</p>
          <p className="text-[11px] text-foreground-muted">{assignment.deckName || assignmentTypeLabel(assignment.type)}</p>
        </div>
        <span className={`text-sm font-semibold ${accent ? '' : 'text-foreground-muted'}`} style={accent ? { color: accent } : undefined}>{label}</span>
      </div>
      {best && (
        <p className="text-[11px] text-foreground-muted mt-1.5">
          {best.score}/{best.total} correct • {formatDuration(best.timeSpentSeconds)} time taken
          {best.completedAt > 0 ? ` • ${formatShortDate(best.completedAt)}` : ''}
        </p>
      )}
    </div>
  );
}
