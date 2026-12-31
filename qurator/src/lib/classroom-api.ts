'use client';

// The Classroom Supabase client for the web. Mirrors the endpoints, columns and
// RPCs used by SupabaseManager on iOS/Android so all three stay in sync.
// Authorisation lives server-side (RLS + SECURITY DEFINER RPCs).

import { createClient } from '@/lib/supabase/client';
import {
  assignmentFromRow,
  cardResponseFromRow,
  classroomFromRow,
  deckFromRow,
  generateJoinCode,
  MAX_CLASSROOM_DECK_CARDS,
  mathsSubmissionFromRow,
  memberFromRow,
  parseRole,
  resultFromRow,
  rgbToHex,
  studySessionFromRow,
  type Classroom,
  type ClassroomAssignment,
  type ClassroomAssignmentType,
  type ClassroomCard,
  type ClassroomCardResponseDraft,
  type ClassroomCustomQuestion,
  type ClassroomDeck,
  type ClassroomMathsAnswer,
  type ClassroomQuizAttempt,
  type ClassroomQuizSubmitResult,
  type ClassroomStudyActivity,
} from '@/lib/classroom';

type Row = Record<string, unknown>;

// questions_data is revoked from members, so assignments are always selected
// with an explicit column list. Owners read answer keys via classroom_question_keys.
const ASSIGNMENT_COLUMNS =
  'id,classroom_id,deck_id,created_by,title,instructions,assignment_type,question_count,due_date,is_published,created_at,max_attempts';

const CLASSROOM_COLUMNS =
  'id,owner_id,name,description,icon_name,color_hex,is_archived,created_at,classroom_members(count)';

function db() {
  return createClient();
}

async function currentUserId(): Promise<string> {
  const { data } = await db().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Please sign in first');
  return id;
}

function rows(data: unknown): Row[] {
  return Array.isArray(data) ? (data as Row[]) : [];
}

/** Classrooms the signed-in user teaches (owner) and is enrolled in (student). */
export async function fetchClassrooms(): Promise<Classroom[]> {
  const userId = await currentUserId();
  const supabase = db();
  const result = new Map<string, Classroom>();

  const owned = await supabase
    .from('classrooms')
    .select(CLASSROOM_COLUMNS)
    .eq('owner_id', userId)
    .eq('is_archived', false)
    .order('created_at', { ascending: false });
  if (owned.error) throw new Error('Could not load classrooms. Check your connection.');
  rows(owned.data).forEach((row) => {
    const classroom = classroomFromRow(row, 'teacher');
    if (classroom.id) result.set(classroom.id, classroom);
  });

  const enrolled = await supabase
    .from('classroom_members')
    .select(`role,classrooms(${CLASSROOM_COLUMNS})`)
    .eq('user_id', userId);
  if (enrolled.error) throw new Error('Could not load classrooms. Check your connection.');
  rows(enrolled.data).forEach((row) => {
    const nested = row.classrooms as Row | null;
    if (!nested || nested.is_archived === true) return;
    const classroom = classroomFromRow(nested, parseRole(row.role));
    if (!classroom.id) return;
    const existing = result.get(classroom.id);
    if (!existing || existing.role !== 'teacher') result.set(classroom.id, classroom);
  });

  // Join codes live in an owner-only table; students never receive them.
  const teacherIds = [...result.values()].filter((c) => c.role === 'teacher').map((c) => c.id);
  if (teacherIds.length > 0) {
    const codes = await supabase
      .from('classroom_join_codes')
      .select('classroom_id,code')
      .in('classroom_id', teacherIds);
    rows(codes.data).forEach((row) => {
      const id = String(row.classroom_id ?? '');
      const existing = result.get(id);
      if (existing && row.code) result.set(id, { ...existing, joinCode: String(row.code) });
    });
  }

  return [...result.values()];
}

