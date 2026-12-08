import { supabase } from '../../lib/supabaseClient';

export interface PlatformStatsSnapshot {
  ideas: number;
  projects: number;
  challenges: number;
  events: number;
  bookmarks: number;
}

export const statsService = {
  async get(): Promise<{ data: PlatformStatsSnapshot }> {
    const [postsCount, commsCount, eventsCount] = await Promise.all([
      supabase.from('posts').select('id', { count: 'exact', head: true }),
      supabase.from('communities').select('id', { count: 'exact', head: true }),
      supabase.from('events').select('id', { count: 'exact', head: true })
    ]);

    return {
      data: {
        ideas: postsCount.count || 0,
        projects: commsCount.count || 0,
        challenges: eventsCount.count || 0,
        events: eventsCount.count || 0,
        bookmarks: 0
      }
    };
  }
};
