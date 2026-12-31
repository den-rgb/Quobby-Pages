'use client';

import { PremiumUpsell } from '@/components/premium-upsell';
import { useAuth } from '@/lib/auth';
import {
  assignmentTypeLabel,
  bestResultsByAssignment,
  buildMissingStudents,
  buildStudentSummaries,
  formatShortDate,
  isGraded,
  isOverdue,
  isReturned,
  isScored,
  visibleAssignments,
  type ClassroomAssignment,
  type ClassroomAssignmentType,
  type ClassroomDeck,
  type ClassroomMathsSubmission,
  type ClassroomMember,
  type ClassroomResult,
} from '@/lib/classroom';
import * as api from '@/lib/classroom-api';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Copy,
  GraduationCap,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  AssignWorkModal,
  EditAssignmentModal,
  InviteMemberModal,
  MathsGradingModal,
  MissingWorkModal,
  PublishDeckModal,
  type AssignWorkInput,
} from './classroom-dialogs';
import {
  ConfirmModal,
  DANGER,
  EmptyRow,
  ErrorBanner,
  hex,
  LIME,
  Loading,
  MATHS_BLUE,
  PremiumGate,
  PrimaryButton,
  QUIZ_PURPLE,
  RETURNED_ORANGE,
  SectionTitle,
  SegmentedTabs,
  SignInGate,
} from './ui';
import { useClassroom } from './use-classroom';

type TeacherTab = 'decks' | 'work' | 'students';
type StudentTab = 'work' | 'grades';

const TYPE_ACCENT: Record<ClassroomAssignmentType, string> = {
  quiz: QUIZ_PURPLE,
  maths: MATHS_BLUE,
  flashcards: LIME,
  typing: MATHS_BLUE,
};

