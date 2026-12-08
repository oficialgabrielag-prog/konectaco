import test from 'node:test';
import assert from 'node:assert/strict';
import { ReelSyncJobPriorityQueue } from '../src/reelAudioSyncSchedulerScheduler.service';
import { summarizeReelSyncJobBatch } from '../src/reelAudioSyncSchedulerBatchAudit.service';

test('ReelSyncJobPriorityQueue ordena por prioridade e evita duplicação por ID', () => {
  const q = new ReelSyncJobPriorityQueue();
  q.enqueue({ id: 'j1', actorId: 'u1', createdAtMs: 100 }, 20);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  assert.equal(q.size(), 2);
  assert.equal(q.dequeue()?.payload.id, 'j2');
});

test('summarizeReelSyncJobBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeReelSyncJobBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'queued' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'reels.reel_audio_sync_scheduler');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('ReelSyncJobPriorityQueue'.length > 0);
});