async function profileName(userId: string): Promise<{ displayName: string; avatarEmoji: string }> {
  const { data } = await db().from('profiles').select('display_name, avatar_emoji').eq('id', userId).maybeSingle();
  return {
    displayName: (data?.display_name as string | null) || 'Learner',
    avatarEmoji: (data?.avatar_emoji as string | null) || '🎓',
  };
}

export async function createClassroom(name: string, description: string): Promise<Classroom> {
  const userId = await currentUserId();
  const supabase = db();
  const { data, error } = await supabase
    .from('classrooms')
    .insert({ owner_id: userId, name, description, icon_name: 'graduationcap.fill', color_hex: 'BFFF80' })
    .select('id,owner_id,name,description,icon_name,color_hex,is_archived,created_at')
    .single();
  if (error || !data) throw new Error('Could not create the classroom.');
  const classroom = classroomFromRow(data as Row, 'teacher');

  const code = generateJoinCode();
  const { displayName } = await profileName(userId);
  const membership = await supabase
    .from('classroom_members')
    .upsert({ classroom_id: classroom.id, user_id: userId, role: 'teacher', display_name: displayName }, { onConflict: 'classroom_id,user_id' });
  const joinCode = membership.error
    ? membership
    : await supabase.from('classroom_join_codes').upsert({ classroom_id: classroom.id, code });
  if (membership.error || joinCode.error) {
    // Never leave a classroom without its teacher or a working code.
    await supabase.from('classrooms').delete().eq('id', classroom.id);
    throw new Error('Could not create the classroom.');
  }
  return { ...classroom, joinCode: code, memberCount: 1 };
}

export async function joinClassroom(code: string): Promise<Classroom> {
  await currentUserId();
  const { data, error } = await db().rpc('join_classroom', { p_code: code.trim() });
  if (error) throw new Error(error.message || 'Invalid classroom code');
  // join_classroom returns null for an invalid code because it must persist the
  // failed attempt (a raised exception would roll it back).
  if (!data) throw new Error('Invalid classroom code');
  const row = data as Row;
  return classroomFromRow(row, parseRole(row.role));
}

export async function deleteClassroom(classroomId: string): Promise<void> {
  const { error } = await db().from('classrooms').delete().eq('id', classroomId);
  if (error) throw new Error('Could not delete the classroom.');
}

export async function regenerateJoinCode(classroomId: string): Promise<string> {
  const code = generateJoinCode();
  const { error } = await db().from('classroom_join_codes').upsert({ classroom_id: classroomId, code });
  if (error) throw new Error('Could not regenerate the code.');
  return code;
}

export async function fetchMembers(classroomId: string) {
  const { data, error } = await db()
    .from('classroom_members')
    .select('*')
    .eq('classroom_id', classroomId)
    .order('joined_at', { ascending: true });
  if (error) return null;
  return rows(data).map(memberFromRow);
}

export async function fetchDecks(classroomId: string) {
  const { data, error } = await db()
    .from('classroom_decks')
    .select('*')
    .eq('classroom_id', classroomId)
    .order('created_at', { ascending: false });
  if (error) return null;
  return rows(data).map(deckFromRow);
}

export async function fetchAssignments(classroomId: string) {
  const { data, error } = await db()
    .from('classroom_assignments')
    .select(ASSIGNMENT_COLUMNS)
    .eq('classroom_id', classroomId)
    .order('created_at', { ascending: false });
  if (error) return null;
  return rows(data).map(assignmentFromRow);
}

/** Owner-only answer keys, keyed by assignment id. Students receive none. */
export async function fetchQuestionKeys(classroomId: string): Promise<Map<string, unknown> | null> {
  const { data, error } = await db().rpc('classroom_question_keys', { p_classroom_id: classroomId });
  if (error) return null;
  const keys = new Map<string, unknown>();
  rows(data).forEach((row) => {
    const id = String(row.assignment_id ?? '');
    if (id && row.questions_data) keys.set(id, row.questions_data);
  });
  return keys;
}

