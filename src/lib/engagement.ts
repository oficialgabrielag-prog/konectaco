import { supabase } from './supabaseClient';

export type ShareDestination = 'link' | 'chat' | 'community' | 'external' | 'download';

export interface ShareRecordedDetail {
  targetType: string;
  targetId: string;
  delta: number;
}

export interface CommentRecordedDetail {
  targetType: string;
  targetId: string;
  totalCount?: number;
  delta: number;
}

export const SHARE_RECORDED_EVENT = 'konecta-share-recorded';
export const COMMENT_RECORDED_EVENT = 'konecta-comment-recorded';

export function normalizeEngagementCount(value?: number | null): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

export function formatEngagementCount(value?: number | null): string {
  const count = normalizeEngagementCount(value);
  if (count < 1000) return String(count);
  try {
    return new Intl.NumberFormat('pt-AO', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(count);
  } catch {
    if (count >= 1_000_000) {
      return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
    }
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
}

export function aggregateShareCounts(
  rows: Array<{ target_id?: string | null }> | null | undefined
): Record<string, number> {
  const counts: Record<string, number> = {};
  if (!Array.isArray(rows)) return counts;
  for (const row of rows) {
    const id = row?.target_id;
    if (!id) continue;
    counts[id] = (counts[id] || 0) + 1;
  }
  return counts;
}

export function mergeShareCountMaps(
  ...maps: Array<Record<string, number> | null | undefined>
): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const map of maps) {
    if (!map) continue;
    for (const [id, count] of Object.entries(map)) {
      const normalized = normalizeEngagementCount(count);
      if (normalized > 0) {
        merged[id] = (merged[id] || 0) + normalized;
      }
    }
  }
  return merged;
}

export function applyShareCountDelta<T extends { id: string; shares_count?: number }>(
  items: T[],
  targetId: string,
  delta = 1
): T[] {
  if (!Array.isArray(items) || !targetId || delta === 0) return items;
  let changed = false;
  const next = items.map((item) => {
    if (item.id !== targetId) return item;
    changed = true;
    const current = normalizeEngagementCount(item.shares_count);
    return {
      ...item,
      shares_count: Math.max(0, current + delta),
    };
  });
  return changed ? next : items;
}

export function applyCommentCountDelta<T extends { id: string; comments_count?: number }>(
  items: T[],
  targetId: string,
  delta = 1,
  totalCount?: number
): T[] {
  if (!Array.isArray(items) || !targetId) return items;
  let changed = false;
  const next = items.map((item) => {
    if (item.id !== targetId) return item;
    changed = true;
    const current = normalizeEngagementCount(item.comments_count);
    const updatedCount =
      typeof totalCount === 'number' && Number.isFinite(totalCount)
        ? normalizeEngagementCount(totalCount)
        : Math.max(0, current + delta);
    return {
      ...item,
      comments_count: updatedCount,
    };
  });
  return changed ? next : items;
}

export function dispatchShareRecorded(targetType: string, targetId: string, delta = 1) {
  if (typeof window === 'undefined' || !targetId) return;
  window.dispatchEvent(
    new CustomEvent<ShareRecordedDetail>(SHARE_RECORDED_EVENT, {
      detail: { targetType, targetId, delta },
    })
  );
}

export function subscribeShareRecorded(
  handler: (detail: ShareRecordedDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<ShareRecordedDetail>).detail;
    if (detail?.targetId) handler(detail);
  };
  window.addEventListener(SHARE_RECORDED_EVENT, listener);
  return () => window.removeEventListener(SHARE_RECORDED_EVENT, listener);
}

export function dispatchCommentRecorded(
  targetType: string,
  targetId: string,
  totalCount?: number,
  delta = 1
) {
  if (typeof window === 'undefined' || !targetId) return;
  window.dispatchEvent(
    new CustomEvent<CommentRecordedDetail>(COMMENT_RECORDED_EVENT, {
      detail: { targetType, targetId, totalCount, delta },
    })
  );
}

export function subscribeCommentRecorded(
  handler: (detail: CommentRecordedDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<CommentRecordedDetail>).detail;
    if (detail?.targetId) handler(detail);
  };
  window.addEventListener(COMMENT_RECORDED_EVENT, listener);
  return () => window.removeEventListener(COMMENT_RECORDED_EVENT, listener);
}

export async function recordContentShare(params: {
  targetType: string;
  targetId: string;
  destinationType: ShareDestination;
}): Promise<void> {
  const { targetType, targetId, destinationType } = params;
  if (!targetId || !targetType) return;

  dispatchShareRecorded(targetType, targetId, 1);

  let persistedInSupabase = false;
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { error } = await supabase.from('content_shares').insert({
        sharer_id: user.id,
        target_type: targetType,
        target_id: targetId,
        destination_type: destinationType,
      });
      if (!error) {
        persistedInSupabase = true;
      }
    }
  } catch {
    // Fallback to backend store below
  }

  if (!persistedInSupabase && typeof fetch === 'function') {
    try {
      await fetch('/api/shares/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType, targetId, destinationType }),
      });
    } catch {
      // Best-effort persistence when offline
    }
  }
}
