import { supabase } from '../../lib/supabaseClient';
import { sanitizeTextInput } from '../security/inputGuards';

export const searchService = {
  async global(query: string): Promise<any> {
    const clean = sanitizeTextInput(query, 120);
    if (!clean) {
      return { data: { ideas: [], posts: [], profiles: [], projects: [], communities: [], events: [], reels: [] } };
    }

    const [postsRes, ideasRes, profsRes, commsRes, eventsRes, reelsRes] = await Promise.all([
      supabase.from('posts').select('*, post_media(*), communities(*)').or('status.eq.published,status.eq.approved,status.is.null').ilike('body', `%${clean}%`).limit(20),
      supabase.from('ideas').select('*, profiles(*)').or(`title.ilike.%${clean}%,description.ilike.%${clean}%`).limit(20),
      supabase.from('profiles').select('*').or(`display_name.ilike.%${clean}%,username.ilike.%${clean}%`).limit(20),
      supabase.from('communities').select('*').or(`name.ilike.%${clean}%,description.ilike.%${clean}%`).limit(20),
      supabase.from('events').select('*').or(`title.ilike.%${clean}%,description.ilike.%${clean}%`).limit(20),
      supabase.from('reels').select('*, profiles(*)').or('status.eq.published,status.eq.approved,status.is.null').ilike('caption', `%${clean}%`).limit(20)
    ]);

    const rawPosts = postsRes.data || [];
    let videoPostIdSet = new Set<string>();
    const rawPostIds = rawPosts.map((p: any) => p.id).filter(Boolean);
    if (rawPostIds.length > 0) {
      const { data: videoRows } = await supabase
        .from('videos')
        .select('post_id')
        .in('post_id', rawPostIds);
      videoPostIdSet = new Set(
        (videoRows || []).map((v: any) => String(v.post_id || '')).filter(Boolean)
      );
    }

    const posts = rawPosts
      .filter((p: any) => {
        if (videoPostIdSet.has(String(p.id))) return false;
        if (p.video_url) return false;
        if (Array.isArray(p.post_media) && p.post_media.some((m: any) => m.media_type === 'video')) {
          return false;
        }
        return true;
      })
      .map((p: any) => ({
        ...p,
        content: p.body,
        image_url: p.post_media?.[0]?.media_url || null
      }));

    const ideas = ideasRes.data || [];

    const profiles = (profsRes.data || []).map((p: any) => ({
      ...p,
      id: p.user_id,
      full_name: p.display_name || p.username || 'Membro'
    }));

    const communities = (commsRes.data || []).map((c: any) => ({
      ...c,
      image_url: c.avatar_url
    }));

    const events = eventsRes.data || [];
    const reels = reelsRes.data || [];

    return {
      data: {
        ideas,
        posts,
        profiles,
        projects: communities,
        communities,
        events,
        reels
      }
    };
  }
};
