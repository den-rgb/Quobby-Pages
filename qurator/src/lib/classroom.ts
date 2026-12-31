// The Classroom: shared models and pure logic. Mirrors the iOS/Android
// ClassroomModels + ClassroomManager so web, iOS and Android read and write the
// same Supabase rows the same way.

export type ClassroomRole = 'teacher' | 'student';
export type ClassroomAssignmentType = 'quiz' | 'maths' | 'flashcards' | 'typing';
export type ClassroomStudyActivity = 'flashcards' | 'typing';

export const ASSIGNMENT_TYPES: { value: ClassroomAssignmentType; label: string }[] = [
  { value: 'quiz', label: 'Quiz' },
  { value: 'maths', label: 'Maths' },
  { value: 'flashcards', label: 'Flashcards' },
  { value: 'typing', label: 'Typing' },
];

export const TASK_CLOSED_MESSAGE =
  'This task is closed. The due date has passed, so your submission was not accepted.';

/** Same limit as the apps and the server: study sessions accept at most 500 responses. */
export const MAX_CLASSROOM_DECK_CARDS = 500;

export interface ClassroomCard {
  front: string;
  back: string;
  example: string;
}

export interface ClassroomCustomQuestion {
  front: string;
  back: string;
  options: string[];
  correct_index: number;
}

export interface Classroom {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  joinCode: string;
  iconName: string;
  colorHex: string;
  isArchived: boolean;
  createdAt: number;
  role: ClassroomRole;
  memberCount: number;
}

export interface ClassroomMember {
  id: string;
  classroomId: string;
  userId: string;
  role: ClassroomRole;
  displayName: string;
  avatarEmoji: string;
  joinedAt: number;
}

export interface ClassroomDeck {
  id: string;
  classroomId: string;
  ownerId: string;
  sourceDeckId: string | null;
  name: string;
  description: string;
  iconName: string;
  colorHex: string;
  cardCount: number;
  cards: ClassroomCard[];
  isPublished: boolean;
  createdAt: number;
}

export interface ClassroomAssignment {
  id: string;
  classroomId: string;
  deckId: string;
  createdBy: string;
  title: string;
  instructions: string;
  type: ClassroomAssignmentType;
  questionCount: number;
  dueDate: number | null;
  isPublished: boolean;
  createdAt: number;
  deckName: string;
  /** Owner-only answer key payload (raw JSON array). Empty for students. */
  questionsData: unknown;
  /** Graded quiz attempts allowed. Null means unlimited. */
  maxAttempts: number | null;
}

export interface ClassroomResult {
  id: string;
  classroomId: string;
  assignmentId: string;
  deckId: string;
  userId: string;
  score: number;
  total: number;
  percentage: number | null;
  timeSpentSeconds: number;
  completedAt: number;
}

export interface ClassroomStudentSummary {
  member: ClassroomMember;
  completedAssignments: number;
  quizAttempts: number;
  averagePercentage: number;
  lastActiveAt: number | null;
}

export interface ClassroomQuizQuestion {
  index: number;
  front: string;
  back: string;
  example: string;
  options: string[];
  correctIndex: number;
}

export interface ClassroomQuizAttempt {
  attemptId: string;
  questions: ClassroomQuizQuestion[];
}

export interface ClassroomQuizSubmitResult {
  score: number;
  total: number;
  percentage: number;
  firstCompletion: boolean;
  xpDelta: number;
  /** XP actually added to the profile (web awards it server-side). */
  xpAwarded: number;
}

export interface ClassroomMathsAnswer {
  index: number;
  answer: string;
  working: string;
}

export interface ClassroomMathsSubmission {
  id: string;
  classroomId: string;
  assignmentId: string;
  userId: string;
  answers: ClassroomMathsAnswer[];
  submittedAt: number | null;
  gradedAt: number | null;
  score: number | null;
  total: number;
  feedback: string;
  returnedAt: number | null;
}

