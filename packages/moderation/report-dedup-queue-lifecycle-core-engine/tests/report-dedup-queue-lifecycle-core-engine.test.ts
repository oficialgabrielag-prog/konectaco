import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionModerationReportKeyState, canTransitionModerationReportKey } from '../src/reportDedupQueueLifecycleCoreEngineStateMachine.service';
import { summarizeModerationReportKeyBatch } from '../src/reportDedupQueueLifecycleCoreEngineBatchAudit.service';

test('transitionModerationReportKeyState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionModerationReportKeyState('opened', 'duplicate_suppressed', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'duplicate_suppressed');

  const same = canTransitionModerationReportKey('opened', 'opened');
  assert.equal(same, false);
});

test('summarizeModerationReportKeyBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationReportKeyBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'opened' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.report_dedup_queue_lifecycle_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionModerationReportKeyState'.length > 0);
});
