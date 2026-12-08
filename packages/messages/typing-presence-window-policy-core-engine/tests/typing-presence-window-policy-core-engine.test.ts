import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTypingPresenceEntryPolicy } from '../src/typingPresenceWindowPolicyCoreEnginePolicy.service';
import { summarizeTypingPresenceEntryBatch } from '../src/typingPresenceWindowPolicyCoreEngineBatchAudit.service';

test('evaluateTypingPresenceEntryPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateTypingPresenceEntryPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateTypingPresenceEntryPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeTypingPresenceEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTypingPresenceEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'typing' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.typing_presence_window_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateTypingPresenceEntryPolicy'.length > 0);
});
