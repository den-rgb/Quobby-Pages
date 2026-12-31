import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assignmentFromRow,
  bestResultsByAssignment,
  buildCardStats,
  buildDailyActivity,
  buildMissingStudents,
  buildQuizOptions,
  buildStudentSummaries,
  classroomFromRow,
  customQuestions,
  decodeWorkItOut,
  decodeWorkItOutDrawing,
  dueDateFromInput,
  encodeWorkItOut,
  fitWorkItOut,
  MAX_CLASSROOM_DECK_CARDS,
  WORK_IT_OUT_PAGE_ASPECT,
  workItOutPageRect,
  generateJoinCode,
  mathsSubmissionFromRow,
  rgbToHex,
  simplifyStrokePoints,
  visibleAssignments,
  WORK_IT_OUT_MAX_LENGTH,
  type ClassroomAssignment,
  type ClassroomMember,
  type ClassroomResult,
// @ts-expect-error Node's strip-types test runner needs the explicit .ts extension.
} from './classroom.ts';

const member = (userId: string, role: 'teacher' | 'student' = 'student', displayName = userId): ClassroomMember => ({
  id: `m-${userId}`, classroomId: 'c', userId, role, displayName, avatarEmoji: '🎓', joinedAt: 0,
});

const result = (userId: string, assignmentId: string, percentage: number | null, completedAt: number, total = 10): ClassroomResult => ({
  id: `${userId}-${assignmentId}-${completedAt}`, classroomId: 'c', assignmentId, deckId: 'd', userId,
  score: percentage === null ? 0 : Math.round(percentage / 10), total, percentage, timeSpentSeconds: 30, completedAt,
});

const assignment = (id: string, dueDate: number | null): ClassroomAssignment => ({
  id, classroomId: 'c', deckId: 'd', createdBy: 't', title: id, instructions: '', type: 'quiz', questionCount: 0,
  dueDate, isPublished: true, createdAt: 0, deckName: '', questionsData: null, maxAttempts: null,
});

test('student summaries average the best attempt per assignment and skip teachers', () => {
  const summaries = buildStudentSummaries(
    [member('t', 'teacher'), member('a'), member('b')],
    [result('a', 'q1', 40, 1), result('a', 'q1', 80, 2), result('a', 'q2', 60, 3), result('a', 'study', null, 4, 0)],
  );
  assert.equal(summaries.length, 2);
  assert.equal(summaries[0]!.member.userId, 'a');
  assert.equal(summaries[0]!.averagePercentage, 70);
  assert.equal(summaries[0]!.completedAssignments, 3);
  assert.equal(summaries[0]!.quizAttempts, 3);
  assert.equal(summaries[0]!.lastActiveAt, 4);
  assert.equal(summaries[1]!.lastActiveAt, null);
});

test('missing students excludes completed results and maths submissions, sorted by name', () => {
  const maths = mathsSubmissionFromRow({ id: 's', assignment_id: 'q1', user_id: 'c', answers_json: [] });
  const missing = buildMissingStudents(
    [member('t', 'teacher'), member('z', 'student', 'Zed'), member('a', 'student', 'amy'), member('b'), member('c')],
    [result('b', 'q1', 50, 1)],
    [maths],
    'q1',
  );
  assert.deepEqual(missing.map((m: ClassroomMember) => m.displayName), ['amy', 'Zed']);
});

test('students stop seeing overdue work unless it was returned; teachers see everything', () => {
  const list = [assignment('open', null), assignment('future', 2000), assignment('past', 500), assignment('returned', 500)];
  assert.deepEqual(visibleAssignments(list, false, 1000, new Set(['returned'])).map((a: ClassroomAssignment) => a.id), ['open', 'future', 'returned']);
  assert.equal(visibleAssignments(list, true, 1000, new Set()).length, 4);
});

test('best results keep the highest percentage, newest on ties, newest first', () => {
  const best = bestResultsByAssignment([result('a', 'q1', 50, 1), result('a', 'q1', 90, 2), result('a', 'q1', 90, 5), result('a', 'q2', 70, 3)]);
  assert.deepEqual(best.map((r: ClassroomResult) => [r.assignmentId, r.completedAt]), [['q1', 5], ['q2', 3]]);
});

