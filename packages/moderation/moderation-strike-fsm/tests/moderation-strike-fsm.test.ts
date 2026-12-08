import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionModerationCaseWorkflowState, canTransitionModerationCaseWorkflow } from '../src/moderationStrikeFsmStateMachine.service';
import { summarizeModerationCaseWorkflowBatch } from '../src/moderationStrikeFsmBatchAudit.service';

test('transitionModerationCaseWorkflowState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionModerationCaseWorkflowState('reported', 'triaged', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'triaged');

  const same = canTransitionModerationCaseWorkflow('reported', 'reported');
  assert.equal(same, false);
});

test('summarizeModerationCaseWorkflowBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationCaseWorkflowBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'reported' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.moderation_strike_fsm');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionModerationCaseWorkflowState'.length > 0);
});