export interface ClassroomStudySession {
  id: string;
  classroomId: string;
  deckId: string;
  userId: string;
  activityType: string;
  startedAt: number;
  endedAt: number;
  cardsReviewed: number;
  durationSeconds: number;
}

export interface ClassroomCardResponse {
  id: string;
  classroomId: string;
  deckId: string;
  userId: string;
  cardFront: string;
  response: string;
  isCorrect: boolean;
  timeSpentSeconds: number;
  reviewedAt: number;
}

export interface ClassroomCardResponseDraft {
  cardFront: string;
  response: string;
  isCorrect: boolean;
  timeSpentSeconds: number;
  reviewedAt: number;
}

export interface ClassroomDailyActivity {
  dateKey: string;
  studySeconds: number;
  cardsReviewed: number;
  quizSeconds: number;
  quizAttempts: number;
}

export interface ClassroomCardStat {
  cardFront: string;
  correct: number;
  incorrect: number;
  lastResponse: string;
}

/** Same four review grades as the mobile flashcard session. */
export const REVIEW_QUALITIES = [
  { name: 'FORGOT', label: 'Forgot', subtitle: 'Show again', color: '#FF3B30', correct: false },
  { name: 'STRUGGLED', label: 'Struggled', subtitle: 'Took effort', color: '#FF9500', correct: false },
  { name: 'GOT_IT', label: 'Got It', subtitle: 'Remembered', color: '#34C759', correct: true },
  { name: 'PERFECT', label: 'Perfect', subtitle: 'Too easy!', color: '#00BCD4', correct: true },
] as const;

// ---------- Row parsing ----------

type Row = Record<string, unknown>;

function str(row: Row, key: string): string {
  const value = row[key];
  if (value === null || value === undefined) return '';
  return String(value);
}

function int(row: Row, key: string, fallback = 0): number {
  const value = Number(row[key]);
  return Number.isFinite(value) ? Math.trunc(value) : fallback;
}

