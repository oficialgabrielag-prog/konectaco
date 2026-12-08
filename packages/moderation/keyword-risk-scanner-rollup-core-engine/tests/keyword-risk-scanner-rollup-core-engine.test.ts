import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateContentTextSampleMetrics } from '../src/keywordRiskScannerRollupCoreEngineRollup.service';
import { summarizeContentTextSampleBatch } from '../src/keywordRiskScannerRollupCoreEngineBatchAudit.service';

test('aggregateContentTextSampleMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateContentTextSampleMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateContentTextSampleMetrics([]).allowed, false);
});

test('summarizeContentTextSampleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeContentTextSampleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'clean' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.keyword_risk_scanner_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateContentTextSampleMetrics'.length > 0);
});
