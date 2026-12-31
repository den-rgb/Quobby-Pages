import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-expect-error Node's strip-types test runner needs the explicit .ts extension.
import * as gameTypes from './types.ts';

test('removes Letter Ledger answer-category hints from public challenge data', () => {
  const toPublicChallengeData = (gameTypes as unknown as {
    toPublicChallengeData?: (game: string, data: Record<string, unknown>) => Record<string, unknown>;
  }).toPublicChallengeData;

  assert.equal(typeof toPublicChallengeData, 'function');
  assert.deepEqual(
    toPublicChallengeData?.('letter-ledger', { hint: 'A natural word', maxGuesses: 8 }),
    { maxGuesses: 8 },
  );
});

test('groups Letter Ledger wins into one through eight attempt buckets', () => {
  const distribution = (gameTypes as {
    letterLedgerWinDistribution?: (attempts: Array<number | null | undefined>) => number[];
  }).letterLedgerWinDistribution;

  assert.equal(typeof distribution, 'function');
  assert.deepEqual(distribution?.([1, 1, 3, 8, 9, null, 0]), [2, 0, 1, 0, 0, 0, 0, 1]);
});

test('rebuilds a finished round from a stored completion', () => {
  const rebuild = (gameTypes as {
    completedRoundFromStored?: (
      challenge: { game: string; challengeId: string; date: string },
      outcome: string,
      stored: unknown,
      distribution?: number[],
    ) => Record<string, unknown> | undefined;
  }).completedRoundFromStored;

  assert.equal(typeof rebuild, 'function');
  const challenge = { game: 'letter-ledger', challengeId: 'qurator:letter-ledger:2026-12-31', date: '2026-12-31' };
  const feedback = [{ guess: 'crane', green: 5, yellow: 0, red: 0, marks: ['green', 'green', 'green', 'green', 'green'] }];
  assert.deepEqual(rebuild?.(challenge, 'won', { attempts: 1, answer: 'crane', feedback }, [1, 0, 0, 0, 0, 0, 0, 0]), {
    ended: true,
    game: 'letter-ledger',
    challengeId: 'qurator:letter-ledger:2026-12-31',
    date: '2026-12-31',
    outcome: 'won',
    attempts: 1,
    answer: 'crane',
    feedback,
    claimable: false,
    rewardPending: false,
    rewarded: true,
    alreadyRewarded: true,
    xpAwarded: 0,
    letterLedgerWinDistribution: [1, 0, 0, 0, 0, 0, 0, 0],
  });
  assert.equal(rebuild?.(challenge, 'won', null), undefined);
  assert.equal(rebuild?.(challenge, 'lost', { attempts: 3, answer: 'crane' }), undefined);
});

test('rebuilds a Letter Ledger win without a stored round from its attempt count', () => {
  const legacy = (gameTypes as {
    legacyLetterLedgerRound?: (
      challenge: { game: string; challengeId: string; date: string },
      outcome: string,
      attemptCount: unknown,
      answer: unknown,
      distribution?: number[],
    ) => Record<string, unknown> | undefined;
  }).legacyLetterLedgerRound;

  assert.equal(typeof legacy, 'function');
  const challenge = { game: 'letter-ledger', challengeId: 'qurator:letter-ledger:2026-12-31', date: '2026-12-31' };
  assert.deepEqual(legacy?.(challenge, 'won', 6, 'CRANE', [0, 0, 0, 0, 1, 2, 0, 0]), {
    ended: true,
    game: 'letter-ledger',
    challengeId: 'qurator:letter-ledger:2026-12-31',
    date: '2026-12-31',
    outcome: 'won',
    attempts: 6,
    answer: 'crane',
    feedback: [],
    claimable: false,
    rewardPending: false,
    rewarded: true,
    alreadyRewarded: true,
    xpAwarded: 0,
    letterLedgerWinDistribution: [0, 0, 0, 0, 1, 2, 0, 0],
  });
  assert.equal(legacy?.(challenge, 'lost', 6, 'crane'), undefined);
  assert.equal(legacy?.(challenge, 'won', null, 'crane'), undefined);
  assert.equal(legacy?.(challenge, 'won', 9, 'crane'), undefined);
  assert.equal(legacy?.(challenge, 'won', 3, ''), undefined);
  assert.equal(legacy?.({ ...challenge, game: 'riddle-master' }, 'won', 3, 'echo'), undefined);
});
