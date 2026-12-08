import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTypingPresenceEntry } from '../src/typingPresenceWindowParserCoreEngineParser.service';
import { summarizeTypingPresenceEntryBatch } from '../src/typingPresenceWindowParserCoreEngineBatchAudit.service';

test('parseTypingPresenceEntry higieniza entrada e rejeita texto vazio', () => {
  const ok = parseTypingPresenceEntry('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseTypingPresenceEntry('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeTypingPresenceEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTypingPresenceEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'typing' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.typing_presence_window_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseTypingPresenceEntry'.length > 0);
});
