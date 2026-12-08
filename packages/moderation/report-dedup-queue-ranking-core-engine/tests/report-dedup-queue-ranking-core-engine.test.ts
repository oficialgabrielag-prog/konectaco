import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreModerationReportKey } from '../src/reportDedupQueueRankingCoreEngineScorer.service';
import { summarizeModerationReportKeyBatch } from '../src/reportDedupQueueRankingCoreEngineBatchAudit.service';

test('scoreModerationReportKey calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreModerationReportKey({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreModerationReportKey({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeModerationReportKeyBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationReportKeyBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'opened' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.report_dedup_queue_ranking_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreModerationReportKey'.length > 0);
});
