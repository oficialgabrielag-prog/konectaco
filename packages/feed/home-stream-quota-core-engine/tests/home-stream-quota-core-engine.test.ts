import test from 'node:test';
import assert from 'node:assert/strict';
import { HomeFeedEntryQuotaController } from '../src/homeStreamQuotaCoreEngineQuota.service';
import { summarizeHomeFeedEntryBatch } from '../src/homeStreamQuotaCoreEngineBatchAudit.service';

test('HomeFeedEntryQuotaController bloqueia excesso dentro da janela e liberta após expiração', () => {
  const ctrl = new HomeFeedEntryQuotaController(2, 5000);
  assert.equal(ctrl.consume('actor-1', 1000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 2000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 3000).allowed, false);
  assert.equal(ctrl.consume('actor-1', 7000).allowed, true);
});

test('summarizeHomeFeedEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeHomeFeedEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'queued' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.home_stream_quota_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('HomeFeedEntryQuotaController'.length > 0);
});
