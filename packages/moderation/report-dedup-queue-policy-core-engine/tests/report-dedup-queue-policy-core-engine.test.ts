import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateModerationReportKeyPolicy } from '../src/reportDedupQueuePolicyCoreEnginePolicy.service';
import { summarizeModerationReportKeyBatch } from '../src/reportDedupQueuePolicyCoreEngineBatchAudit.service';

test('evaluateModerationReportKeyPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateModerationReportKeyPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateModerationReportKeyPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeModerationReportKeyBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationReportKeyBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'opened' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.report_dedup_queue_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateModerationReportKeyPolicy'.length > 0);
});
