import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConversationUnreadState } from '../src/threadUnreadCounterValidationCoreEngineValidator.service';
import { summarizeConversationUnreadStateBatch } from '../src/threadUnreadCounterValidationCoreEngineBatchAudit.service';

test('validateConversationUnreadState aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateConversationUnreadState({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    conversationId: 'ok',
    lastReadAtMs: 10
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateConversationUnreadState({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeConversationUnreadStateBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeConversationUnreadStateBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'unread' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.thread_unread_counter_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateConversationUnreadState'.length > 0);
});
