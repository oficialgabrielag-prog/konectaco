export interface EngagementCounters {
  likes: number;
  comments: number;
  shares: number;
  bookmarks: number;
}

export function computeEngagementScore(counters: EngagementCounters): number {
  const values = [counters.likes, counters.comments, counters.shares, counters.bookmarks];
  for (const val of values) {
    if (!Number.isFinite(val) || val < 0) {
      throw new Error('Contadores de interação devem ser números não negativos.');
    }
  }
  const score =
    Math.floor(counters.likes) * 1 +
    Math.floor(counters.comments) * 3 +
    Math.floor(counters.shares) * 4 +
    Math.floor(counters.bookmarks) * 2;
  return score;
}
