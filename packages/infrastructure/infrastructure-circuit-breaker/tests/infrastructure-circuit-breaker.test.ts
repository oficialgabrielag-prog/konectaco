import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionCircuitBreakerStateState, canTransitionCircuitBreakerState } from '../src/infrastructureCircuitBreakerStateMachine.service';
import { summarizeCircuitBreakerStateBatch } from '../src/infrastructureCircuitBreakerBatchAudit.service';

test('transitionCircuitBreakerStateState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionCircuitBreakerStateState('closed', 'open', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'open');

  const same = canTransitionCircuitBreakerState('closed', 'closed');
  assert.equal(same, false);
});

test('summarizeCircuitBreakerStateBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeCircuitBreakerStateBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'closed' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'infrastructure.infrastructure_circuit_breaker');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionCircuitBreakerStateState'.length > 0);
});
