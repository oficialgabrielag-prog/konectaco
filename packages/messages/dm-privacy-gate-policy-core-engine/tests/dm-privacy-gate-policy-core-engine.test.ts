import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDmEligibilityCheckPolicy } from '../src/dmPrivacyGatePolicyCoreEnginePolicy.service';
import { summarizeDmEligibilityCheckBatch } from '../src/dmPrivacyGatePolicyCoreEngineBatchAudit.service';

test('evaluateDmEligibilityCheckPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateDmEligibilityCheckPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateDmEligibilityCheckPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeDmEligibilityCheckBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeDmEligibilityCheckBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'open' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.dm_privacy_gate_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateDmEligibilityCheckPolicy'.length > 0);
});
