import test from 'node:test';
import assert from 'node:assert/strict';
import { parseConversationUnreadState } from '../src/threadUnreadCounterParserCoreEngineParser.service';
import { summarizeConversationUnreadStateBatch } from '../src/threadUnreadCounterParserCoreEngineBatchAudit.service';

test('parseConversationUnreadState higieniza entrada e rejeita texto vazio', () => {
  const ok = parseConversationUnreadState('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseConversationUnreadState('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeConversationUnreadStateBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeConversationUnreadStateBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'unread' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.thread_unread_counter_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseConversationUnreadState'.length > 0);
});