export async function fetchResults(classroomId: string) {
  const { data, error } = await db()
    .from('classroom_assignment_results')
    .select('*')
    .eq('classroom_id', classroomId)
    .order('completed_at', { ascending: false });
  if (error) return null;
  return rows(data).map(resultFromRow);
}

export async function fetchMathsSubmissions(classroomId: string) {
  const { data, error } = await db()
    .from('classroom_maths_submissions')
    .select('*')
    .eq('classroom_id', classroomId)
    .order('submitted_at', { ascending: false });
  if (error) return null;
  return rows(data).map(mathsSubmissionFromRow);
}

export async function fetchStudySessions(classroomId: string) {
  const { data, error } = await db()
    .from('classroom_study_sessions')
    .select('*')
    .eq('classroom_id', classroomId)
    .order('ended_at', { ascending: false });
  if (error) return null;
  return rows(data).map(studySessionFromRow);
}

export async function fetchCardResponses(classroomId: string) {
  const { data, error } = await db()
    .from('classroom_card_responses')
    .select('*')
    .eq('classroom_id', classroomId)
    .order('reviewed_at', { ascending: false });
  if (error) return null;
  return rows(data).map(cardResponseFromRow);
}

// ---------- Teacher actions ----------

export interface OwnDeck {
  id: string;
  name: string;
  description: string;
}

/** The teacher's own synced flashcard decks, for publishing. */
export async function fetchOwnDecks(): Promise<OwnDeck[]> {
  const userId = await currentUserId();
  const { data, error } = await db().from('user_decks').select('id, name, description').eq('user_id', userId).order('name');
  if (error) throw new Error('Could not load your flashcard decks.');
  return rows(data).map((row) => ({ id: String(row.id), name: String(row.name ?? ''), description: String(row.description ?? '') }));
}

export async function publishOwnDeck(classroomId: string, deckId: string): Promise<ClassroomDeck> {
  const userId = await currentUserId();
  const supabase = db();
  const deck = await supabase
    .from('user_decks')
    .select('id, name, description, icon_name, color_red, color_green, color_blue')
    .eq('id', deckId)
    .single();
  if (deck.error || !deck.data) throw new Error('Could not publish the deck to this classroom.');
  const cards = await supabase
    .from('user_flashcards')
    .select('front_text, back_text, example_sentence')
    .eq('deck_id', deckId)
    .order('created_at', { ascending: true });
  if (cards.error) throw new Error('Could not publish the deck to this classroom.');
  const payload: ClassroomCard[] = rows(cards.data).map((row) => ({
    front: String(row.front_text ?? ''),
    back: String(row.back_text ?? ''),
    example: String(row.example_sentence ?? ''),
  }));
  if (payload.length === 0) throw new Error('Add at least one card before publishing this deck.');
  if (payload.length > MAX_CLASSROOM_DECK_CARDS) throw new Error('Classroom decks can have up to 500 cards.');

  const source = deck.data as Row;
  const { data, error } = await supabase
    .from('classroom_decks')
    .insert({
      classroom_id: classroomId,
      owner_id: userId,
      source_deck_id: deckId,
      name: String(source.name ?? ''),
      description: String(source.description ?? ''),
      icon_name: String(source.icon_name ?? '') || 'rectangle.stack.fill',
      color_hex: rgbToHex(Number(source.color_red), Number(source.color_green), Number(source.color_blue)),
      card_count: payload.length,
      cards_data: payload,
      is_published: true,
    })
    .select('*')
    .single();
  if (error || !data) throw new Error('Could not publish the deck to this classroom.');
  return deckFromRow(data as Row);
}

export async function deleteDeck(deckId: string): Promise<void> {
  const { error } = await db().from('classroom_decks').delete().eq('id', deckId);
  if (error) throw new Error('Could not delete the deck.');
}

export interface NewAssignment {
  classroomId: string;
  deckId: string | null;
  title: string;
  instructions: string;
  type: ClassroomAssignmentType;
  questionCount: number;
  dueDate: number | null;
  maxAttempts: number | null;
  customQuestions: ClassroomCustomQuestion[] | null;
  mathsQuestions: ClassroomCard[] | null;
}

