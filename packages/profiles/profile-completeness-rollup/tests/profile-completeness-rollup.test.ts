import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateProfileCompletenessInputMetrics } from '../src/profileCompletenessRollupRollup.service';
import { summarizeProfileCompletenessInputBatch } from '../src/profileCompletenessRollupBatchAudit.service';

test('aggregateProfileCompletenessInputMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateProfileCompletenessInputMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateProfileCompletenessInputMetrics([]).allowed, false);
});

test('summarizeProfileCompletenessInputBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeProfileCompletenessInputBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'incomplete' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'profiles.profile_completeness_rollup');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateProfileCompletenessInputMetrics'.length > 0);
});
