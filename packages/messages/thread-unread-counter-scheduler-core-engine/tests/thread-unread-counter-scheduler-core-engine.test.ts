import test from 'node:test';
import assert from 'node:assert/strict';
import { ConversationUnreadStatePriorityQueue } from '../src/threadUnreadCounterSchedulerCoreEngineScheduler.service';
import { summarizeConversationUnreadStateBatch } from '../src/threadUnreadCounterSchedulerCoreEngineBatchAudit.service';

test('ConversationUnreadStatePriorityQueue ordena por prioridade e evita duplicação por ID', () => {
  const q = new ConversationUnreadStatePriorityQueue();
  q.enqueue({ id: 'j1', actorId: 'u1', createdAtMs: 100 }, 20);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  assert.equal(q.size(), 2);
  assert.equal(q.dequeue()?.payload.id, 'j2');
});

test('summarizeConversationUnreadStateBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeConversationUnreadStateBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'unread' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.thread_unread_counter_scheduler_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('ConversationUnreadStatePriorityQueue'.length > 0);
});