function optionalInt(row: Row, key: string): number | null {
  const value = row[key];
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

export function parseTimestamp(value: unknown): number {
  if (typeof value !== 'string' || !value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function optionalTimestamp(value: unknown): number | null {
  if (typeof value !== 'string' || !value) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function parseRole(value: unknown): ClassroomRole {
  return value === 'teacher' ? 'teacher' : 'student';
}

export function parseAssignmentType(value: unknown): ClassroomAssignmentType {
  return value === 'maths' || value === 'flashcards' || value === 'typing' ? value : 'quiz';
}

export function assignmentTypeLabel(type: ClassroomAssignmentType): string {
  return ASSIGNMENT_TYPES.find((option) => option.value === type)?.label ?? 'Quiz';
}

function memberCount(row: Row): number {
  const nested = row.classroom_members;
  if (Array.isArray(nested) && nested[0] && typeof nested[0] === 'object') {
    return int(nested[0] as Row, 'count');
  }
  return 0;
}

export function classroomFromRow(row: Row, role: ClassroomRole): Classroom {
  return {
    id: str(row, 'id'),
    ownerId: str(row, 'owner_id'),
    name: str(row, 'name'),
    description: str(row, 'description'),
    joinCode: str(row, 'join_code'),
    iconName: str(row, 'icon_name') || 'graduationcap.fill',
    colorHex: str(row, 'color_hex') || 'BFFF80',
    isArchived: row.is_archived === true,
    createdAt: parseTimestamp(row.created_at),
    role,
    memberCount: memberCount(row),
  };
}

export function memberFromRow(row: Row): ClassroomMember {
  return {
    id: str(row, 'id'),
    classroomId: str(row, 'classroom_id'),
    userId: str(row, 'user_id'),
    role: parseRole(row.role),
    displayName: str(row, 'display_name') || 'Learner',
    avatarEmoji: str(row, 'avatar_emoji') || '🎓',
    joinedAt: parseTimestamp(row.joined_at),
  };
}

export function parseCards(value: unknown): ClassroomCard[] {
  const raw = typeof value === 'string' ? safeJson(value) : value;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Row => !!item && typeof item === 'object')
    .map((item) => ({ front: str(item, 'front'), back: str(item, 'back'), example: str(item, 'example') }));
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function deckFromRow(row: Row): ClassroomDeck {
  return {
    id: str(row, 'id'),
    classroomId: str(row, 'classroom_id'),
    ownerId: str(row, 'owner_id'),
    sourceDeckId: str(row, 'source_deck_id') || null,
    name: str(row, 'name'),
    description: str(row, 'description'),
    iconName: str(row, 'icon_name') || 'rectangle.stack.fill',
    colorHex: str(row, 'color_hex') || 'BFFF80',
    cardCount: int(row, 'card_count'),
    cards: parseCards(row.cards_data),
    isPublished: row.is_published !== false,
    createdAt: parseTimestamp(row.created_at),
  };
}

export function assignmentFromRow(row: Row): ClassroomAssignment {
  return {
    id: str(row, 'id'),
    classroomId: str(row, 'classroom_id'),
    deckId: str(row, 'deck_id'),
    createdBy: str(row, 'created_by'),
    title: str(row, 'title'),
    instructions: str(row, 'instructions'),
    type: parseAssignmentType(row.assignment_type),
    questionCount: int(row, 'question_count'),
    dueDate: optionalTimestamp(row.due_date),
    isPublished: row.is_published !== false,
    createdAt: parseTimestamp(row.created_at),
    deckName: '',
    questionsData: row.questions_data ?? null,
    maxAttempts: optionalInt(row, 'max_attempts'),
  };
}

export function resultFromRow(row: Row): ClassroomResult {
  const percentage = row.percentage === null || row.percentage === undefined ? null : Number(row.percentage);
  return {
    id: str(row, 'id'),
    classroomId: str(row, 'classroom_id'),
    assignmentId: str(row, 'assignment_id'),
    deckId: str(row, 'deck_id'),
    userId: str(row, 'user_id'),
    score: int(row, 'score'),
    total: int(row, 'total'),
    percentage: percentage !== null && Number.isFinite(percentage) ? percentage : null,
    timeSpentSeconds: int(row, 'time_spent_seconds'),
    completedAt: parseTimestamp(row.completed_at),
  };
}

export function mathsSubmissionFromRow(row: Row): ClassroomMathsSubmission {
  const workings = Array.isArray(row.workings_json) ? (row.workings_json as Row[]) : [];
  const answers = Array.isArray(row.answers_json)
    ? (row.answers_json as Row[]).map((answer) => {
      const index = int(answer, 'index');
      const working = workings.find((item) => item && int(item, 'index', -1) === index);
      return { index, answer: str(answer, 'answer'), working: working ? str(working, 'working') : '' };
    })
    : [];
  return {
    id: str(row, 'id'),
    classroomId: str(row, 'classroom_id'),
    assignmentId: str(row, 'assignment_id'),
    userId: str(row, 'user_id'),
    answers,
    submittedAt: optionalTimestamp(row.submitted_at),
    gradedAt: optionalTimestamp(row.graded_at),
    score: optionalInt(row, 'score'),
    total: int(row, 'total'),
    feedback: str(row, 'feedback'),
    returnedAt: optionalTimestamp(row.returned_at),
  };
}

export function studySessionFromRow(row: Row): ClassroomStudySession {
  return {
    id: str(row, 'id'),
    classroomId: str(row, 'classroom_id'),
    deckId: str(row, 'deck_id'),
    userId: str(row, 'user_id'),
    activityType: str(row, 'activity_type'),
    startedAt: parseTimestamp(row.started_at),
    endedAt: parseTimestamp(row.ended_at),
    cardsReviewed: int(row, 'cards_reviewed'),
    durationSeconds: int(row, 'duration_seconds'),
  };
}

export function cardResponseFromRow(row: Row): ClassroomCardResponse {
  return {
    id: str(row, 'id'),
    classroomId: str(row, 'classroom_id'),
    deckId: str(row, 'deck_id'),
    userId: str(row, 'user_id'),
    cardFront: str(row, 'card_front'),
    response: str(row, 'response'),
    isCorrect: row.is_correct === true,
    timeSpentSeconds: int(row, 'time_spent_seconds'),
    reviewedAt: parseTimestamp(row.reviewed_at),
  };
}

// ---------- Derived state (ported from ClassroomManager) ----------

export const isScored = (result: ClassroomResult) => result.total > 0;
export const isGraded = (submission: ClassroomMathsSubmission) => submission.gradedAt !== null;
export const isReturned = (submission: ClassroomMathsSubmission) =>
  submission.returnedAt !== null && submission.gradedAt === null;

export function isOverdue(assignment: ClassroomAssignment, now = Date.now()): boolean {
  return assignment.dueDate !== null && assignment.dueDate < now;
}

export function submissionAnswer(submission: ClassroomMathsSubmission, index: number): string {
  return submission.answers.find((answer) => answer.index === index)?.answer ?? '';
}

export function submissionWorking(submission: ClassroomMathsSubmission, index: number): string {
  return submission.answers.find((answer) => answer.index === index)?.working ?? '';
}

/** Teacher-authored quiz questions with at least two options. */
export function customQuestions(assignment: ClassroomAssignment): ClassroomCustomQuestion[] {
  const raw = assignment.questionsData;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Row => !!item && typeof item === 'object')
    .map((item) => ({
      front: str(item, 'front'),
      back: str(item, 'back'),
      options: Array.isArray(item.options) ? item.options.map(String) : [],
      correct_index: int(item, 'correct_index', -1),
    }))
    .filter((question) => question.options.length >= 2);
}

export function mathsQuestions(assignment: ClassroomAssignment): ClassroomCard[] {
  return parseCards(assignment.questionsData);
}

export function buildStudentSummaries(
  members: ClassroomMember[],
  results: ClassroomResult[],
): ClassroomStudentSummary[] {
  return members
    .filter((member) => member.role === 'student')
    .map((member) => {
      const memberResults = results.filter((result) => result.userId === member.userId);
      const scored = memberResults.filter(isScored);
      // Best attempt per assignment: retakes can lift a grade without
      // dragging the class average down twice.
      const bestByAssignment = new Map<string, number>();
      scored.forEach((result) => {
        if (result.percentage === null) return;
        const existing = bestByAssignment.get(result.assignmentId);
        if (existing === undefined || result.percentage > existing) {
          bestByAssignment.set(result.assignmentId, result.percentage);
        }
      });
      const best = [...bestByAssignment.values()];
      const lastActive = memberResults.reduce((latest, result) => Math.max(latest, result.completedAt), 0);
      return {
        member,
        completedAssignments: new Set(memberResults.map((result) => result.assignmentId)).size,
        quizAttempts: scored.length,
        averagePercentage: best.length === 0 ? 0 : Math.trunc(best.reduce((sum, value) => sum + value, 0) / best.length),
        lastActiveAt: lastActive > 0 ? lastActive : null,
      };
    })
    .sort((a, b) => (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0));
}

/** Expired work leaves the student's list unless it was returned for revision. */
export function visibleAssignments(
  assignments: ClassroomAssignment[],
  isTeacher: boolean,
  now: number,
  returnedAssignmentIds: Set<string>,
): ClassroomAssignment[] {
  if (isTeacher) return assignments;
  return assignments.filter((assignment) => !isOverdue(assignment, now) || returnedAssignmentIds.has(assignment.id));
}

/** Students with neither a result nor a maths submission for the assignment. */
export function buildMissingStudents(
  members: ClassroomMember[],
  results: ClassroomResult[],
  mathsSubmissions: ClassroomMathsSubmission[],
  assignmentId: string,
): ClassroomMember[] {
  const completed = new Set(results.filter((r) => r.assignmentId === assignmentId).map((r) => r.userId));
  const submitted = new Set(mathsSubmissions.filter((s) => s.assignmentId === assignmentId).map((s) => s.userId));
  return members
    .filter((member) => member.role === 'student')
    .filter((member) => !completed.has(member.userId) && !submitted.has(member.userId))
    .sort((a, b) => a.displayName.toLowerCase().localeCompare(b.displayName.toLowerCase()));
}

/** Best attempt per assignment, newest first — what the Grades tab shows. */
export function bestResultsByAssignment(results: ClassroomResult[]): ClassroomResult[] {
  const best = new Map<string, ClassroomResult>();
  results.forEach((result) => {
    const existing = best.get(result.assignmentId);
    if (!existing) {
      best.set(result.assignmentId, result);
      return;
    }
    const existingPercent = existing.percentage ?? -1;
    const percent = result.percentage ?? -1;
    if (percent > existingPercent || (percent === existingPercent && result.completedAt > existing.completedAt)) {
      best.set(result.assignmentId, result);
    }
  });
  return [...best.values()].sort((a, b) => b.completedAt - a.completedAt);
}

function localDateKey(ms: number): string {
  const date = new Date(ms);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function buildDailyActivity(
  sessions: ClassroomStudySession[],
  results: ClassroomResult[],
  userId: string,
  dateKey: (ms: number) => string = localDateKey,
): ClassroomDailyActivity[] {
  const buckets = new Map<string, ClassroomDailyActivity>();
  const bucket = (key: string) => {
    let existing = buckets.get(key);
    if (!existing) {
      existing = { dateKey: key, studySeconds: 0, cardsReviewed: 0, quizSeconds: 0, quizAttempts: 0 };
      buckets.set(key, existing);
    }
    return existing;
  };

  sessions.filter((session) => session.userId === userId).forEach((session) => {
    if (session.endedAt <= 0) return;
    const entry = bucket(dateKey(session.endedAt));
    entry.studySeconds += session.durationSeconds;
    entry.cardsReviewed += session.cardsReviewed;
  });

  results.filter((result) => result.userId === userId && isScored(result)).forEach((result) => {
    if (result.completedAt <= 0) return;
    const entry = bucket(dateKey(result.completedAt));
    entry.quizSeconds += result.timeSpentSeconds;
    entry.quizAttempts += 1;
  });

  return [...buckets.values()].sort((a, b) => b.dateKey.localeCompare(a.dateKey)).slice(0, 14);
}

export function buildCardStats(responses: ClassroomCardResponse[], userId: string): ClassroomCardStat[] {
  const groups = new Map<string, ClassroomCardResponse[]>();
  responses
    .filter((response) => response.userId === userId && response.cardFront.trim() !== '')
    .forEach((response) => {
      const list = groups.get(response.cardFront) ?? [];
      list.push(response);
      groups.set(response.cardFront, list);
    });
  return [...groups.entries()]
    .map(([cardFront, list]) => {
      const latest = list.reduce((a, b) => (b.reviewedAt > a.reviewedAt ? b : a));
      return {
        cardFront,
        correct: list.filter((response) => response.isCorrect).length,
        incorrect: list.filter((response) => !response.isCorrect).length,
        lastResponse: latest.response,
      };
    })
    .sort((a, b) => b.correct + b.incorrect - (a.correct + a.incorrect));
}

export function reviewLabel(response: string): string {
  return REVIEW_QUALITIES.find((quality) => quality.name === response)?.label ?? (response || '—');
}

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateJoinCode(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += JOIN_CODE_ALPHABET[Math.floor(random() * JOIN_CODE_ALPHABET.length)];
  }
  return code;
}

/** Deck colour in the RRGGBB form the apps store on classroom decks. */
export function rgbToHex(red: number, green: number, blue: number): string {
  const channel = (value: number) =>
    Math.trunc(Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0)) * 255)
      .toString(16)
      .toUpperCase()
      .padStart(2, '0');
  return `${channel(red)}${channel(green)}${channel(blue)}`;
}

/** Due dates are the end of the chosen local day, matching the mobile date pickers. */
export function dueDateFromInput(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 0, 0).getTime();
}

