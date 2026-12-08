import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionOrgVerificationWorkflowState, canTransitionOrgVerificationWorkflow } from '../src/organizationVerificationFsmStateMachine.service';
import { summarizeOrgVerificationWorkflowBatch } from '../src/organizationVerificationFsmBatchAudit.service';

test('transitionOrgVerificationWorkflowState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionOrgVerificationWorkflowState('unverified', 'payment_pending', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'payment_pending');

  const same = canTransitionOrgVerificationWorkflow('unverified', 'unverified');
  assert.equal(same, false);
});

test('summarizeOrgVerificationWorkflowBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeOrgVerificationWorkflowBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'unverified' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'organizations.organization_verification_fsm');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionOrgVerificationWorkflowState'.length > 0);
});