export async function createAssignment(input: NewAssignment): Promise<ClassroomAssignment> {
  const userId = await currentUserId();
  const questionsData = input.customQuestions?.length
    ? input.customQuestions
    : input.mathsQuestions?.length
      ? input.mathsQuestions
      : null;
  const body: Row = {
    classroom_id: input.classroomId,
    created_by: userId,
    title: input.title.trim(),
    instructions: input.instructions.trim(),
    assignment_type: input.type,
    question_count: input.questionCount,
    is_published: true,
  };
  if (input.deckId) body.deck_id = input.deckId;
  if (input.dueDate !== null) body.due_date = new Date(input.dueDate).toISOString();
  if (input.maxAttempts !== null) body.max_attempts = input.maxAttempts;
  if (questionsData) body.questions_data = questionsData;

  const { data, error } = await db().from('classroom_assignments').insert(body).select(ASSIGNMENT_COLUMNS).single();
  if (error || !data) throw new Error('Could not create the assignment.');
  const assignment = assignmentFromRow(data as Row);
  await rpcWithTimeZone('notify_classroom_assignment', { p_assignment_id: assignment.id });
  return { ...assignment, questionsData };
}

/**
 * Calls a notify/nudge RPC with the teacher's IANA time zone so due dates in
 * notifications use their calendar day. Falls back to the old signature if the
 * backend hasn't been updated with the p_time_zone parameter yet.
 */
async function rpcWithTimeZone(fn: string, args: Record<string, unknown>) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const first = await db().rpc(fn, timeZone ? { ...args, p_time_zone: timeZone } : args);
  if (first.error?.code === 'PGRST202' && timeZone) return db().rpc(fn, args);
  return first;
}

export async function updateAssignment(
  assignmentId: string,
  update: { title: string; instructions: string; dueDate: number | null; maxAttempts: number | null },
): Promise<void> {
  const { error } = await db()
    .from('classroom_assignments')
    .update({
      title: update.title.trim(),
      instructions: update.instructions.trim(),
      due_date: update.dueDate === null ? null : new Date(update.dueDate).toISOString(),
      max_attempts: update.maxAttempts,
    })
    .eq('id', assignmentId);
  if (error) throw new Error('Could not update the assignment.');
}

export async function deleteAssignment(assignmentId: string): Promise<void> {
  const { error } = await db().from('classroom_assignments').delete().eq('id', assignmentId);
  if (error) throw new Error('Could not delete the assignment.');
}

/** Sends the "still not submitted" reminder; returns how many students were notified. */
export async function nudgeStudents(assignmentId: string, userIds: string[]): Promise<number> {
  const { data, error } = await rpcWithTimeZone('nudge_classroom_students', { p_assignment_id: assignmentId, p_user_ids: userIds });
  if (error) throw new Error('Could not send the reminder.');
  return Number(data) || 0;
}

export interface MutualFriend {
  id: string;
  displayName: string;
  avatarEmoji: string;
}

export async function fetchMutualFriends(): Promise<MutualFriend[]> {
  const userId = await currentUserId();
  const supabase = db();
  const [following, followers] = await Promise.all([
    supabase.from('friendships').select('following_id').eq('follower_id', userId),
    supabase.from('friendships').select('follower_id').eq('following_id', userId),
  ]);
  const followerIds = new Set(rows(followers.data).map((row) => String(row.follower_id)));
  const mutualIds = rows(following.data).map((row) => String(row.following_id)).filter((id) => followerIds.has(id));
  if (mutualIds.length === 0) return [];
  const { data } = await supabase
    .from('public_profiles')
    .select('id, display_name, avatar_emoji')
    .in('id', mutualIds);
  return rows(data).map((row) => ({
    id: String(row.id),
    displayName: (row.display_name as string | null) || 'Learner',
    avatarEmoji: (row.avatar_emoji as string | null) || '🧑‍🎓',
  }));
}