export function dueDateToInput(ms: number | null): string {
  return ms === null ? '' : localDateKey(ms);
}

export function stripHighlights(text: string): string {
  return text.replaceAll('[hl]', '').replaceAll('[/hl]', '').trim();
}

/**
 * Answer options for a quiz question: teacher-authored options when present,
 * otherwise the correct back plus up to three distractors from the attempt.
 */
export function buildQuizOptions(
  questions: ClassroomQuizQuestion[],
  index: number,
  shuffle: <T>(items: T[]) => T[] = shuffled,
): string[] {
  const question = questions[index];
  if (!question) return [];
  if (question.options.length >= 2) return question.options;
  const correct = stripHighlights(question.back);
  const wrong = shuffle(
    [...new Set(
      questions
        .filter((_, i) => i !== index)
        .map((item) => stripHighlights(item.back))
        .filter((value) => value !== '' && value !== correct),
    )],
  ).slice(0, 3);
  return shuffle([...wrong, correct]);
}

export function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) return '0m';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
}

export function formatShortDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function formatDateKey(key: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return key;
  return formatShortDate(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime());
}

// ---------- "Work it out" drawings ----------
// Shared format with iOS (PencilKit) and Android: a prefixed JSON payload whose
// coordinates and widths are normalised to the canvas size.

