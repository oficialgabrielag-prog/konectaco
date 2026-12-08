import test from 'node:test';
import assert from 'node:assert/strict';
import { ChatAttachmentMetaPriorityQueue } from '../src/attachmentSanitizerSchedulerCoreEngineScheduler.service';
import { summarizeChatAttachmentMetaBatch } from '../src/attachmentSanitizerSchedulerCoreEngineBatchAudit.service';

test('ChatAttachmentMetaPriorityQueue ordena por prioridade e evita duplicação por ID', () => {
  const q = new ChatAttachmentMetaPriorityQueue();
  q.enqueue({ id: 'j1', actorId: 'u1', createdAtMs: 100 }, 20);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  assert.equal(q.size(), 2);
  assert.equal(q.dequeue()?.payload.id, 'j2');
});

test('summarizeChatAttachmentMetaBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeChatAttachmentMetaBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'allowed' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.attachment_sanitizer_scheduler_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('ChatAttachmentMetaPriorityQueue'.length > 0);
});