test('daily activity buckets study sessions and scored quizzes per day', () => {
  const key = (ms: number) => (ms < 100 ? '2026-01-01' : '2026-01-02');
  const days = buildDailyActivity(
    [{ id: 's', classroomId: 'c', deckId: 'd', userId: 'a', activityType: 'flashcards', startedAt: 1, endedAt: 50, cardsReviewed: 7, durationSeconds: 120 }],
    [result('a', 'q1', 80, 150), result('a', 'study', null, 160, 0), result('b', 'q1', 80, 150)],
    'a',
    key,
  );
  assert.deepEqual(days, [
    { dateKey: '2026-01-02', studySeconds: 0, cardsReviewed: 0, quizSeconds: 30, quizAttempts: 1 },
    { dateKey: '2026-01-01', studySeconds: 120, cardsReviewed: 7, quizSeconds: 0, quizAttempts: 0 },
  ]);
});

test('card stats group by front and report the latest response', () => {
  const base = { id: 'x', classroomId: 'c', deckId: 'd', userId: 'a', timeSpentSeconds: 1 };
  const stats = buildCardStats([
    { ...base, cardFront: 'hola', response: 'FORGOT', isCorrect: false, reviewedAt: 1 },
    { ...base, cardFront: 'hola', response: 'GOT_IT', isCorrect: true, reviewedAt: 2 },
    { ...base, cardFront: 'adios', response: 'PERFECT', isCorrect: true, reviewedAt: 3 },
    { ...base, cardFront: '  ', response: 'PERFECT', isCorrect: true, reviewedAt: 3 },
  ], 'a');
  assert.deepEqual(stats[0], { cardFront: 'hola', correct: 1, incorrect: 1, lastResponse: 'GOT_IT' });
  assert.equal(stats.length, 2);
});

test('row mappers match the mobile parsers', () => {
  const classroom = classroomFromRow({ id: 'c', owner_id: 'o', name: 'Year 7', classroom_members: [{ count: 12 }] }, 'teacher');
  assert.equal(classroom.memberCount, 12);
  assert.equal(classroom.colorHex, 'BFFF80');
  const parsed = assignmentFromRow({ id: 'a', assignment_type: 'maths', due_date: '2026-03-01T23:59:00Z', max_attempts: null });
  assert.equal(parsed.type, 'maths');
  assert.equal(parsed.dueDate, Date.parse('2026-03-01T23:59:00Z'));
  assert.equal(parsed.maxAttempts, null);
  const sub = mathsSubmissionFromRow({
    id: 's', answers_json: [{ index: 0, answer: 'x = 3' }], workings_json: [{ index: 0, working: 'notes' }], graded_at: null,
  });
  assert.deepEqual(sub.answers, [{ index: 0, answer: 'x = 3', working: 'notes' }]);
  assert.equal(sub.gradedAt, null);
});

test('custom questions require at least two options', () => {
  const quiz = { ...assignment('q', null), questionsData: [
    { front: 'Q1', back: 'A', options: ['A', 'B'], correct_index: 0 },
    { front: 'Q2', back: 'A', options: ['A'], correct_index: 0 },
  ] };
  assert.equal(customQuestions(quiz).length, 1);
});

test('quiz options use authored options or the correct back plus distractors', () => {
  const identity = <T,>(items: T[]) => items;
  const q = (index: number, back: string, options: string[] = []) => ({ index, front: `f${index}`, back, example: '', options, correctIndex: -1 });
  assert.deepEqual(buildQuizOptions([q(0, 'A', ['A', 'B', 'C'])], 0, identity), ['A', 'B', 'C']);
  const generated = buildQuizOptions([q(0, '[hl]cat[/hl]'), q(1, 'dog'), q(2, 'cat'), q(3, 'fish'), q(4, 'bird')], 0, identity);
  assert.deepEqual(generated, ['dog', 'fish', 'bird', 'cat']);
});

