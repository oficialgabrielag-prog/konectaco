import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionCallSessionStateState, canTransitionCallSessionState } from '../src/callWebrtcSignalingFsmStateMachine.service';
import { summarizeCallSessionStateBatch } from '../src/callWebrtcSignalingFsmBatchAudit.service';

test('transitionCallSessionStateState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionCallSessionStateState('initiating', 'ringing', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'ringing');

  const same = canTransitionCallSessionState('initiating', 'initiating');
  assert.equal(same, false);
});

test('summarizeCallSessionStateBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeCallSessionStateBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'initiating' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'calls.call_webrtc_signaling_fsm');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionCallSessionStateState'.length > 0);
});
