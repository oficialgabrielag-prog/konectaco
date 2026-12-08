import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTrendingTopicWindow } from '../src/trendingAngolaValidationCoreEngineValidator.service';
import { summarizeTrendingTopicWindowBatch } from '../src/trendingAngolaValidationCoreEngineBatchAudit.service';

test('validateTrendingTopicWindow aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateTrendingTopicWindow({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    topicTag: 'ok',
    province: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateTrendingTopicWindow({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeTrendingTopicWindowBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTrendingTopicWindowBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'rising' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.trending_angola_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateTrendingTopicWindow'.length > 0);
});