test('join codes use the shared six-character alphabet', () => {
  assert.match(generateJoinCode(), /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(generateJoinCode(() => 0), 'AAAAAA');
});

test('deck colour and due date helpers match the apps', () => {
  assert.equal(rgbToHex(0.75, 1, 0.5), 'BFFF7F');
  assert.equal(rgbToHex(2, -1, Number.NaN), 'FF0000');
  const due = new Date(dueDateFromInput('2026-03-04')!);
  assert.deepEqual([due.getFullYear(), due.getMonth(), due.getDate(), due.getHours(), due.getMinutes()], [2026, 2, 4, 23, 59]);
  assert.equal(dueDateFromInput(''), null);
});

test('work it out drawings round-trip and decode mobile payloads', () => {
  const encoded = encodeWorkItOut([{ points: [{ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 200 }], color: '#22222c', width: 4 }], 200, 400);
  assert.ok(encoded.startsWith('workitout.v1:'));
  const decoded = decodeWorkItOut(encoded)!;
  assert.deepEqual(decoded[0]!.points.map((p: { x: number; y: number }) => [p.x, p.y]), [[0, 0], [0.25, 0.125], [0.5, 0.5]]);
  assert.equal(decoded[0]!.color, '#22222C');
  assert.equal(decoded[0]!.width, 0.02);

  const ios = 'workitout.v1:{"version":1,"platform":"ios","canvasWidth":1,"canvasHeight":1,"strokes":[{"points":[{"x":0.1,"y":0.2,"pressure":0.8}],"color":"#1F5FBF","alpha":1,"width":0.006,"tool":"pen"}]}';
  assert.equal(decodeWorkItOut(ios)![0]!.points[0]!.pressure, 0.8);
  assert.equal(decodeWorkItOut('plain text notes'), null);
  assert.equal(encodeWorkItOut([], 100, 100), '');
});

test('work it out drawings record their aspect ratio; legacy 1×1 drawings do not', () => {
  const encoded = encodeWorkItOut([{ points: [{ x: 10, y: 10 }, { x: 100, y: 300 }], color: '#22222C', width: 4 }], 200, 400);
  const drawing = decodeWorkItOutDrawing(encoded)!;
  assert.equal(drawing.aspect, 2);
  const legacy = 'workitout.v1:{"version":1,"platform":"android","canvasWidth":1,"canvasHeight":1,"strokes":[{"points":[{"x":0.1,"y":0.2}],"color":"#1F5FBF","alpha":1,"width":0.006,"tool":"pen"}]}';
  assert.equal(decodeWorkItOutDrawing(legacy)!.aspect, null);
  // A tall phone drawing reloaded into a wide pad keeps its shape, anchored top-left.
  assert.deepEqual(fitWorkItOut(2, 1000, 500), { width: 250, height: 500 });
  assert.deepEqual(fitWorkItOut(null, 1000, 500), { width: 1000, height: 500 });
});

test('work it out pads share one portrait page shape (same rule as iOS/Android)', () => {
  assert.deepEqual(workItOutPageRect(390, 700), { x: 0, y: 0, width: 390, height: 520 });
  assert.deepEqual(workItOutPageRect(1000, 600), { x: 275, y: 0, width: 450, height: 600 });
  assert.deepEqual(workItOutPageRect(0, 600), { x: 0, y: 0, width: 0, height: 0 });
  const page = workItOutPageRect(1000, 600);
  const encoded = encodeWorkItOut([{ points: [{ x: 10, y: 10 }, { x: 200, y: 500 }], color: '#22222C', width: 4 }], page.width, page.height);
  assert.ok(Math.abs(decodeWorkItOutDrawing(encoded)!.aspect! - WORK_IT_OUT_PAGE_ASPECT) < 1e-9);
  assert.equal(MAX_CLASSROOM_DECK_CARDS, 500);
});

test('work it out simplification is idempotent and drawings stay under the server limit', () => {
  // Dense stroke: a point every 0.5px, so simplification removes some points.
  const dense = Array.from({ length: 400 }, (_, i) => ({ x: 10 + i * 0.5, y: 20 + Math.sin(i / 10) * 30 }));
  const first = encodeWorkItOut([{ points: dense, color: '#22222C', width: 4 }], 400, 600);
  const firstPoints = decodeWorkItOut(first)![0]!.points;
  assert.ok(firstPoints.length < dense.length);
  // Reopen at the same size and save again: no further thinning.
  const reloaded = firstPoints.map((p: { x: number; y: number }) => ({ x: p.x * 400, y: p.y * 600 }));
  const second = encodeWorkItOut([{ points: reloaded, color: '#22222C', width: 4 }], 400, 600);
  assert.equal(decodeWorkItOut(second)![0]!.points.length, firstPoints.length);
  assert.deepEqual(simplifyStrokePoints([{ x: 0, y: 0 }, { x: 0.001, y: 0 }, { x: 0.05, y: 0 }], 100, 100, 0.002).length, 2);
  // Two grid steps sits exactly on the threshold: kept (same expression as iOS/Android).
  assert.deepEqual(simplifyStrokePoints([{ x: 0.5, y: 0 }, { x: 0.502, y: 0 }, { x: 0.9, y: 0 }], 400, 600, 0.002).length, 3);

  // Enormous drawing: re-simplified until it fits under the server's cap.
  const huge = Array.from({ length: 60 }, (_, s) => ({
    points: Array.from({ length: 800 }, (_, i) => ({ x: (i * 1.3) % 1000, y: s * 10 + (i % 7) })),
    color: '#22222C',
    width: 4,
  }));
  assert.ok(encodeWorkItOut(huge, 1000, 800).length <= WORK_IT_OUT_MAX_LENGTH);
});
