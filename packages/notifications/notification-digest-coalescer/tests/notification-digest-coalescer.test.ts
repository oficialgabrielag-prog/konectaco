import test from 'node:test';
import assert from 'node:assert/strict';
import { NotificationBurstItemQuotaController } from '../src/notificationDigestCoalescerQuota.service';
import { summarizeNotificationBurstItemBatch } from '../src/notificationDigestCoalescerBatchAudit.service';

test('NotificationBurstItemQuotaController bloqueia excesso dentro da janela e liberta após expiração', () => {
  const ctrl = new NotificationBurstItemQuotaController(2, 5000);
  assert.equal(ctrl.consume('actor-1', 1000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 2000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 3000).allowed, false);
  assert.equal(ctrl.consume('actor-1', 7000).allowed, true);
});

test('summarizeNotificationBurstItemBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeNotificationBurstItemBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'coalesced' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'notifications.notification_digest_coalescer');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('NotificationBurstItemQuotaController'.length > 0);
});
