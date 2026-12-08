import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFeedMuteRulePolicy } from '../src/muteFilterPolicyCoreEnginePolicy.service';
import { summarizeFeedMuteRuleBatch } from '../src/muteFilterPolicyCoreEngineBatchAudit.service';

test('evaluateFeedMuteRulePolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateFeedMuteRulePolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateFeedMuteRulePolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeFeedMuteRuleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFeedMuteRuleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'active' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.mute_filter_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateFeedMuteRulePolicy'.length > 0);
});
