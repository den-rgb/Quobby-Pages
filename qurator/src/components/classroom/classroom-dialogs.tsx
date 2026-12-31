'use client';

import {
  ASSIGNMENT_TYPES,
  dueDateFromInput,
  dueDateToInput,
  formatShortDate,
  mathsQuestions as assignmentMathsQuestions,
  submissionAnswer,
  submissionWorking,
  type ClassroomAssignment,
  type ClassroomAssignmentType,
  type ClassroomCard,
  type ClassroomCustomQuestion,
  type ClassroomDeck,
  type ClassroomMathsSubmission,
  type ClassroomMember,
} from '@/lib/classroom';
import * as api from '@/lib/classroom-api';
import { CheckCircle2, Layers, Loader2, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { WorkingView } from './work-it-out';
import {
  AttemptsPicker,
  ConfirmModal,
  DANGER,
  ErrorBanner,
  Field,
  GhostButton,
  inputClass,
  MATHS_BLUE,
  Modal,
  PrimaryButton,
  QUIZ_PURPLE,
} from './ui';

function DueDateField({ value, onChange }: { value: number | null; onChange: (value: number | null) => void }) {
  return (
    <div className="flex items-center gap-2">
      <p className="flex-1 text-xs text-foreground-muted">{value !== null ? `Due ${formatShortDate(value)}` : 'No due date'}</p>
      <input
        type="date"
        aria-label="Pick date"
        value={dueDateToInput(value)}
        onChange={(event) => onChange(dueDateFromInput(event.target.value))}
        className="rounded-lg border border-border bg-white/[0.04] px-2 py-1.5 text-xs text-foreground outline-none focus:border-accent [color-scheme:dark]"
      />
      {value !== null && (
        <button type="button" onClick={() => onChange(null)} className="text-xs text-foreground-muted hover:text-foreground">Clear</button>
      )}
    </div>
  );
}

export function PublishDeckModal({ onClose, onPublish }: { onClose: () => void; onPublish: (deckId: string) => Promise<void> }) {
  const [decks, setDecks] = useState<api.OwnDeck[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.fetchOwnDecks().then(setDecks).catch((loadError: unknown) => {
      setDecks([]);
      setError(loadError instanceof Error ? loadError.message : 'Could not load your flashcard decks.');
    });
  }, []);

  return (
    <Modal
      title="Publish a deck"
      onClose={onClose}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancel</GhostButton>
          <PrimaryButton
            disabled={!selected || busy}
            onClick={async () => {
              if (!selected) return;
              setBusy(true);
              await onPublish(selected);
              setBusy(false);
            }}
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Publish
          </PrimaryButton>
        </>
      }
    >
      {decks === null ? (
        <div className="py-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-accent" /></div>
      ) : decks.length === 0 ? (
        <p className="text-sm text-foreground-muted">Create a deck in Flashcards first, then publish it here.</p>
      ) : (
        <div className="space-y-2">
          {decks.map((deck) => (
            <button
              key={deck.id}
              onClick={() => setSelected(deck.id)}
              className={`w-full flex items-center gap-3 rounded-xl px-3 py-3 text-left ${selected === deck.id ? 'bg-accent/15' : 'bg-white/[0.04] hover:bg-white/[0.07]'}`}
            >
              <Layers className="w-4 h-4 text-accent shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{deck.name}</p>
                {deck.description && <p className="text-[11px] text-foreground-muted truncate">{deck.description}</p>}
              </div>
              {selected === deck.id && <CheckCircle2 className="w-4 h-4 text-accent" />}
            </button>
          ))}
        </div>
      )}
      {error && <div className="mt-3"><ErrorBanner message={error} /></div>}
    </Modal>
  );
}

export interface AssignWorkInput {
  deck: ClassroomDeck | null;
  title: string;
  instructions: string;
  type: ClassroomAssignmentType;
  questionCount: number;
  dueDate: number | null;
  maxAttempts: number | null;
  customQuestions: ClassroomCustomQuestion[] | null;
  mathsQuestions: ClassroomCard[] | null;
}

