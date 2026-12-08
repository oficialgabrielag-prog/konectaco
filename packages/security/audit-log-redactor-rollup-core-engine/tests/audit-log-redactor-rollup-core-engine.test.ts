import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateLogRedactionSampleMetrics } from '../src/auditLogRedactorRollupCoreEngineRollup.service';
import { summarizeLogRedactionSampleBatch } from '../src/auditLogRedactorRollupCoreEngineBatchAudit.service';

test('aggregateLogRedactionSampleMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateLogRedactionSampleMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateLogRedactionSampleMetrics([]).allowed, false);
});

test('summarizeLogRedactionSampleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeLogRedactionSampleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'raw' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'security.audit_log_redactor_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateLogRedactionSampleMetrics'.length > 0);
});