/** Which of the given users have active Premium, or null if the lookup failed. */
export async function fetchPremiumUserIds(userIds: string[]): Promise<Set<string> | null> {
  if (userIds.length === 0) return new Set();
  const { data, error } = await db().rpc('premium_user_ids', { p_user_ids: userIds });
  if (error || !Array.isArray(data)) return null;
  return new Set((data as unknown[]).map((id) => String(id).toLowerCase()));
}

export async function inviteMember(classroomId: string, friend: MutualFriend): Promise<void> {
  const userId = await currentUserId();
  const supabase = db();
  const { error } = await supabase.from('classroom_members').upsert(
    { classroom_id: classroomId, user_id: friend.id, role: 'student', display_name: friend.displayName, avatar_emoji: friend.avatarEmoji },
    { onConflict: 'classroom_id,user_id' },
  );
  if (error) throw new Error('Could not add that friend.');
  const { displayName } = await profileName(userId);
  await supabase.from('notifications').insert({
    user_id: friend.id,
    type: 'classroom_invite',
    from_user_id: userId,
    message: `${displayName} added you to a classroom`,
  });
}

export async function gradeMaths(submissionId: string, score: number, feedback: string): Promise<void> {
  const { error } = await db().rpc('grade_classroom_maths_submission', {
    p_submission_id: submissionId,
    p_score: score,
    p_feedback: feedback.trim(),
  });
  if (error) throw new Error('Could not save the grade.');
}

/** Hands work back for revision without grading it. */
export async function returnMaths(submissionId: string, feedback: string): Promise<void> {
  const params: Row = { p_submission_id: submissionId };
  if (feedback.trim()) params.p_feedback = feedback.trim();
  const { error } = await db().rpc('return_classroom_maths_submission', params);
  if (error) throw new Error('Could not return the work. Try again.');
}

// ---------- Student actions ----------

export type QuizStartOutcome =
  | { kind: 'success'; attempt: ClassroomQuizAttempt }
  | { kind: 'closed' }
  | { kind: 'exhausted' }
  | { kind: 'failure'; message: string };

/** Creates (or resumes) a server-owned quiz attempt; the server picks the questions. */
export async function startQuiz(assignmentId: string): Promise<QuizStartOutcome> {
  const { data, error } = await db().rpc('start_classroom_quiz', { p_assignment_id: assignmentId });
  if (error) {
    if (error.message.includes('SUBMISSION_CLOSED')) return { kind: 'closed' };
    if (error.message.includes('ATTEMPTS_EXHAUSTED')) return { kind: 'exhausted' };
    return { kind: 'failure', message: 'Could not start the quiz. Try again.' };
  }
  const row = (data ?? {}) as Row;
  const questions = rows(row.questions).map((q) => ({
    index: Number(q.index) || 0,
    front: String(q.front ?? ''),
    back: String(q.back ?? ''),
    example: String(q.example ?? ''),
    options: Array.isArray(q.options) ? q.options.map(String) : [],
    correctIndex: Number.isFinite(Number(q.correct_index)) ? Number(q.correct_index) : -1,
  }));
  const attemptId = String(row.attempt_id ?? '');
  if (!attemptId || questions.length === 0) return { kind: 'failure', message: 'Could not start the quiz. Try again.' };
  return { kind: 'success', attempt: { attemptId, questions } };
}

export type QuizSubmitOutcome =
  | { kind: 'success'; result: ClassroomQuizSubmitResult }
  | { kind: 'closed' }
  | { kind: 'failure'; message: string };

