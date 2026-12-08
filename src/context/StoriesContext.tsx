import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import { Story } from '../types';
import { d1Client } from '../lib/d1Client';
import { KonectaRealtimeService } from '../lib/realtime';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function isStoryWithin24Hours(story: Partial<Story> | null | undefined, nowMs: number = Date.now()): boolean {
  if (!story) return false;
  const createdMs = story.created_at ? new Date(story.created_at).getTime() : 0;
  if (!Number.isFinite(createdMs) || createdMs <= 0) return false;
  if (nowMs - createdMs > TWENTY_FOUR_HOURS_MS) return false;
  if (story.expires_at) {
    const expMs = new Date(story.expires_at).getTime();
    if (Number.isFinite(expMs) && expMs <= nowMs) return false;
  }
  return true;
}

export interface ActiveStoryViewerState {
  stories: Story[];
  index: number;
}

interface StoriesContextValue {
  stories: Story[];
  storiesByUser: Record<string, Story[]>;
  loading: boolean;
  hasActiveStory: (userId?: string | null) => boolean;
  getUserStories: (userId?: string | null) => Story[];
  refreshStories: () => Promise<void>;
  activeStoryViewer: ActiveStoryViewerState | null;
  setActiveStoryViewerIndex: (index: number) => void;
  openUserStories: (userId: string, initialStoryId?: string) => void;
  openStoryList: (storiesList: Story[], initialIndex?: number) => void;
  openStoryById: (storyId: string) => Promise<boolean>;
  closeStoryViewer: () => void;
}

const StoriesContext = createContext<StoriesContextValue | undefined>(undefined);

export const StoriesProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [rawStories, setRawStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [activeStoryViewer, setActiveStoryViewer] = useState<ActiveStoryViewerState | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const refreshStories = useCallback(async () => {
    setLoading(true);
    try {
      const res = await d1Client.stories.list(80);
      const list = res?.data?.data || res?.data || [];
      const nowMs = Date.now();
      setNowTick(nowMs);
      if (Array.isArray(list)) {
        setRawStories(list.filter((s: Story) => isStoryWithin24Hours(s, nowMs)));
      }
    } catch (err) {
      console.warn('Aviso ao atualizar stories globais:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStories();

    const unsubRealtime = KonectaRealtimeService.subscribe('stories', () => {
      void refreshStories();
    });

    const handleStoriesUpdated = () => {
      void refreshStories();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowTick(Date.now());
        void refreshStories();
      }
    };

    window.addEventListener('konecta-stories-updated', handleStoriesUpdated);
    document.addEventListener('visibilitychange', handleVisibility);

    // Re-evaluate 24h expiration every minute so expired stories vanish smoothly
    const expiryTimer = setInterval(() => {
      setNowTick(Date.now());
    }, 60000);

    return () => {
      unsubRealtime();
      window.removeEventListener('konecta-stories-updated', handleStoriesUpdated);
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(expiryTimer);
    };
  }, [refreshStories]);

  const stories = useMemo(() => {
    return rawStories.filter((s) => isStoryWithin24Hours(s, nowTick));
  }, [rawStories, nowTick]);

  const storiesByUser = useMemo(() => {
    const map: Record<string, Story[]> = {};
    for (const st of stories) {
      const uid = st.author_id || st.profiles?.user_id || st.profiles?.id;
      if (!uid) continue;
      if (!map[uid]) map[uid] = [];
      map[uid].push(st);
    }
    return map;
  }, [stories]);

  const getUserStories = useCallback(
    (userId?: string | null): Story[] => {
      if (!userId) return [];
      return storiesByUser[userId] || [];
    },
    [storiesByUser]
  );

  const hasActiveStory = useCallback(
    (userId?: string | null): boolean => {
      if (!userId) return false;
      const list = storiesByUser[userId];
      return Boolean(list && list.length > 0);
    },
    [storiesByUser]
  );

  const openStoryList = useCallback((storiesList: Story[], initialIndex = 0) => {
    if (!storiesList || storiesList.length === 0) return;
    window.dispatchEvent(new CustomEvent('konecta-silence-all-audio'));
    const safeIdx = Math.max(0, Math.min(storiesList.length - 1, initialIndex));
    setActiveStoryViewer({ stories: storiesList, index: safeIdx });
  }, []);

  const openUserStories = useCallback(
    (userId: string, initialStoryId?: string) => {
      const list = storiesByUser[userId];
      if (!list || list.length === 0) return;
      let idx = 0;
      if (initialStoryId) {
        const found = list.findIndex((s) => s.id === initialStoryId);
        if (found >= 0) idx = found;
      }
      openStoryList(list, idx);
    },
    [storiesByUser, openStoryList]
  );

  const openStoryById = useCallback(
    async (storyId: string): Promise<boolean> => {
      if (!storyId) return false;
      const existing = stories.find((s) => s.id === storyId);
      if (existing) {
        const authorList = storiesByUser[existing.author_id] || [existing];
        const idx = Math.max(0, authorList.findIndex((s) => s.id === storyId));
        openStoryList(authorList, idx);
        return true;
      }
      try {
        const res = await d1Client.stories.getById(storyId);
        const fetched = res?.data as Story | null;
        if (fetched && isStoryWithin24Hours(fetched)) {
          setRawStories((prev) => (prev.some((s) => s.id === fetched.id) ? prev : [fetched, ...prev]));
          openStoryList([fetched], 0);
          return true;
        }
      } catch {}
      return false;
    },
    [stories, storiesByUser, openStoryList]
  );

  const setActiveStoryViewerIndex = useCallback((index: number) => {
    setActiveStoryViewer((prev) => {
      if (!prev || prev.stories.length === 0) return null;
      const safeIdx = Math.max(0, Math.min(prev.stories.length - 1, index));
      return { ...prev, index: safeIdx };
    });
  }, []);

  const closeStoryViewer = useCallback(() => {
    setActiveStoryViewer(null);
  }, []);

  return (
    <StoriesContext.Provider
      value={{
        stories,
        storiesByUser,
        loading,
        hasActiveStory,
        getUserStories,
        refreshStories,
        activeStoryViewer,
        setActiveStoryViewerIndex,
        openUserStories,
        openStoryList,
        openStoryById,
        closeStoryViewer
      }}
    >
      {children}
    </StoriesContext.Provider>
  );
};

export function useStories() {
  const ctx = useContext(StoriesContext);
  if (!ctx) {
    throw new Error('useStories must be used within a StoriesProvider');
  }
  return ctx;
}
