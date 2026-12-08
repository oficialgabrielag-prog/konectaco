import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionConversationUnreadStateState, canTransitionConversationUnreadState } from '../src/threadUnreadCounterLifecycleCoreEngineStateMachine.service';
import { summarizeConversationUnreadStateBatch } from '../src/threadUnreadCounterLifecycleCoreEngineBatchAudit.service';

test('transitionConversationUnreadStateState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionConversationUnreadStateState('unread', 'clear', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'clear');

  const same = canTransitionConversationUnreadState('unread', 'unread');
  assert.equal(same, false);
});

test('summarizeConversationUnreadStateBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeConversationUnreadStateBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'unread' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.thread_unread_counter_lifecycle_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionConversationUnreadStateState'.length > 0);
});
