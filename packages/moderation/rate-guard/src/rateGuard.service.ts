export interface RateDecision {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

export class SlidingWindowRateGuard {
  private readonly timestamps = new Map<string, number[]>();

  constructor(private readonly maxActions: number, private readonly windowMs: number) {
    if (maxActions < 1 || windowMs < 100) {
      throw new Error('Configuração de limite de frequência inválida.');
    }
  }

  consume(key: string, nowMs = Date.now()): RateDecision {
    const cutoff = nowMs - this.windowMs;
    const recent = (this.timestamps.get(key) || []).filter((t) => t > cutoff);

    if (recent.length >= this.maxActions) {
      const oldest = recent[0];
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: Math.max(0, oldest + this.windowMs - nowMs)
      };
    }

    recent.push(nowMs);
    this.timestamps.set(key, recent);
    return {
      allowed: true,
      remaining: this.maxActions - recent.length,
      retryAfterMs: 0
    };
  }
}
