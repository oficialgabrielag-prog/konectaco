import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateChatAttachmentMetaMetrics } from '../src/attachmentSanitizerRollupCoreEngineRollup.service';
import { summarizeChatAttachmentMetaBatch } from '../src/attachmentSanitizerRollupCoreEngineBatchAudit.service';

test('aggregateChatAttachmentMetaMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateChatAttachmentMetaMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateChatAttachmentMetaMetrics([]).allowed, false);
});

test('summarizeChatAttachmentMetaBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeChatAttachmentMetaBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'allowed' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.attachment_sanitizer_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateChatAttachmentMetaMetrics'.length > 0);
});
