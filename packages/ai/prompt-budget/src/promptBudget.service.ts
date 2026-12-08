export interface PromptBudgetEvaluation {
  sanitizedText: string;
  estimatedTokens: number;
  withinBudget: boolean;
}

export function evaluatePromptBudget(
  rawText: string,
  maxChars = 4000,
  maxTokens = 1200
): PromptBudgetEvaluation {
  const clean = (typeof rawText === 'string' ? rawText : '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, Math.max(1, maxChars));

  const estimatedTokens = clean ? Math.ceil(clean.length / 4) : 0;
  return {
    sanitizedText: clean,
    estimatedTokens,
    withinBudget: estimatedTokens <= maxTokens
  };
}
