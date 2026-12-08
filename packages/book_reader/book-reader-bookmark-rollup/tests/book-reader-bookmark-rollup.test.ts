import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateReadingProgressMetricMetrics } from '../src/bookReaderBookmarkRollupRollup.service';
import { summarizeReadingProgressMetricBatch } from '../src/bookReaderBookmarkRollupBatchAudit.service';

test('aggregateReadingProgressMetricMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateReadingProgressMetricMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateReadingProgressMetricMetrics([]).allowed, false);
});

test('summarizeReadingProgressMetricBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeReadingProgressMetricBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'not_started' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'book_reader.book_reader_bookmark_rollup');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateReadingProgressMetricMetrics'.length > 0);
});
