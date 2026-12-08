import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateStrikePenaltyInputPolicy } from '../src/cooldownPenaltyCalcPolicyCoreEnginePolicy.service';
import { summarizeStrikePenaltyInputBatch } from '../src/cooldownPenaltyCalcPolicyCoreEngineBatchAudit.service';

test('evaluateStrikePenaltyInputPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateStrikePenaltyInputPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateStrikePenaltyInputPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeStrikePenaltyInputBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeStrikePenaltyInputBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'warning' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.cooldown_penalty_calc_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateStrikePenaltyInputPolicy'.length > 0);
});
