import test from 'node:test';
import assert from 'node:assert/strict';
import { ModerationAppealTicketPriorityQueue } from '../src/appealSlaTrackerSchedulerCoreEngineScheduler.service';
import { summarizeModerationAppealTicketBatch } from '../src/appealSlaTrackerSchedulerCoreEngineBatchAudit.service';

test('ModerationAppealTicketPriorityQueue ordena por prioridade e evita duplicação por ID', () => {
  const q = new ModerationAppealTicketPriorityQueue();
  q.enqueue({ id: 'j1', actorId: 'u1', createdAtMs: 100 }, 20);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  assert.equal(q.size(), 2);
  assert.equal(q.dequeue()?.payload.id, 'j2');
});

test('summarizeModerationAppealTicketBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationAppealTicketBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'pending' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.appeal_sla_tracker_scheduler_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('ModerationAppealTicketPriorityQueue'.length > 0);
});
