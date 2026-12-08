import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionPostLifecycleRecordState, canTransitionPostLifecycleRecord } from '../src/postEditorialLifecycleStateMachine.service';
import { summarizePostLifecycleRecordBatch } from '../src/postEditorialLifecycleBatchAudit.service';

test('transitionPostLifecycleRecordState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionPostLifecycleRecordState('draft', 'scheduled', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'scheduled');

  const same = canTransitionPostLifecycleRecord('draft', 'draft');
  assert.equal(same, false);
});

test('summarizePostLifecycleRecordBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizePostLifecycleRecordBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'draft' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'posts.post_editorial_lifecycle');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionPostLifecycleRecordState'.length > 0);
});
