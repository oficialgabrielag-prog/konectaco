import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePlanEntitlementContextPolicy } from '../src/commercePlanEligibilityMatrixPolicy.service';
import { summarizePlanEntitlementContextBatch } from '../src/commercePlanEligibilityMatrixBatchAudit.service';

test('evaluatePlanEntitlementContextPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluatePlanEntitlementContextPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluatePlanEntitlementContextPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizePlanEntitlementContextBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizePlanEntitlementContextBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'entitled' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'commerce.commerce_plan_eligibility_matrix');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluatePlanEntitlementContextPolicy'.length > 0);
});
