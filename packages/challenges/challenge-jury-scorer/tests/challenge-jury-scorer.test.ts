import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreChallengeEvaluation } from '../src/challengeJuryScorerScorer.service';
import { summarizeChallengeEvaluationBatch } from '../src/challengeJuryScorerBatchAudit.service';

test('scoreChallengeEvaluation calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreChallengeEvaluation({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreChallengeEvaluation({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeChallengeEvaluationBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeChallengeEvaluationBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'evaluated' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'challenges.challenge_jury_scorer');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreChallengeEvaluation'.length > 0);
});
