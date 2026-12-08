import type { ModuleExecutionDecision } from './types';

export class ContentTextSampleQuotaController {
  private readonly windows = new Map<string, number[]>();

  constructor(private readonly maxEvents: number, private readonly windowMs: number) {
    if (maxEvents < 1 || windowMs < 100) {
      throw new Error('Configuração de quota inválida.');
    }
  }

  consume(actorKey: string, nowMs = Date.now()): ModuleExecutionDecision {
    const cleanKey = actorKey.trim();
    if (!cleanKey) {
      return {
        allowed: false,
        state: 'high_severity',
        score: 0,
        reasons: ['Chave de ator obrigatória.'],
        normalizedAtMs: Math.floor(nowMs)
      };
    }
    const cutoff = nowMs - this.windowMs;
    const recent = (this.windows.get(cleanKey) || []).filter((t) => t > cutoff);
    if (recent.length >= this.maxEvents) {
      return {
        allowed: false,
        state: 'flagged_review',
        score: 0,
        reasons: ['Quota excedida na janela atual.'],
        normalizedAtMs: Math.floor(nowMs)
      };
    }
    recent.push(nowMs);
    this.windows.set(cleanKey, recent);
    const remainingRatio = Math.round(((this.maxEvents - recent.length) / this.maxEvents) * 100);
    return {
      allowed: true,
      state: 'clean',
      score: remainingRatio,
      reasons: [],
      normalizedAtMs: Math.floor(nowMs)
    };
  }
}