/** Submits the selected answers; the server computes score, total and percentage. */
export async function submitQuiz(
  attemptId: string,
  answers: { index: number; answer: string }[],
  timeSpentSeconds: number,
): Promise<QuizSubmitOutcome> {
  const { data, error } = await db().rpc('submit_classroom_quiz', {
    p_attempt_id: attemptId,
    p_answers: answers,
    p_time_spent_seconds: timeSpentSeconds,
  });
  if (error) {
    if (error.message.includes('SUBMISSION_CLOSED')) return { kind: 'closed' };
    if (error.message.includes('QUIZ_ATTEMPT_SUPERSEDED')) {
      return { kind: 'failure', message: 'This attempt was replaced. Start the quiz again.' };
    }
    return { kind: 'failure', message: 'Could not submit the quiz. Try again.' };
  }
  const row = (data ?? {}) as Row;
  // The apps grant this XP locally; the web grants it on the server instead.
  // A failed award must not hide the quiz result, so it just reports 0 XP.
  let xpAwarded = 0;
  if ((Number(row.xp_delta) || 0) > 0) {
    const award = await db().rpc('award_classroom_quiz_xp', { p_attempt_id: attemptId });
    if (!award.error) xpAwarded = Number((award.data as Row | null)?.xp) || 0;
  }
  return {
    kind: 'success',
    result: {
      score: Number(row.score) || 0,
      total: Number(row.total) || 0,
      percentage: Number(row.percentage) || 0,
      firstCompletion: row.first_completion === true,
      xpDelta: Number(row.xp_delta) || 0,
      xpAwarded,
    },
  };
}

/** Fronts of a maths assignment for students. Answers stay owner-only. */
export async function fetchMathsQuestions(assignmentId: string): Promise<ClassroomCard[] | null> {
  const { data, error } = await db().rpc('classroom_maths_questions', { p_assignment_id: assignmentId });
  if (error) return null;
  return rows(data)
    .map((row) => ({ index: Number(row.index) || 0, front: String(row.front ?? '') }))
    .sort((a, b) => a.index - b.index)
    .map((row) => ({ front: row.front, back: '', example: '' }));
}

export type MathsSubmitOutcome = { kind: 'success' } | { kind: 'closed' } | { kind: 'failure'; message: string };

export async function submitMaths(
  assignmentId: string,
  answers: ClassroomMathsAnswer[],
  timeSpentSeconds: number,
): Promise<MathsSubmitOutcome> {
  const { error } = await db().rpc('submit_classroom_maths', {
    p_assignment_id: assignmentId,
    p_answers: answers,
    p_time_spent_seconds: timeSpentSeconds,
  });
  if (error) {
    if (error.message.includes('SUBMISSION_CLOSED')) return { kind: 'closed' };
    return { kind: 'failure', message: 'Could not submit your maths work. Try again.' };
  }
  return { kind: 'success' };
}

export interface StudyRecordResult {
  completedAssignments: number;
  closedAssignments: number;
}

/** Records a classroom study session and its per-card responses. */
export async function recordStudySession(input: {
  classroomId: string;
  deckId: string;
  activityType: ClassroomStudyActivity;
  startedAt: number;
  endedAt: number;
  cardsReviewed: number;
  responses: ClassroomCardResponseDraft[];
}): Promise<StudyRecordResult> {
  const { data, error } = await db().rpc('record_classroom_study_session', {
    p_classroom_id: input.classroomId,
    p_deck_id: input.deckId,
    p_activity_type: input.activityType,
    p_started_at: new Date(input.startedAt).toISOString(),
    p_ended_at: new Date(input.endedAt).toISOString(),
    p_cards_reviewed: input.cardsReviewed,
    // The RPC rejects more than 500 responses; keep the most recent ones.
    p_responses: input.responses.slice(-500).map((response) => ({
      card_front: response.cardFront,
      response: response.response,
      is_correct: response.isCorrect,
      time_spent_seconds: response.timeSpentSeconds,
      reviewed_at: new Date(response.reviewedAt).toISOString(),
    })),
  });
  if (error) throw new Error('Could not save this study session.');
  const row = (data ?? {}) as Row;
  return {
    completedAssignments: Number(row.completed_assignments) || 0,
    closedAssignments: Number(row.closed_assignments) || 0,
  };
}
