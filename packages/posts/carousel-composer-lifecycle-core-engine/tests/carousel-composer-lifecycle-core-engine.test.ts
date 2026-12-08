import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionPostCarouselSlideState, canTransitionPostCarouselSlide } from '../src/carouselComposerLifecycleCoreEngineStateMachine.service';
import { summarizePostCarouselSlideBatch } from '../src/carouselComposerLifecycleCoreEngineBatchAudit.service';

test('transitionPostCarouselSlideState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionPostCarouselSlideState('draft', 'ordered', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'ordered');

  const same = canTransitionPostCarouselSlide('draft', 'draft');
  assert.equal(same, false);
});

test('summarizePostCarouselSlideBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizePostCarouselSlideBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'draft' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'posts.carousel_composer_lifecycle_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionPostCarouselSlideState'.length > 0);
});
