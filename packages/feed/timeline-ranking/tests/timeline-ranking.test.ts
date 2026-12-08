import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreTimelinePostCandidate } from '../src/timelineRankingScorer.service';
import { summarizeTimelinePostCandidateBatch } from '../src/timelineRankingBatchAudit.service';

test('scoreTimelinePostCandidate calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreTimelinePostCandidate({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreTimelinePostCandidate({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeTimelinePostCandidateBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTimelinePostCandidateBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'candidate' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.timeline_ranking');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreTimelinePostCandidate'.length > 0);
});