export function ClassroomDetail({ classroomId }: { classroomId: string }) {
  const { user, loading: authLoading, hasBillingPremium: isPremium } = useAuth();
  const router = useRouter();
  const data = useClassroom(classroomId, { enabled: !!user, poll: true });
  const { classroom, members, decks, assignments, results, mathsSubmissions, reload } = data;
  const [teacherTab, setTeacherTab] = useState<TeacherTab>('decks');
  const [studentTab, setStudentTab] = useState<StudentTab>('work');
  const [now, setNow] = useState(() => Date.now());
  const [actionError, setActionError] = useState<string | null>(null);
  const [showPublish, setShowPublish] = useState(false);
  const [showAssign, setShowAssign] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showPremiumRequired, setShowPremiumRequired] = useState(false);
  const [showUpsell, setShowUpsell] = useState(false);
  const [editing, setEditing] = useState<ClassroomAssignment | null>(null);
  const [missingFor, setMissingFor] = useState<ClassroomAssignment | null>(null);
  const [grading, setGrading] = useState<ClassroomMathsSubmission | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const currentUserId = user?.id ?? '';
  const isTeacher = classroom
    ? classroom.role === 'teacher'
    : members.find((member) => member.userId === currentUserId)?.role === 'teacher';
  // A teacher whose Premium lapsed can still view grades, but can't manage the classroom.
  const teacherLocked = isTeacher && !isPremium;
  const completedIds = useMemo(
    () => new Set(results.filter((result) => result.userId === currentUserId).map((result) => result.assignmentId)),
    [currentUserId, results],
  );

  if (authLoading) return <Loading />;
  if (!user) return <SignInGate />;
  if (data.loading && !data.loaded) return <Loading />;
  if (!classroom && data.error) {
    return (
      <div className="max-w-md mx-auto px-6 py-24 text-center">
        <p className="text-foreground-muted">{data.error}</p>
        <Link href="/classroom" className="inline-block mt-5 text-accent">Back to classrooms</Link>
      </div>
    );
  }
  if (!isTeacher && !isPremium) return <PremiumGate />;

  const teacherAction = (action: () => void) => () => {
    if (teacherLocked) setShowPremiumRequired(true);
    else action();
  };

  const run = async (action: () => Promise<unknown>, onSuccess?: () => void) => {
    setActionError(null);
    try {
      await action();
      onSuccess?.();
      await reload(true);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Something went wrong. Try again.');
    }
  };

  const createAssignment = (input: AssignWorkInput) =>
    run(
      () => api.createAssignment({
        classroomId,
        deckId: input.deck?.id ?? null,
        title: input.title,
        instructions: input.instructions,
        type: input.type,
        questionCount: input.questionCount,
        dueDate: input.dueDate,
        maxAttempts: input.maxAttempts,
        customQuestions: input.customQuestions,
        mathsQuestions: input.mathsQuestions,
      }),
      () => setShowAssign(false),
    );

  const studentCount = members.filter((member) => member.role === 'student').length;

  return (
    <div className="max-w-3xl mx-auto px-6 py-8 space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/classroom" className="p-2 -ml-2 rounded-lg text-foreground-muted hover:text-foreground hover:bg-white/5" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-foreground truncate">{classroom?.name ?? 'Classroom'}</h1>
          <p className="text-xs text-foreground-muted">{isTeacher ? 'Teacher dashboard' : 'Student dashboard'}</p>
        </div>
        {isTeacher && (
          <>
            <button
              onClick={teacherAction(() => setShowAssign(true))}
              disabled={decks.length === 0}
              className="p-2 rounded-lg text-accent hover:bg-accent/10 disabled:opacity-35"
              aria-label="Assign work"
            >
              {teacherLocked ? <Lock className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
            </button>
            <button onClick={teacherAction(() => setConfirmDelete(true))} className="p-2 rounded-lg hover:bg-red-500/10" style={{ color: DANGER }} aria-label="Delete classroom">
              <Trash2 className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {teacherLocked && (
        <div className="rounded-2xl border border-yellow-400/25 bg-yellow-400/[0.06] p-4">
          <p className="text-sm font-semibold text-foreground">Premium subscription required</p>
          <p className="text-xs text-foreground-muted mt-1">Reactivate Premium to publish decks, assign work and invite students. You can still view grades and student progress.</p>
          <button onClick={() => setShowUpsell(true)} className="mt-3 px-4 py-2 rounded-xl bg-yellow-400 text-black text-sm font-semibold">Reactivate Premium</button>
        </div>
      )}

      {classroom && isTeacher && (
        <div className="flex items-center gap-3 rounded-2xl bg-card border border-border px-4 py-3">
          <div className="flex-1">
            <p className="text-[11px] text-foreground-muted">Join code</p>
            <p className="text-lg font-bold tracking-[0.25em] text-accent font-mono">{classroom.joinCode || '——'}</p>
          </div>
          <button
            onClick={teacherAction(() => {
              void navigator.clipboard.writeText(classroom.joinCode).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              });
            })}
            className="p-2 rounded-lg text-foreground-muted hover:text-foreground hover:bg-white/5"
            aria-label="Copy join code"
          >
            {copied ? <CheckCircle2 className="w-4 h-4 text-accent" /> : <Copy className="w-4 h-4" />}
          </button>
          <button
            onClick={teacherAction(() => void run(async () => {
              const code = await api.regenerateJoinCode(classroom.id);
              data.setState((current) => (current.classroom ? { ...current, classroom: { ...current.classroom, joinCode: code } } : current));
            }))}
            className="p-2 rounded-lg text-foreground-muted hover:text-foreground hover:bg-white/5"
            aria-label="Regenerate join code"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      )}

      {data.error && <ErrorBanner message={data.error} onDismiss={() => data.setError(null)} />}

      {actionError && (
        // Fixed above the modal layer (z-60) so errors from a form stay visible.
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] w-[min(28rem,calc(100%-2rem))] rounded-lg bg-background shadow-xl">
          <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />
        </div>
      )}

      {isTeacher ? (
        <SegmentedTabs
          tabs={[{ value: 'decks', label: 'Decks' }, { value: 'work', label: 'Work' }, { value: 'students', label: 'Students' }]}
          value={teacherTab}
          onChange={setTeacherTab}
        />
      ) : (
        <SegmentedTabs
          tabs={[{ value: 'work', label: 'Work' }, { value: 'grades', label: 'Grades' }]}
          value={studentTab}
          onChange={setStudentTab}
        />
      )}

      {isTeacher && teacherTab === 'decks' && (
        <DecksTab
          decks={decks}
          locked={teacherLocked}
          onPublish={teacherAction(() => setShowPublish(true))}
          onDelete={(deck) => teacherAction(() => void run(() => api.deleteDeck(deck.id)))()}
        />
      )}

      {((isTeacher && teacherTab === 'work') || (!isTeacher && studentTab === 'work')) && (
        <WorkTab
          classroomId={classroomId}
          now={now}
          isTeacher={isTeacher}
          currentUserId={currentUserId}
          assignments={assignments}
          decks={decks}
          members={members}
          results={results}
          mathsSubmissions={mathsSubmissions}
          completedIds={completedIds}
          studentCount={studentCount}
          locked={teacherLocked}
          onAssign={teacherAction(() => setShowAssign(true))}
          onEdit={(assignment) => teacherAction(() => setEditing(assignment))()}
          onDelete={(assignment) => teacherAction(() => void run(() => api.deleteAssignment(assignment.id)))()}
          onMissing={setMissingFor}
          onGrade={setGrading}
        />
      )}

      {isTeacher && teacherTab === 'students' && (
        <StudentsTab
          classroomId={classroomId}
          members={members}
          results={results}
          locked={teacherLocked}
          onInvite={teacherAction(() => setShowInvite(true))}
        />
      )}

      {!isTeacher && studentTab === 'grades' && (
        <GradesTab results={results} assignments={assignments} currentUserId={currentUserId} />
      )}

      {showPublish && (
        <PublishDeckModal
          onClose={() => setShowPublish(false)}
          onPublish={(deckId) => run(() => api.publishOwnDeck(classroomId, deckId), () => setShowPublish(false))}
        />
      )}
      {showAssign && <AssignWorkModal decks={decks} onClose={() => setShowAssign(false)} onCreate={createAssignment} />}
      {editing && (
        <EditAssignmentModal
          assignment={editing}
          onClose={() => setEditing(null)}
          onSave={(update) => run(() => api.updateAssignment(editing.id, update), () => setEditing(null))}
          onCloseNow={() => run(
            // Closes submissions immediately by moving the deadline to now.
            () => api.updateAssignment(editing.id, {
              title: editing.title,
              instructions: editing.instructions,
              dueDate: Date.now(),
              maxAttempts: editing.maxAttempts,
            }),
            () => setEditing(null),
          )}
        />
      )}
      {missingFor && (
        <MissingWorkModal
          assignment={missingFor}
          missing={buildMissingStudents(members, results, mathsSubmissions, missingFor.id)}
          onClose={() => setMissingFor(null)}
          onNudge={(userIds) => run(async () => {
            const sent = await api.nudgeStudents(missingFor.id, userIds);
            if (sent <= 0) throw new Error('Could not send the reminder.');
          }, () => setMissingFor(null))}
        />
      )}
      {showInvite && (
        <InviteMemberModal
          existingUserIds={new Set(members.map((member) => member.userId))}
          onClose={() => setShowInvite(false)}
          onInvite={(friend) => run(() => api.inviteMember(classroomId, friend), () => setShowInvite(false))}
        />
      )}
      {grading && (
        <MathsGradingModal
          submission={grading}
          assignment={assignments.find((assignment) => assignment.id === grading.assignmentId) ?? null}
          studentName={members.find((member) => member.userId === grading.userId)?.displayName ?? 'Student'}
          onClose={() => setGrading(null)}
          onGrade={(score, feedback) => run(() => api.gradeMaths(grading.id, score, feedback), () => setGrading(null))}
          onReturn={(feedback) => run(() => api.returnMaths(grading.id, feedback), () => setGrading(null))}
        />
      )}
      {confirmDelete && classroom && (
        <ConfirmModal
          title="Delete classroom?"
          message="This removes its decks, assignments and results for everyone."
          confirmLabel="Delete"
          danger
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            void api.deleteClassroom(classroom.id)
              .then(() => router.push('/classroom'))
              .catch((error: unknown) => setActionError(error instanceof Error ? error.message : 'Could not delete the classroom.'));
          }}
        />
      )}
      {showPremiumRequired && (
        <ConfirmModal
          title="Premium subscription required"
          message="Reactivate Premium to publish decks, assign work and invite students. You can still view grades and student progress."
          confirmLabel="Reactivate Premium"
          onClose={() => setShowPremiumRequired(false)}
          onConfirm={() => {
            setShowPremiumRequired(false);
            setShowUpsell(true);
          }}
        />
      )}
      {showUpsell && <PremiumUpsell onClose={() => setShowUpsell(false)} feature="The Classroom" />}
    </div>
  );
}