export const WORK_IT_OUT_PREFIX = 'workitout.v1:';

export interface WorkItOutPoint {
  x: number;
  y: number;
  pressure: number;
}

export interface WorkItOutStroke {
  points: WorkItOutPoint[];
  color: string;
  alpha: number;
  width: number;
  tool: string;
}

export interface WorkItOutDecoded {
  strokes: WorkItOutStroke[];
  /**
   * Canvas height ÷ width, so readers can keep the drawing's proportions.
   * Null for legacy drawings, whose encoders wrote a 1×1 canvas; those keep
   * the old fill-the-box rendering.
   */
  aspect: number | null;
}

export function decodeWorkItOut(stored: string): WorkItOutStroke[] | null {
  return decodeWorkItOutDrawing(stored)?.strokes ?? null;
}

export function decodeWorkItOutDrawing(stored: string): WorkItOutDecoded | null {
  if (!stored.startsWith(WORK_IT_OUT_PREFIX)) return null;
  const root = safeJson(stored.slice(WORK_IT_OUT_PREFIX.length));
  if (!root || typeof root !== 'object' || !Array.isArray((root as Row).strokes)) return null;
  const canvasWidth = Number((root as Row).canvasWidth) || 1;
  const canvasHeight = Number((root as Row).canvasHeight) || 1;
  const aspect = canvasWidth > 1 && canvasHeight > 1 ? canvasHeight / canvasWidth : null;
  const strokes = ((root as Row).strokes as unknown[])
    .filter((item): item is Row => !!item && typeof item === 'object')
    .map((stroke) => ({
      points: Array.isArray(stroke.points)
        ? (stroke.points as unknown[])
          .filter((point): point is Row => !!point && typeof point === 'object')
          .map((point) => ({
            x: Number(point.x) || 0,
            y: Number(point.y) || 0,
            pressure: point.pressure === undefined ? 1 : Number(point.pressure) || 1,
          }))
        : [],
      color: typeof stroke.color === 'string' ? stroke.color : '#22222C',
      alpha: stroke.alpha === undefined ? 1 : Number(stroke.alpha),
      width: stroke.width === undefined ? 0.006 : Number(stroke.width),
      tool: typeof stroke.tool === 'string' ? stroke.tool : 'pen',
    }))
    .filter((stroke) => stroke.points.length > 0);
  return { strokes, aspect };
}

