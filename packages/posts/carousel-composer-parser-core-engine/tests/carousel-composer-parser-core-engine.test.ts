import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePostCarouselSlide } from '../src/carouselComposerParserCoreEngineParser.service';
import { summarizePostCarouselSlideBatch } from '../src/carouselComposerParserCoreEngineBatchAudit.service';

test('parsePostCarouselSlide higieniza entrada e rejeita texto vazio', () => {
  const ok = parsePostCarouselSlide('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parsePostCarouselSlide('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizePostCarouselSlideBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizePostCarouselSlideBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'draft' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'posts.carousel_composer_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parsePostCarouselSlide'.length > 0);
});