function DeckRow({ deck, trailing }: { deck: ClassroomDeck; trailing: React.ReactNode }) {
  const accent = hex(deck.colorHex);
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-card border border-border p-3.5">
      <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${accent}33` }}>
        <Layers className="w-5 h-5" style={{ color: accent }} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-foreground truncate">{deck.name}</p>
        <p className="text-xs text-foreground-muted">{deck.cardCount} cards</p>
      </div>
      {trailing}
    </div>
  );
}

function DecksTab({
  decks,
  locked,
  onPublish,
  onDelete,
}: {
  decks: ClassroomDeck[];
  locked: boolean;
  onPublish: () => void;
  onDelete: (deck: ClassroomDeck) => void;
}) {
  return (
    <div className="space-y-3">
      <PrimaryButton onClick={onPublish} className="w-full">
        {locked ? <Lock className="w-4 h-4" /> : <Plus className="w-4 h-4" />} Publish a deck
      </PrimaryButton>
      <p className="text-center text-xs text-foreground-muted">Create new decks in the Quobby app. They sync here automatically.</p>
      {decks.length === 0 ? (
        <EmptyRow message="Publish a deck so your students can study it." />
      ) : (
        decks.map((deck) => (
          <DeckRow
            key={deck.id}
            deck={deck}
            trailing={
              <button onClick={() => onDelete(deck)} className="p-2 rounded-lg text-foreground-muted hover:text-red-400 hover:bg-red-500/10" aria-label="Delete">
                <Trash2 className="w-4 h-4" />
              </button>
            }
          />
        ))
      )}
    </div>
  );
}

function WorkTab({
  classroomId,
  now,
  isTeacher,
  currentUserId,
  assignments,
  decks,
  members,
  results,
  mathsSubmissions,
  completedIds,
  studentCount,
  locked,
  onAssign,
  onEdit,
  onDelete,
  onMissing,
  onGrade,
}: {
  classroomId: string;
  now: number;
  isTeacher: boolean;
  currentUserId: string;
  assignments: ClassroomAssignment[];
  decks: ClassroomDeck[];
  members: ClassroomMember[];
  results: ClassroomResult[];
  mathsSubmissions: ClassroomMathsSubmission[];
  completedIds: Set<string>;
  studentCount: number;
  locked: boolean;
  onAssign: () => void;
  onEdit: (assignment: ClassroomAssignment) => void;
  onDelete: (assignment: ClassroomAssignment) => void;
  onMissing: (assignment: ClassroomAssignment) => void;
  onGrade: (submission: ClassroomMathsSubmission) => void;
}) {
  // Expired assignments leave the student's work list but remain in the
  // teacher's assignment list and analytics.
  const visible = visibleAssignments(
    assignments,
    isTeacher,
    now,
    new Set(mathsSubmissions.filter((s) => isReturned(s) && s.userId === currentUserId).map((s) => s.assignmentId)),
  );
  const titleFor = (assignmentId: string) => assignments.find((a) => a.id === assignmentId)?.title ?? 'Maths task';
  const nameFor = (userId: string) => members.find((m) => m.userId === userId)?.displayName ?? 'Student';
  const awaitingRevision = mathsSubmissions.filter(isReturned);
  const pending = mathsSubmissions.filter((s) => !isGraded(s) && !isReturned(s));

  return (
    <div className="space-y-3">
      {isTeacher && (
        <PrimaryButton onClick={onAssign} className="w-full">
          {locked ? <Lock className="w-4 h-4" /> : <ClipboardList className="w-4 h-4" />} Assign work
        </PrimaryButton>
      )}

      {isTeacher && awaitingRevision.length > 0 && (
        <>
          <SectionTitle>Awaiting revision</SectionTitle>
          {awaitingRevision.map((submission) => (
            <div key={submission.id} className="flex items-center gap-3 rounded-2xl p-3.5" style={{ background: `${RETURNED_ORANGE}14` }}>
              <span className="text-xl">↩️</span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-foreground truncate">{titleFor(submission.assignmentId)}</p>
                <p className="text-xs text-foreground-muted">{nameFor(submission.userId)}</p>
              </div>
              <span className="text-xs font-semibold" style={{ color: RETURNED_ORANGE }}>Returned</span>
            </div>
          ))}
        </>
      )}

      {isTeacher && pending.length > 0 && (
        <>
          <SectionTitle>Maths work to grade</SectionTitle>
          {pending.map((submission) => (
            <button
              key={submission.id}
              onClick={() => onGrade(submission)}
              className="w-full flex items-center gap-3 rounded-2xl p-3.5 text-left hover:brightness-110"
              style={{ background: `${MATHS_BLUE}14` }}
            >
              <span className="w-10 h-10 rounded-full flex items-center justify-center font-bold" style={{ background: `${MATHS_BLUE}2E`, color: MATHS_BLUE }}>∑</span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-foreground truncate">{titleFor(submission.assignmentId)}</p>
                <p className="text-xs text-foreground-muted">{nameFor(submission.userId)}</p>
              </div>
              <span className="text-xs font-semibold" style={{ color: MATHS_BLUE }}>Grade</span>
            </button>
          ))}
        </>
      )}

      <SectionTitle>{isTeacher ? 'Assignments' : 'Due work'}</SectionTitle>
      {visible.length === 0 ? (
        <EmptyRow message={isTeacher ? 'No assignments yet. Assign a quiz or study method.' : 'Nothing assigned yet. Check back soon.'} />
      ) : (
        visible.map((assignment) => (
          <AssignmentRow
            key={assignment.id}
            classroomId={classroomId}
            assignment={assignment}
            now={now}
            isTeacher={isTeacher}
            completed={completedIds.has(assignment.id)}
            mathsSubmission={mathsSubmissions.find((s) => s.assignmentId === assignment.id && s.userId === currentUserId) ?? null}
            completedCount={new Set(results.filter((r) => r.assignmentId === assignment.id).map((r) => r.userId)).size}
            studentCount={studentCount}
            missingCount={buildMissingStudents(members, results, mathsSubmissions, assignment.id).length}
            onEdit={() => onEdit(assignment)}
            onDelete={() => onDelete(assignment)}
            onMissing={() => onMissing(assignment)}
          />
        ))
      )}

      {!isTeacher && (
        <>
          <SectionTitle>Classroom decks</SectionTitle>
          {decks.length === 0 ? (
            <EmptyRow message="No decks published yet." />
          ) : (
            decks.map((deck) => (
              <DeckRow
                key={deck.id}
                deck={deck}
                trailing={
                  <div className="flex gap-1.5">
                    <Link href={`/classroom/${classroomId}/study/${deck.id}?mode=flashcards`} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.06] text-foreground hover:bg-white/10">Flashcards</Link>
                    <Link href={`/classroom/${classroomId}/study/${deck.id}?mode=typing`} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.06] text-foreground hover:bg-white/10">Typing</Link>
                  </div>
                }
              />
            ))
          )}
        </>
      )}
    </div>
  );
}

function AssignmentRow({
  classroomId,
  assignment,
  now,
  isTeacher,
  completed,
  mathsSubmission,
  completedCount,
  studentCount,
  missingCount,
  onEdit,
  onDelete,
  onMissing,
}: {
  classroomId: string;
  assignment: ClassroomAssignment;
  now: number;
  isTeacher: boolean;
  completed: boolean;
  mathsSubmission: ClassroomMathsSubmission | null;
  completedCount: number;
  studentCount: number;
  missingCount: number;
  onEdit: () => void;
  onDelete: () => void;
  onMissing: () => void;
}) {
  const accent = TYPE_ACCENT[assignment.type];
  const overdue = isOverdue(assignment, now) && !completed;
  const Icon = assignment.type === 'quiz' ? ClipboardList : assignment.type === 'flashcards' ? Layers : GraduationCap;

  const action = (() => {
    switch (assignment.type) {
      case 'quiz':
        return { href: `/classroom/${classroomId}/quiz/${assignment.id}`, label: completed ? 'Retake quiz' : 'Start quiz' };
      case 'maths':
        return {
          href: `/classroom/${classroomId}/maths/${assignment.id}`,
          label: !mathsSubmission ? 'Start maths task' : isReturned(mathsSubmission) ? 'Revise maths task' : 'View maths task',
        };
      case 'flashcards':
        return assignment.deckId ? { href: `/classroom/${classroomId}/study/${assignment.deckId}?mode=flashcards`, label: 'Open flashcards' } : null;
      case 'typing':
        return assignment.deckId ? { href: `/classroom/${classroomId}/study/${assignment.deckId}?mode=typing`, label: 'Open typing practice' } : null;
    }
  })();

  return (
    <div className="rounded-2xl bg-card border p-3.5" style={{ borderColor: overdue ? `${DANGER}80` : `${accent}33` }}>
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${accent}33` }}>
          <Icon className="w-5 h-5" style={{ color: accent }} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-foreground">{assignment.title}</p>
          <p className="text-xs text-foreground-muted truncate">
            {assignmentTypeLabel(assignment.type)}{assignment.deckName ? ` • ${assignment.deckName}` : ''}
          </p>
          {assignment.type === 'maths' && !isTeacher && (
            <p
              className="text-[11px]"
              style={{ color: !mathsSubmission ? undefined : isReturned(mathsSubmission) ? RETURNED_ORANGE : LIME }}
            >
              {!mathsSubmission ? 'Not submitted' : isReturned(mathsSubmission) ? 'Needs revision' : 'Submitted for grading'}
            </p>
          )}
          {assignment.instructions && <p className="text-[11px] text-foreground-muted line-clamp-3 mt-0.5">{assignment.instructions}</p>}
        </div>
        {isTeacher ? (
          <div className="flex">
            <button onClick={onEdit} className="p-2 rounded-lg text-foreground-muted hover:text-foreground hover:bg-white/5" aria-label="Edit"><Pencil className="w-4 h-4" /></button>
            <button onClick={onDelete} className="p-2 rounded-lg text-foreground-muted hover:text-red-400 hover:bg-red-500/10" aria-label="Delete"><Trash2 className="w-4 h-4" /></button>
          </div>
        ) : completed ? (
          <CheckCircle2 className="w-5 h-5 text-accent shrink-0" aria-label="Completed" />
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 mt-2.5 text-[11px] text-foreground-muted">
        {assignment.dueDate !== null && (
          <span className="inline-flex items-center gap-1" style={overdue ? { color: DANGER } : undefined}>
            <CalendarDays className="w-3.5 h-3.5" />
            {overdue ? 'Overdue: ' : 'Due: '}{formatShortDate(assignment.dueDate)}
          </span>
        )}
        {isTeacher ? (
          <>
            {missingCount > 0 && (
              <button onClick={onMissing} className="inline-flex items-center gap-1 hover:underline" style={{ color: RETURNED_ORANGE }}>
                <UserPlus className="w-3.5 h-3.5" /> {missingCount} missing
              </button>
            )}
            <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" /> {completedCount}/{studentCount} done</span>
          </>
        ) : assignment.questionCount > 0 ? (
          <span>{assignment.questionCount} questions</span>
        ) : null}
      </div>

      {!isTeacher && action && (
        <Link
          href={action.href}
          className="mt-3 flex justify-center rounded-xl py-2.5 text-sm font-medium"
          style={{ background: accent, color: assignment.type === 'flashcards' ? '#000' : '#fff' }}
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

function StudentsTab({
  classroomId,
  members,
  results,
  locked,
  onInvite,
}: {
  classroomId: string;
  members: ClassroomMember[];
  results: ClassroomResult[];
  locked: boolean;
  onInvite: () => void;
}) {
  const summaries = buildStudentSummaries(members, results);
  return (
    <div className="space-y-3">
      <PrimaryButton onClick={onInvite} className="w-full">
        {locked ? <Lock className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />} Invite from friends
      </PrimaryButton>
      {summaries.length === 0 ? (
        <EmptyRow message="No students have joined yet. Share the join code." />
      ) : (
        summaries.map((summary) => (
          <Link
            key={summary.member.userId}
            href={`/classroom/${classroomId}/students/${summary.member.userId}`}
            className="flex items-center gap-3 rounded-2xl bg-card border border-border p-3.5 hover:bg-card-hover transition-colors"
          >
            <span className="w-11 h-11 rounded-full bg-white/[0.06] flex items-center justify-center text-xl">{summary.member.avatarEmoji}</span>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-foreground truncate">{summary.member.displayName}</p>
              <p className="text-xs text-foreground-muted">{summary.completedAssignments} done • {summary.averagePercentage}% avg</p>
            </div>
            <ArrowRight className="w-4 h-4 text-foreground-muted" />
          </Link>
        ))
      )}
    </div>
  );
}

function GradesTab({
  results,
  assignments,
  currentUserId,
}: {
  results: ClassroomResult[];
  assignments: ClassroomAssignment[];
  currentUserId: string;
}) {
  const mine = results.filter((result) => result.userId === currentUserId);
  const best = bestResultsByAssignment(mine);
  if (best.length === 0) return <EmptyRow message="No grades yet. Complete an assignment to see it here." />;
  return (
    <div className="space-y-3">
      {best.map((result) => {
        const scored = isScored(result);
        const attempts = mine.filter((item) => item.assignmentId === result.assignmentId).length;
        return (
          <div key={result.id} className="flex items-center gap-3 rounded-2xl bg-card border border-border p-3.5">
            <span
              className={`w-12 h-12 rounded-full flex items-center justify-center text-[13px] font-bold ${scored ? 'bg-accent/15 text-accent' : 'bg-white/[0.06] text-foreground-muted'}`}
            >
              {scored ? `${Math.trunc(result.percentage ?? 0)}%` : '✓'}
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-foreground truncate">{assignments.find((a) => a.id === result.assignmentId)?.title ?? 'Assignment'}</p>
              <p className="text-xs text-foreground-muted">{scored ? `${result.score}/${result.total} correct` : 'Completed'}</p>
              {attempts > 1 && <p className="text-[11px] text-foreground-muted">Best of your attempts</p>}
            </div>
            {result.completedAt > 0 && <span className="text-[11px] text-foreground-muted">{formatShortDate(result.completedAt)}</span>}
          </div>
        );
      })}
    </div>
  );
}