const round = (value: number, places: number) => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

/** Minimum gap between kept points, as a fraction of the canvas width. */
export const WORK_IT_OUT_EPSILON = 0.002;
/** The server truncates each working at 200,000 characters; stay under it. */
export const WORK_IT_OUT_MAX_LENGTH = 190_000;

/**
 * Drops normalised points closer than `epsilon` (as a fraction of the canvas
 * width) to the previous kept point, always keeping the first and last. Unlike
 * "every other point" this is idempotent, so reopening and re-saving a drawing
 * no longer thins it out. The distance expression matches iOS and Android
 * exactly so all three keep the same points on boundary cases.
 */
export function simplifyStrokePoints<T extends { x: number; y: number }>(
  points: T[],
  canvasWidth: number,
  canvasHeight: number,
  epsilon: number,
): T[] {
  if (points.length <= 2) return points;
  const kept: T[] = [points[0]!];
  for (let index = 1; index < points.length - 1; index += 1) {
    const last = kept[kept.length - 1]!;
    const gap = Math.hypot((points[index]!.x - last.x) * canvasWidth, (points[index]!.y - last.y) * canvasHeight) / canvasWidth;
    if (gap >= epsilon) kept.push(points[index]!);
  }
  kept.push(points[points.length - 1]!);
  return kept;
}

