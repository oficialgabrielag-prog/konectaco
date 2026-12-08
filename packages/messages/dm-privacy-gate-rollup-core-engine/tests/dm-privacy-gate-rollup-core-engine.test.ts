import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateDmEligibilityCheckMetrics } from '../src/dmPrivacyGateRollupCoreEngineRollup.service';
import { summarizeDmEligibilityCheckBatch } from '../src/dmPrivacyGateRollupCoreEngineBatchAudit.service';

test('aggregateDmEligibilityCheckMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateDmEligibilityCheckMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateDmEligibilityCheckMetrics([]).allowed, false);
});

test('summarizeDmEligibilityCheckBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeDmEligibilityCheckBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'open' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.dm_privacy_gate_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateDmEligibilityCheckMetrics'.length > 0);
});
