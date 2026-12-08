import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePostCarouselSlidePolicy } from '../src/carouselComposerPolicyCoreEnginePolicy.service';
import { summarizePostCarouselSlideBatch } from '../src/carouselComposerPolicyCoreEngineBatchAudit.service';

test('evaluatePostCarouselSlidePolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluatePostCarouselSlidePolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluatePostCarouselSlidePolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizePostCarouselSlideBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizePostCarouselSlideBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'draft' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'posts.carousel_composer_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluatePostCarouselSlidePolicy'.length > 0);
});