export function AssignWorkModal({
  decks,
  onClose,
  onCreate,
}: {
  decks: ClassroomDeck[];
  onClose: () => void;
  onCreate: (input: AssignWorkInput) => Promise<void>;
}) {
  const [deckId, setDeckId] = useState<string | null>(decks[0]?.id ?? null);
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [type, setType] = useState<ClassroomAssignmentType>('quiz');
  const [questionCount, setQuestionCount] = useState('10');
  const [dueDate, setDueDate] = useState<number | null>(null);
  const [maxAttempts, setMaxAttempts] = useState(0);
  const [useCustom, setUseCustom] = useState(false);
  const [custom, setCustom] = useState<ClassroomCustomQuestion[]>([]);
  const [maths, setMaths] = useState<ClassroomCard[]>([]);
  const [editor, setEditor] = useState<'custom' | 'maths' | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedDeck = decks.find((deck) => deck.id === deckId) ?? null;
  const usesCustomQuiz = type === 'quiz' && useCustom;
  const needsDeck = type !== 'maths' && !usesCustomQuiz;
  const quizDeckTooSmall = type === 'quiz' && !usesCustomQuiz && (selectedDeck?.cardCount ?? 0) < 2;
  const canSubmit = title.trim() !== ''
    && (!needsDeck || selectedDeck !== null)
    && !quizDeckTooSmall
    && (!usesCustomQuiz || custom.length > 0)
    && (type !== 'maths' || maths.length > 0);

  const submit = async () => {
    if (!canSubmit || busy) return;
    setBusy(true);
    await onCreate({
      deck: needsDeck ? selectedDeck : null,
      title,
      instructions,
      type,
      questionCount: usesCustomQuiz ? custom.length : type === 'quiz' ? Number(questionCount) || 0 : 0,
      dueDate,
      maxAttempts: maxAttempts > 0 ? maxAttempts : null,
      customQuestions: usesCustomQuiz ? custom : null,
      mathsQuestions: type === 'maths' ? maths : null,
    });
    setBusy(false);
  };

  return (
    <>
      <Modal
        title="Assign work"
        onClose={onClose}
        footer={
          <>
            <GhostButton onClick={onClose}>Cancel</GhostButton>
            <PrimaryButton disabled={!canSubmit || busy} onClick={() => void submit()}>
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Assign
            </PrimaryButton>
          </>
        }
      >
        <div className="space-y-4">
          {needsDeck && (
            <div>
              <p className="text-xs text-foreground-muted mb-1.5">Deck</p>
              {decks.length === 0 ? (
                <p className="text-xs text-foreground-faint">Publish a deck so your students can study it.</p>
              ) : (
                <div className="space-y-1.5">
                  {decks.map((deck) => (
                    <button
                      key={deck.id}
                      type="button"
                      onClick={() => setDeckId(deck.id)}
                      className={`w-full flex items-center rounded-lg px-3 py-2 text-left text-sm ${deckId === deck.id ? 'bg-accent/15 text-foreground' : 'bg-white/[0.04] text-foreground-muted hover:text-foreground'}`}
                    >
                      <span className="flex-1 truncate">{deck.name}</span>
                      {deckId === deck.id && <CheckCircle2 className="w-4 h-4 text-accent" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <Field label="Title">
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={inputClass} />
          </Field>

          <div>
            <p className="text-xs text-foreground-muted mb-1.5">Study method</p>
            <div className="grid grid-cols-4 gap-2">
              {ASSIGNMENT_TYPES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setType(option.value);
                    if (option.value !== 'quiz') setUseCustom(false);
                  }}
                  className={`rounded-lg py-2 text-xs ${type === option.value ? 'bg-accent/15 text-accent font-semibold' : 'bg-white/[0.04] text-foreground-muted hover:text-foreground'}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {type === 'quiz' && (
            <div className="space-y-3">
              <label className="flex items-center justify-between text-sm text-foreground">
                Write my own questions
                <input type="checkbox" checked={useCustom} onChange={(e) => setUseCustom(e.target.checked)} className="w-4 h-4 accent-[var(--color-accent)]" />
              </label>
              {useCustom ? (
                <button type="button" onClick={() => setEditor('custom')} className="text-sm font-semibold" style={{ color: QUIZ_PURPLE }}>
                  {custom.length} custom questions
                </button>
              ) : (
                <>
                  <Field label="Questions">
                    <input
                      inputMode="numeric"
                      value={questionCount}
                      onChange={(e) => setQuestionCount(e.target.value.replace(/\D/g, '').slice(0, 2))}
                      className={inputClass}
                    />
                  </Field>
                  {quizDeckTooSmall && (
                    <p className="text-[11px]" style={{ color: DANGER }}>A quiz needs at least 2 cards. Pick a larger deck or use flashcards.</p>
                  )}
                </>
              )}
              <AttemptsPicker value={maxAttempts} onChange={setMaxAttempts} />
            </div>
          )}

          {type === 'maths' && (
            <div>
              <button type="button" onClick={() => setEditor('maths')} className="text-sm font-semibold" style={{ color: MATHS_BLUE }}>
                {maths.length} equations
              </button>
              <p className="text-[11px] text-foreground-muted mt-1">Publish equations and their answers. Students answer and can show their working.</p>
            </div>
          )}

          <Field label="Instructions (optional)">
            <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={2} className={inputClass} />
          </Field>

          <DueDateField value={dueDate} onChange={setDueDate} />
        </div>
      </Modal>

      {editor === 'custom' && (
        <CustomQuestionsEditor initial={custom} onClose={() => setEditor(null)} onSave={(value) => { setCustom(value); setEditor(null); }} />
      )}
      {editor === 'maths' && (
        <MathsQuestionsEditor initial={maths} onClose={() => setEditor(null)} onSave={(value) => { setMaths(value); setEditor(null); }} />
      )}
    </>
  );
}

interface QuizDraft {
  id: string;
  text: string;
  options: string[];
  correctIndex: number;
}

const draftValid = (draft: QuizDraft) =>
  draft.text.trim() !== '' && draft.options.every((option) => option.trim() !== '') && draft.correctIndex >= 0 && draft.correctIndex <= 3;

function CustomQuestionsEditor({
  initial,
  onClose,
  onSave,
}: {
  initial: ClassroomCustomQuestion[];
  onClose: () => void;
  onSave: (questions: ClassroomCustomQuestion[]) => void;
}) {
  const newDraft = (): QuizDraft => ({ id: crypto.randomUUID(), text: '', options: ['', '', '', ''], correctIndex: 0 });
  const [drafts, setDrafts] = useState<QuizDraft[]>(() => {
    const seeded = initial.map((question) => ({
      id: crypto.randomUUID(),
      text: question.front,
      options: [0, 1, 2, 3].map((i) => question.options[i] ?? ''),
      correctIndex: Math.min(3, Math.max(0, question.correct_index)),
    }));
    return seeded.length > 0 ? seeded : [newDraft()];
  });
  const valid = drafts.filter(draftValid);
  const update = (index: number, change: Partial<QuizDraft>) =>
    setDrafts((current) => current.map((draft, i) => (i === index ? { ...draft, ...change } : draft)));

  return (
    <Modal
      title="Custom Questions"
      wide
      onClose={onClose}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancel</GhostButton>
          <PrimaryButton
            disabled={valid.length === 0}
            onClick={() => onSave(valid.map((draft) => ({
              front: draft.text.trim(),
              back: draft.options[draft.correctIndex]!.trim(),
              options: draft.options.map((option) => option.trim()),
              correct_index: draft.correctIndex,
            })))}
          >
            Save
          </PrimaryButton>
        </>
      }
    >
      <div className="space-y-3">
        {drafts.map((draft, index) => (
          <div key={draft.id} className="rounded-xl bg-white/[0.04] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs text-foreground-muted">Question {index + 1}</p>
              <button onClick={() => setDrafts((current) => current.filter((_, i) => i !== index))} className="text-xs" style={{ color: DANGER }}>Remove</button>
            </div>
            <textarea
              value={draft.text}
              onChange={(e) => update(index, { text: e.target.value })}
              placeholder="Type the question"
              rows={2}
              className={inputClass}
            />
            {draft.options.map((option, optionIndex) => (
              <div key={optionIndex} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`correct-${draft.id}`}
                  checked={draft.correctIndex === optionIndex}
                  onChange={() => update(index, { correctIndex: optionIndex })}
                  aria-label={`Mark answer ${optionIndex + 1} correct`}
                  className="w-4 h-4 accent-[var(--color-accent)]"
                />
                <input
                  value={option}
                  onChange={(e) => update(index, { options: draft.options.map((value, i) => (i === optionIndex ? e.target.value : value)) })}
                  placeholder={`Answer ${optionIndex + 1}`}
                  className={inputClass}
                />
              </div>
            ))}
          </div>
        ))}
        <button onClick={() => setDrafts((current) => [...current, newDraft()])} className="text-sm text-accent">+ Add question</button>
      </div>
    </Modal>
  );
}

function MathsQuestionsEditor({
  initial,
  onClose,
  onSave,
}: {
  initial: ClassroomCard[];
  onClose: () => void;
  onSave: (questions: ClassroomCard[]) => void;
}) {
  const newDraft = () => ({ id: crypto.randomUUID(), equation: '', answer: '' });
  const [drafts, setDrafts] = useState(() => {
    const seeded = initial.map((card) => ({ id: crypto.randomUUID(), equation: card.front, answer: card.back }));
    return seeded.length > 0 ? seeded : [newDraft()];
  });
  const valid = drafts.filter((draft) => draft.equation.trim() !== '' && draft.answer.trim() !== '');
  const update = (index: number, change: Partial<{ equation: string; answer: string }>) =>
    setDrafts((current) => current.map((draft, i) => (i === index ? { ...draft, ...change } : draft)));

  return (
    <Modal
      title="Maths Equations"
      onClose={onClose}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancel</GhostButton>
          <PrimaryButton
            disabled={valid.length === 0}
            onClick={() => onSave(valid.map((draft) => ({ front: draft.equation.trim(), back: draft.answer.trim(), example: '' })))}
          >
            Save
          </PrimaryButton>
        </>
      }
    >
      <div className="space-y-3">
        {drafts.map((draft, index) => (
          <div key={draft.id} className="rounded-xl bg-white/[0.04] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs text-foreground-muted">Equation {index + 1}</p>
              <button onClick={() => setDrafts((current) => current.filter((_, i) => i !== index))} className="text-xs" style={{ color: DANGER }}>Remove</button>
            </div>
            <input value={draft.equation} onChange={(e) => update(index, { equation: e.target.value })} placeholder="e.g. 2x + 3 = 9" className={inputClass} />
            <input value={draft.answer} onChange={(e) => update(index, { answer: e.target.value })} placeholder="Answer, e.g. x = 3" className={inputClass} />
          </div>
        ))}
        <button onClick={() => setDrafts((current) => [...current, newDraft()])} className="text-sm text-accent">+ Add equation</button>
      </div>
    </Modal>
  );
}

export function EditAssignmentModal({
  assignment,
  onClose,
  onSave,
  onCloseNow,
}: {
  assignment: ClassroomAssignment;
  onClose: () => void;
  onSave: (update: { title: string; instructions: string; dueDate: number | null; maxAttempts: number | null }) => Promise<void>;
  onCloseNow: () => Promise<void>;
}) {
  const [title, setTitle] = useState(assignment.title);
  const [instructions, setInstructions] = useState(assignment.instructions);
  const [dueDate, setDueDate] = useState(assignment.dueDate);
  const [maxAttempts, setMaxAttempts] = useState(assignment.maxAttempts ?? 0);
  const [confirmClose, setConfirmClose] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <Modal
        title="Edit assignment"
        onClose={onClose}
        footer={
          <>
            <GhostButton onClick={onClose}>Cancel</GhostButton>
            <PrimaryButton
              disabled={!title.trim() || busy}
              onClick={async () => {
                setBusy(true);
                await onSave({ title: title.trim(), instructions: instructions.trim(), dueDate, maxAttempts: maxAttempts > 0 ? maxAttempts : null });
                setBusy(false);
              }}
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Save
            </PrimaryButton>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Title">
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={inputClass} />
          </Field>
          <Field label="Instructions (optional)">
            <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={2} className={inputClass} />
          </Field>
          {assignment.type === 'quiz' && <AttemptsPicker value={maxAttempts} onChange={setMaxAttempts} />}
          <DueDateField value={dueDate} onChange={setDueDate} />
          <button onClick={() => setConfirmClose(true)} className="text-sm" style={{ color: DANGER }}>Close submissions now</button>
        </div>
      </Modal>
      {confirmClose && (
        <ConfirmModal
          title="Close submissions?"
          message="Students will no longer be able to submit this task."
          confirmLabel="Close now"
          danger
          onClose={() => setConfirmClose(false)}
          onConfirm={() => {
            setConfirmClose(false);
            void onCloseNow();
          }}
        />
      )}
    </>
  );
}

export function MissingWorkModal({
  assignment,
  missing,
  onClose,
  onNudge,
}: {
  assignment: ClassroomAssignment;
  missing: ClassroomMember[];
  onClose: () => void;
  onNudge: (userIds: string[]) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title="Missing work"
      onClose={onClose}
      footer={
        <>
          <GhostButton onClick={onClose}>Done</GhostButton>
          <PrimaryButton
            disabled={missing.length === 0 || busy}
            onClick={async () => {
              setBusy(true);
              await onNudge(missing.map((member) => member.userId));
              setBusy(false);
            }}
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Send reminder to {missing.length}
          </PrimaryButton>
        </>
      }
    >
      <p className="font-semibold text-foreground">{assignment.title}</p>
      <p className="text-xs text-foreground-muted mt-1">{missing.length} students have not submitted</p>
      <ul className="mt-3 space-y-2">
        {missing.map((member) => (
          <li key={member.userId} className="flex items-center gap-2 text-sm text-foreground">
            <span className="text-lg">{member.avatarEmoji}</span>
            {member.displayName}
          </li>
        ))}
      </ul>
    </Modal>
  );
}

export function InviteMemberModal({
  existingUserIds,
  onClose,
  onInvite,
}: {
  existingUserIds: Set<string>;
  onClose: () => void;
  onInvite: (friend: api.MutualFriend) => Promise<void>;
}) {
  const [friends, setFriends] = useState<api.MutualFriend[] | null>(null);
  // null when the Premium lookup failed; the server still rejects non-Premium invitees.
  const [premiumIds, setPremiumIds] = useState<Set<string> | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const list = await api.fetchMutualFriends().catch(() => []);
      const premium = await api.fetchPremiumUserIds(list.map((friend) => friend.id));
      if (!active) return;
      setFriends(list);
      setPremiumIds(premium);
    })();
    return () => { active = false; };
  }, []);

  return (
    <Modal title="Invite a friend" onClose={onClose} footer={<PrimaryButton onClick={onClose}>Done</PrimaryButton>}>
      {friends === null ? (
        <div className="py-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-accent" /></div>
      ) : friends.length === 0 ? (
        <p className="text-sm text-foreground-muted">Add friends in Discover first, then invite them here.</p>
      ) : (
        <div className="space-y-2">
          {friends.map((friend) => {
            const alreadyIn = existingUserIds.has(friend.id);
            // Students need Premium to take part in The Classroom.
            const hasPremium = premiumIds?.has(friend.id.toLowerCase()) ?? true;
            const blocked = !alreadyIn && !hasPremium;
            return (
              <button
                key={friend.id}
                disabled={alreadyIn || blocked || busyId !== null}
                onClick={async () => {
                  setBusyId(friend.id);
                  await onInvite(friend);
                  setBusyId(null);
                }}
                className={`w-full flex items-center gap-3 rounded-xl bg-white/[0.04] px-3 py-3 text-left ${blocked ? 'opacity-50' : 'hover:bg-white/[0.07]'} disabled:cursor-default`}
              >
                <span className="text-xl">{friend.avatarEmoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground truncate">{friend.displayName}</p>
                  {blocked && <p className="text-[11px] text-foreground-muted">Premium subscription required</p>}
                </div>
                {busyId === friend.id ? (
                  <Loader2 className="w-4 h-4 animate-spin text-accent" />
                ) : blocked ? (
                  <Lock className="w-4 h-4 text-foreground-muted" />
                ) : (
                  <span className={`text-xs font-semibold ${alreadyIn ? 'text-foreground-muted' : 'text-accent'}`}>{alreadyIn ? 'Added' : 'Invite'}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

export function MathsGradingModal({
  submission,
  assignment,
  studentName,
  onClose,
  onGrade,
  onReturn,
}: {
  submission: ClassroomMathsSubmission;
  assignment: ClassroomAssignment | null;
  studentName: string;
  onClose: () => void;
  onGrade: (score: number, feedback: string) => Promise<void>;
  onReturn: (feedback: string) => Promise<void>;
}) {
  const questions = assignment ? assignmentMathsQuestions(assignment) : [];
  const total = Math.max(submission.total, questions.length);
  const [feedback, setFeedback] = useState('');
  const [ticked, setTicked] = useState<boolean[]>(() => questions.map(() => false));
  const [busy, setBusy] = useState(false);
  const score = ticked.filter(Boolean).length;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    await action();
    setBusy(false);
  };

  return (
    <Modal
      title="Grade maths work"
      wide
      onClose={onClose}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancel</GhostButton>
          <button
            disabled={busy}
            onClick={() => void run(() => onReturn(feedback))}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-40"
            style={{ color: MATHS_BLUE, background: `${MATHS_BLUE}1A` }}
          >
            Return for revision
          </button>
          <PrimaryButton disabled={busy} onClick={() => void run(() => onGrade(score, feedback))}>
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Grade
          </PrimaryButton>
        </>
      }
    >
      <p className="font-semibold text-foreground">{studentName}</p>
      <p className="text-xs text-foreground-muted">{assignment?.title ?? 'Maths task'}</p>
      <div className="mt-3 space-y-2.5">
        {questions.map((question, index) => (
          <div key={index} className="rounded-xl bg-white/[0.04] p-3">
            <div className="flex items-center gap-2">
              <p className="flex-1 font-semibold text-foreground">{index + 1}. {question.front}</p>
              <label className={`flex items-center gap-1.5 text-xs font-semibold ${ticked[index] ? 'text-accent' : 'text-foreground-muted'}`}>
                <input
                  type="checkbox"
                  checked={ticked[index] ?? false}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setTicked((current) => questions.map((_, i) => (i === index ? checked : (current[i] ?? false))));
                  }}
                  className="w-4 h-4 accent-[var(--color-accent)]"
                />
                Correct
              </label>
            </div>
            <p className="text-sm text-foreground mt-1">Student answer: {submissionAnswer(submission, index) || '—'}</p>
            <p className="text-sm text-accent">Published answer: {question.back}</p>
            <WorkingView working={submissionWorking(submission, index)} />
          </div>
        ))}
      </div>
      <div className="mt-3">
        <Field label="Feedback (optional)">
          <textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={2} className={inputClass} />
        </Field>
      </div>
      <p className="mt-3 font-semibold text-foreground">{score}/{total} correct</p>
    </Modal>
  );
}
