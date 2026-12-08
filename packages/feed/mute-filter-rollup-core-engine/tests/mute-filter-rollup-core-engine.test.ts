import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateFeedMuteRuleMetrics } from '../src/muteFilterRollupCoreEngineRollup.service';
import { summarizeFeedMuteRuleBatch } from '../src/muteFilterRollupCoreEngineBatchAudit.service';

test('aggregateFeedMuteRuleMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateFeedMuteRuleMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateFeedMuteRuleMetrics([]).allowed, false);
});

test('summarizeFeedMuteRuleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFeedMuteRuleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'active' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.mute_filter_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateFeedMuteRuleMetrics'.length > 0);
});
