import test from 'node:test';
import assert from 'node:assert/strict';
import { computeEngagementScore } from '../src/engagementScore.service';

test('computeEngagementScore calcula pontuação ponderada determinística', () => {
  assert.equal(
    computeEngagementScore({ likes: 10, comments: 2, shares: 1, bookmarks: 3 }),
    10 + 6 + 4 + 6
  );
});

test('computeEngagementScore rejeita contadores negativos', () => {
  assert.throws(() => computeEngagementScore({ likes: -1, comments: 0, shares: 0, bookmarks: 0 }));
});
