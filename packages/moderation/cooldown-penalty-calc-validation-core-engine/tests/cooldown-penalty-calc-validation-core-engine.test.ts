import test from 'node:test';
import assert from 'node:assert/strict';
import { validateStrikePenaltyInput } from '../src/cooldownPenaltyCalcValidationCoreEngineValidator.service';
import { summarizeStrikePenaltyInputBatch } from '../src/cooldownPenaltyCalcValidationCoreEngineBatchAudit.service';

test('validateStrikePenaltyInput aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateStrikePenaltyInput({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    priorStrikes: 'ok',
    severityLevel: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateStrikePenaltyInput({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeStrikePenaltyInputBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeStrikePenaltyInputBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'warning' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.cooldown_penalty_calc_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateStrikePenaltyInput'.length > 0);
});
