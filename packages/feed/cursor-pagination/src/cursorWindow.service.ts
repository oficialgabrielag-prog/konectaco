export interface FeedCursorItem {
  id: string;
  created_at: string;
}

export function clampFeedLimit(rawLimit?: number, fallback = 20): number {
  if (typeof rawLimit !== 'number' || !Number.isFinite(rawLimit)) return fallback;
  return Math.max(1, Math.min(50, Math.floor(rawLimit)));
}

export function mergeFeedPages<T extends FeedCursorItem>(existing: T[], incoming: T[]): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const item of [...existing, ...incoming]) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  return merged.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function extractNextCursor<T extends FeedCursorItem>(items: T[]): string | null {
  if (!items.length) return null;
  return items[items.length - 1]?.created_at || null;
}
