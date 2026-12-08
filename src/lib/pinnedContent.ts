import { useEffect, useState } from 'react';
import { d1Client } from './d1Client';
import { KonectaRealtimeService } from './realtime';

export interface PinnedFooterItem {
  id: string;
  content_type?: string;
  content_id?: string | null;
  title: string;
  summary?: string;
  tag?: string;
  route?: string | null;
  link_url?: string | null;
  pinned_by?: string | null;
  is_active?: boolean;
  priority?: number;
  starts_at?: string | null;
  expires_at?: string | null;
  created_at?: string;
  updated_at?: string;
  author_name?: string;
  image_url?: string | null;
  thumbnail_url?: string | null;
  video_url?: string | null;
  media_type?: 'reel' | 'video' | 'image' | 'none';
  media_items?: Array<{ url: string; media_type: string }>;
  music_track_id?: string | null;
  music_track?: any;
  audio_url?: string | null;
  music_start_ms?: number | null;
  music_end_ms?: number | null;
  music_volume?: number | null;
  organization_id?: string | null;
}

export function buildContentLinkUrl(targetType: string, targetId: string): string {
  const cleanId = String(targetId || '').trim();
  switch (targetType) {
    case 'idea':
      return `/i/${cleanId}`;
    case 'community':
      return `/c/${cleanId}`;
    case 'book':
      return `/l/${cleanId}`;
    case 'video':
      return `/v/${cleanId}`;
    case 'organization':
      return `/organizations/${encodeURIComponent(cleanId)}`;
    case 'organization_post':
      return `/op/${cleanId}`;
    case 'user':
    case 'profile':
    case 'writer':
      return `/u/${cleanId}`;
    default:
      return `/p/${cleanId}`;
  }
}

export function normalizeInternalLinkUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  let trimmed = url.trim();
  if (!trimmed) return '';
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      trimmed = parsed.pathname || '/';
    }
  } catch {
    // Keep original trimmed string if URL constructor rejects it
  }
  const normalized = trimmed.replace(/\/+$/, '');
  return normalized || '/';
}

export function isPinnedItemActive(item: PinnedFooterItem | null | undefined, nowMs = Date.now()): boolean {
  if (!item || item.is_active === false) return false;
  if (item.starts_at) {
    const startTs = Date.parse(item.starts_at);
    if (!Number.isNaN(startTs) && startTs > nowMs) return false;
  }
  if (item.expires_at) {
    const exp = Date.parse(item.expires_at);
    if (!Number.isNaN(exp) && exp <= nowMs) return false;
  }
  return true;
}

export function findPinnedItemForContent(
  items: PinnedFooterItem[],
  targetType: string,
  targetId: string,
  nowMs = Date.now()
): PinnedFooterItem | null {
  if (!Array.isArray(items) || !targetId) return null;
  const expected = normalizeInternalLinkUrl(buildContentLinkUrl(targetType, targetId));
  for (const item of items) {
    if (!isPinnedItemActive(item, nowMs)) continue;
    if (item.content_id && item.content_id === targetId && (!item.content_type || item.content_type === targetType)) {
      return item;
    }
    const itemUrl = normalizeInternalLinkUrl(item.route || item.link_url);
    if (itemUrl && itemUrl === expected) {
      return item;
    }
  }
  return null;
}

export function deduplicatePinnedItems(items: PinnedFooterItem[]): PinnedFooterItem[] {
  if (!Array.isArray(items)) return [];
  const seenKeys = new Set<string>();
  const sorted = [...items].sort((a, b) => {
    const prioDiff = (Number(b.priority) || 0) - (Number(a.priority) || 0);
    if (prioDiff !== 0) return prioDiff;
    const tA = Date.parse(a.updated_at || a.created_at || '') || 0;
    const tB = Date.parse(b.updated_at || b.created_at || '') || 0;
    return tB - tA;
  });

  const result: PinnedFooterItem[] = [];
  for (const item of sorted) {
    const normalizedRoute = normalizeInternalLinkUrl(item.route || item.link_url);
    if (
      item.content_type === 'reel' ||
      item.media_type === 'reel' ||
      normalizedRoute.startsWith('/r/')
    ) {
      continue;
    }
    const key = item.content_id
      ? `${item.content_type || 'post'}:${item.content_id}`
      : normalizedRoute;
    if (key && (Boolean(item.content_id) || /^\/(p|i|c|l|u|op|v|organizations)\//.test(key))) {
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
    }
    result.push(item);
  }
  return result;
}

let cachedItems: PinnedFooterItem[] | null = null;
let inFlightPromise: Promise<PinnedFooterItem[]> | null = null;
const subscribers = new Set<(items: PinnedFooterItem[]) => void>();
let realtimeSubscribed = false;

function notifySubscribers(items: PinnedFooterItem[]) {
  subscribers.forEach((cb) => {
    try {
      cb(items);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getCachedPinnedItems(): PinnedFooterItem[] {
  return cachedItems || [];
}

export async function refreshPinnedItems(force = false): Promise<PinnedFooterItem[]> {
  if (!force && cachedItems !== null) {
    return cachedItems;
  }
  if (inFlightPromise && !force) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    try {
      const res = await d1Client.platformNews.list(true);
      const next = deduplicatePinnedItems(Array.isArray(res?.items) ? res.items : []);
      cachedItems = next;
      notifySubscribers(next);
      return next;
    } catch {
      return cachedItems || [];
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

export function invalidatePinnedCache(optimisticItems?: PinnedFooterItem[]) {
  if (optimisticItems) {
    cachedItems = deduplicatePinnedItems(optimisticItems);
    notifySubscribers(cachedItems);
  } else {
    cachedItems = null;
  }
  void refreshPinnedItems(true);
}

if (typeof window !== 'undefined') {
  window.addEventListener('konecta-news-updated', () => {
    void refreshPinnedItems(true);
  });
}

export function usePinnedFooterItems(): PinnedFooterItem[] {
  const [items, setItems] = useState<PinnedFooterItem[]>(() => getCachedPinnedItems());

  useEffect(() => {
    let active = true;
    const listener = (nextItems: PinnedFooterItem[]) => {
      if (active) setItems(nextItems);
    };
    subscribers.add(listener);

    if (!realtimeSubscribed && typeof window !== 'undefined') {
      realtimeSubscribed = true;
      KonectaRealtimeService.subscribe('platform_pins', () => {
        void refreshPinnedItems(true);
      });
    }

    if (cachedItems === null) {
      void refreshPinnedItems(true);
    } else {
      setItems(cachedItems);
    }

    return () => {
      active = false;
      subscribers.delete(listener);
    };
  }, []);

  return items;
}

export function usePinnedFooterStatus(targetType: string, targetId: string) {
  const items = usePinnedFooterItems();
  const pinnedItem = findPinnedItemForContent(items, targetType, targetId);
  return {
    isPinned: Boolean(pinnedItem),
    pinnedItem,
    linkUrl: buildContentLinkUrl(targetType, targetId),
  };
}

