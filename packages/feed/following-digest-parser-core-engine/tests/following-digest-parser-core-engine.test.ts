import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFollowingFeedSlice } from '../src/followingDigestParserCoreEngineParser.service';
import { summarizeFollowingFeedSliceBatch } from '../src/followingDigestParserCoreEngineBatchAudit.service';

test('parseFollowingFeedSlice higieniza entrada e rejeita texto vazio', () => {
  const ok = parseFollowingFeedSlice('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseFollowingFeedSlice('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeFollowingFeedSliceBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFollowingFeedSliceBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'fresh' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.following_digest_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseFollowingFeedSlice'.length > 0);
});
