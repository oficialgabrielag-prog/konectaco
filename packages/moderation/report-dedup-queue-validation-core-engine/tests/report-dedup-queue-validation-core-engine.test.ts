import test from 'node:test';
import assert from 'node:assert/strict';
import { validateModerationReportKey } from '../src/reportDedupQueueValidationCoreEngineValidator.service';
import { summarizeModerationReportKeyBatch } from '../src/reportDedupQueueValidationCoreEngineBatchAudit.service';

test('validateModerationReportKey aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateModerationReportKey({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    reporterId: 'ok',
    targetType: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateModerationReportKey({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeModerationReportKeyBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationReportKeyBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'opened' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.report_dedup_queue_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateModerationReportKey'.length > 0);
});
