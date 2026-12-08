import test from 'node:test';
import assert from 'node:assert/strict';
import { extractSocialEntities } from '../src/mentionParser.service';

test('extractSocialEntities extrai menções e hashtags sem duplicados', () => {
  const parsed = extractSocialEntities('Olá @Gabriel_AO e @gabriel_ao! Projeto #Inovação #Angola #inovação');
  assert.deepEqual(parsed.mentions, ['gabriel_ao']);
  assert.deepEqual(parsed.hashtags, ['inovação', 'angola']);
});

test('extractSocialEntities lida com texto vazio', () => {
  assert.deepEqual(extractSocialEntities('   '), { mentions: [], hashtags: [] });
});
