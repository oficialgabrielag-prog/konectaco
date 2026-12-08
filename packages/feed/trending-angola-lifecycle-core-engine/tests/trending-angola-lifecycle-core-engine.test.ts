import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionTrendingTopicWindowState, canTransitionTrendingTopicWindow } from '../src/trendingAngolaLifecycleCoreEngineStateMachine.service';
import { summarizeTrendingTopicWindowBatch } from '../src/trendingAngolaLifecycleCoreEngineBatchAudit.service';

test('transitionTrendingTopicWindowState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionTrendingTopicWindowState('rising', 'peaking', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'peaking');

  const same = canTransitionTrendingTopicWindow('rising', 'rising');
  assert.equal(same, false);
});

test('summarizeTrendingTopicWindowBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTrendingTopicWindowBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'rising' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.trending_angola_lifecycle_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionTrendingTopicWindowState'.length > 0);
});
