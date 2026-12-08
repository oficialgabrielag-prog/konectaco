import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateModerationAppealTicketMetrics } from '../src/appealSlaTrackerRollupCoreEngineRollup.service';
import { summarizeModerationAppealTicketBatch } from '../src/appealSlaTrackerRollupCoreEngineBatchAudit.service';

test('aggregateModerationAppealTicketMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateModerationAppealTicketMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateModerationAppealTicketMetrics([]).allowed, false);
});

test('summarizeModerationAppealTicketBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationAppealTicketBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'pending' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.appeal_sla_tracker_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateModerationAppealTicketMetrics'.length > 0);
});
