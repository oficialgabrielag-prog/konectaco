import test from 'node:test';
import assert from 'node:assert/strict';
import { ContentTextSamplePriorityQueue } from '../src/keywordRiskScannerSchedulerCoreEngineScheduler.service';
import { summarizeContentTextSampleBatch } from '../src/keywordRiskScannerSchedulerCoreEngineBatchAudit.service';

test('ContentTextSamplePriorityQueue ordena por prioridade e evita duplicação por ID', () => {
  const q = new ContentTextSamplePriorityQueue();
  q.enqueue({ id: 'j1', actorId: 'u1', createdAtMs: 100 }, 20);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  assert.equal(q.size(), 2);
  assert.equal(q.dequeue()?.payload.id, 'j2');
});

test('summarizeContentTextSampleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeContentTextSampleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'clean' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.keyword_risk_scanner_scheduler_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('ContentTextSamplePriorityQueue'.length > 0);
});