/**
 * Encodes pixel-space strokes (same spec as iOS and Android). The real canvas
 * size is recorded so readers can preserve the aspect ratio; older readers
 * ignore it and render exactly as before.
 */
export function encodeWorkItOut(
  strokes: { points: { x: number; y: number }[]; color: string; width: number }[],
  canvasWidth: number,
  canvasHeight: number,
): string {
  if (strokes.length === 0 || canvasWidth <= 0 || canvasHeight <= 0) return '';
  const encodeWith = (epsilon: number) => {
    const encoded = strokes
      .map((stroke) => ({
        // Snap to the stored 3-decimal grid first, then simplify on the snapped
        // values: a reopened drawing then yields identical input and keeps
        // every point (simplifying before rounding drifts below the gap).
        points: simplifyStrokePoints(
          stroke.points.map((point) => ({
            x: round(point.x / canvasWidth, 3),
            y: round(point.y / canvasHeight, 3),
          })),
          canvasWidth,
          canvasHeight,
          epsilon,
        ).map((point) => ({ x: point.x, y: point.y, pressure: 1 })),
        color: stroke.color.toUpperCase(),
        alpha: 1,
        width: round(stroke.width / canvasWidth, 4),
        tool: 'pen',
      }))
      .filter((stroke) => stroke.points.length > 0);
    if (encoded.length === 0) return '';
    return WORK_IT_OUT_PREFIX + JSON.stringify({
      version: 1,
      platform: 'web',
      canvasWidth,
      canvasHeight,
      strokes: encoded,
    });
  };
  let epsilon = WORK_IT_OUT_EPSILON;
  let result = encodeWith(epsilon);
  for (let attempt = 0; attempt < 5 && result.length > WORK_IT_OUT_MAX_LENGTH; attempt += 1) {
    epsilon *= 2;
    result = encodeWith(epsilon);
  }
  return result;
}

/**
 * Every pad draws on the same portrait page (height = width × 4/3) on web,
 * iOS and Android, so drawings scale uniformly between phone, tablet and web.
 */
export const WORK_IT_OUT_PAGE_ASPECT = 4 / 3;

/** The largest page that fits a `width × height` area: horizontally centred, top-aligned. */
export function workItOutPageRect(width: number, height: number): { x: number; y: number; width: number; height: number } {
  if (width <= 0 || height <= 0) return { x: 0, y: 0, width: 0, height: 0 };
  const pageWidth = Math.min(width, height / WORK_IT_OUT_PAGE_ASPECT);
  return { x: (width - pageWidth) / 2, y: 0, width: pageWidth, height: pageWidth * WORK_IT_OUT_PAGE_ASPECT };
}

/** Size of the drawing area that preserves `aspect` inside a `width × height` box, anchored top-left. */
export function fitWorkItOut(aspect: number | null, width: number, height: number): { width: number; height: number } {
  if (aspect === null) return { width, height };
  const drawWidth = Math.min(width, height / aspect);
  return { width: drawWidth, height: drawWidth * aspect };
}
