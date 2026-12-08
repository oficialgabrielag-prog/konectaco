import test from 'node:test';
import assert from 'node:assert/strict';
import { FeedMuteRuleQuotaController } from '../src/muteFilterQuotaCoreEngineQuota.service';
import { summarizeFeedMuteRuleBatch } from '../src/muteFilterQuotaCoreEngineBatchAudit.service';

test('FeedMuteRuleQuotaController bloqueia excesso dentro da janela e liberta após expiração', () => {
  const ctrl = new FeedMuteRuleQuotaController(2, 5000);
  assert.equal(ctrl.consume('actor-1', 1000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 2000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 3000).allowed, false);
  assert.equal(ctrl.consume('actor-1', 7000).allowed, true);
});

test('summarizeFeedMuteRuleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFeedMuteRuleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'active' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.mute_filter_quota_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('FeedMuteRuleQuotaController'.length > 0);
});
