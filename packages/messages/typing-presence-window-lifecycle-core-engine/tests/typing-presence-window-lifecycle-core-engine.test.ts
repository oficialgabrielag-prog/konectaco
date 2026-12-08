import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionTypingPresenceEntryState, canTransitionTypingPresenceEntry } from '../src/typingPresenceWindowLifecycleCoreEngineStateMachine.service';
import { summarizeTypingPresenceEntryBatch } from '../src/typingPresenceWindowLifecycleCoreEngineBatchAudit.service';

test('transitionTypingPresenceEntryState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionTypingPresenceEntryState('typing', 'expired', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'expired');

  const same = canTransitionTypingPresenceEntry('typing', 'typing');
  assert.equal(same, false);
});

test('summarizeTypingPresenceEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTypingPresenceEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'typing' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.typing_presence_window_lifecycle_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionTypingPresenceEntryState'.length > 0);
});
