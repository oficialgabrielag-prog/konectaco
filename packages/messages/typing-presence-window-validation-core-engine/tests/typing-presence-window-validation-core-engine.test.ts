import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTypingPresenceEntry } from '../src/typingPresenceWindowValidationCoreEngineValidator.service';
import { summarizeTypingPresenceEntryBatch } from '../src/typingPresenceWindowValidationCoreEngineBatchAudit.service';

test('validateTypingPresenceEntry aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateTypingPresenceEntry({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    conversationId: 'ok',
    userId: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateTypingPresenceEntry({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeTypingPresenceEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTypingPresenceEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'typing' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.typing_presence_window_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateTypingPresenceEntry'.length > 0);
});
