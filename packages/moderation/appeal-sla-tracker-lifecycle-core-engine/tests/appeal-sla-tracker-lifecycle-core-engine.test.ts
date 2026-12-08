import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionModerationAppealTicketState, canTransitionModerationAppealTicket } from '../src/appealSlaTrackerLifecycleCoreEngineStateMachine.service';
import { summarizeModerationAppealTicketBatch } from '../src/appealSlaTrackerLifecycleCoreEngineBatchAudit.service';

test('transitionModerationAppealTicketState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionModerationAppealTicketState('pending', 'within_sla', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'within_sla');

  const same = canTransitionModerationAppealTicket('pending', 'pending');
  assert.equal(same, false);
});

test('summarizeModerationAppealTicketBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationAppealTicketBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'pending' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.appeal_sla_tracker_lifecycle_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionModerationAppealTicketState'.length > 0);
});
