import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionDmEligibilityCheckState, canTransitionDmEligibilityCheck } from '../src/dmPrivacyGateLifecycleCoreEngineStateMachine.service';
import { summarizeDmEligibilityCheckBatch } from '../src/dmPrivacyGateLifecycleCoreEngineBatchAudit.service';

test('transitionDmEligibilityCheckState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionDmEligibilityCheckState('open', 'request_folder', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'request_folder');

  const same = canTransitionDmEligibilityCheck('open', 'open');
  assert.equal(same, false);
});

test('summarizeDmEligibilityCheckBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeDmEligibilityCheckBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'open' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.dm_privacy_gate_lifecycle_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionDmEligibilityCheckState'.length > 0);
});
