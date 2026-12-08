import test from 'node:test';
import assert from 'node:assert/strict';
import { StrikePenaltyInputQuotaController } from '../src/cooldownPenaltyCalcQuotaCoreEngineQuota.service';
import { summarizeStrikePenaltyInputBatch } from '../src/cooldownPenaltyCalcQuotaCoreEngineBatchAudit.service';

test('StrikePenaltyInputQuotaController bloqueia excesso dentro da janela e liberta após expiração', () => {
  const ctrl = new StrikePenaltyInputQuotaController(2, 5000);
  assert.equal(ctrl.consume('actor-1', 1000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 2000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 3000).allowed, false);
  assert.equal(ctrl.consume('actor-1', 7000).allowed, true);
});

test('summarizeStrikePenaltyInputBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeStrikePenaltyInputBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'warning' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.cooldown_penalty_calc_quota_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('StrikePenaltyInputQuotaController'.length > 0);
});
