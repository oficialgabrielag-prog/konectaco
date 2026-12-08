import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionMessageReceiptStateState, canTransitionMessageReceiptState } from '../src/messageDeliveryFsmStateMachine.service';
import { summarizeMessageReceiptStateBatch } from '../src/messageDeliveryFsmBatchAudit.service';

test('transitionMessageReceiptStateState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionMessageReceiptStateState('queued', 'sent', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'sent');

  const same = canTransitionMessageReceiptState('queued', 'queued');
  assert.equal(same, false);
});

test('summarizeMessageReceiptStateBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeMessageReceiptStateBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'queued' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.message_delivery_fsm');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionMessageReceiptStateState'.length > 0);
});
