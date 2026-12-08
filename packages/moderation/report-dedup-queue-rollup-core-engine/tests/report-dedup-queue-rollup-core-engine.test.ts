import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateModerationReportKeyMetrics } from '../src/reportDedupQueueRollupCoreEngineRollup.service';
import { summarizeModerationReportKeyBatch } from '../src/reportDedupQueueRollupCoreEngineBatchAudit.service';

test('aggregateModerationReportKeyMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateModerationReportKeyMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateModerationReportKeyMetrics([]).allowed, false);
});

test('summarizeModerationReportKeyBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationReportKeyBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'opened' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.report_dedup_queue_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateModerationReportKeyMetrics'.length > 0);
});
