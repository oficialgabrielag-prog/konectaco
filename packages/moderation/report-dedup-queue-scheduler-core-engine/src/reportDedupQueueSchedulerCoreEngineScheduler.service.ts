import type { ModerationReportKeyPayload } from './types';

export interface QueuedJob {
  payload: ModerationReportKeyPayload;
  priority: number;
}

export class ModerationReportKeyPriorityQueue {
  private readonly items: QueuedJob[] = [];

  enqueue(payload: ModerationReportKeyPayload, priority = 50): number {
    if (!payload?.id) throw new Error('Tarefa sem identificador.');
    const bounded = Math.max(0, Math.min(100, Math.floor(priority)));
    if (this.items.some((x) => x.payload.id === payload.id)) {
      return this.items.length;
    }
    this.items.push({ payload, priority: bounded });
    this.items.sort((a, b) => b.priority - a.priority || a.payload.createdAtMs - b.payload.createdAtMs);
    return this.items.length;
  }

  dequeue(): QueuedJob | undefined {
    return this.items.shift();
  }

  size(): number {
    return this.items.length;
  }
}
