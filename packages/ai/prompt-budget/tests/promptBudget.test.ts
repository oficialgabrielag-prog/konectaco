import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePromptBudget } from '../src/promptBudget.service';

test('evaluatePromptBudget sanitiza texto e calcula orçamento', () => {
  const res = evaluatePromptBudget('  Resumo da ideia\u0000 em Angola  ', 100, 50);
  assert.equal(res.sanitizedText, 'Resumo da ideia em Angola');
  assert.equal(res.withinBudget, true);
  assert.ok(res.estimatedTokens > 0);
});

test('evaluatePromptBudget sinaliza excesso de tokens', () => {
  const res = evaluatePromptBudget('a'.repeat(400), 400, 50);
  assert.equal(res.withinBudget, false);
  assert.equal(res.estimatedTokens, 100);
});
