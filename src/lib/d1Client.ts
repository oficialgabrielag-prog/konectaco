import { supabase } from './supabaseClient';
import { KonectaRealtimeService } from './realtime';
import { moderateContent } from './moderation';
import { cldVideoFrames, cldVideoPoster } from './cloudinary';
import { isAllowedKonectaMediaUrl, isR2MediaUrl, resolvePublicMediaUrl } from './mediaStorage';
import { statsService } from '../domains/analytics/statsService';
import { blocksService } from '../domains/security/blocksService';
import { reportsService } from '../domains/moderation/reportsService';
import { notificationsService } from '../domains/notifications/notificationsService';
import { settingsService } from '../domains/security/settingsService';
import { searchService } from '../domains/search/searchService';
import { aggregateShareCounts } from './engagement';
import {
  aggregateDailyEngagement,
  DailyEngagementSummary,
  EngagementWindowDays,
  getWindowStartIso,
  normalizeEngagementWindowDays,
} from '../domains/admin/engagementMetrics';
import { videoStudioRepository } from '../domains/videoStudio/studioRepository';
import { DEFAULT_PUBLIC_APP_URL, setResolvedPublicAppUrl } from './share';

// Initialize Realtime subscriptions in browser environments
if (typeof window !== 'undefined') {
  KonectaRealtimeService.init();
}

function wrapArray(arr: any[]) {
  const result: any = arr;
  result.data = arr;
  return result;
}

function wrapObject(obj: any) {
  if (!obj) return obj;
  const result: any = { ...obj };
  result.data = obj;
  return result;
}

/**
 * Performs fetch against optional /api/* Express endpoints while safely detecting
 * static SPA HTML rewrites (e.g. Netlify 200 text/html) so callers never crash
 * on resp.json() and can fall back cleanly to Supabase / Edge Functions.
 */
async function tryApiJson(
  url: string,
  options?: RequestInit
): Promise<{
  available: boolean;
  ok: boolean;
  status: number;
  json: any;
}> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return { available: false, ok: false, status: 0, json: null };
  }
  try {
    const resp = await fetch(url, options);
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return { available: false, ok: false, status: resp.status, json: null };
    }
    const json = await resp.json().catch(() => null);
    if (!json || typeof json !== 'object') {
      return { available: false, ok: false, status: resp.status, json: null };
    }
    return { available: true, ok: resp.ok, status: resp.status, json };
  } catch {
    return { available: false, ok: false, status: 0, json: null };
  }
}

function normalizeClientContentType(raw?: string | null): string {
  const clean = String(raw || '').trim().toLowerCase();
  switch (clean) {
    case 'post':
    case 'posts':
      return 'post';
    case 'reel':
    case 'reels':
      return 'reel';
    case 'idea':
    case 'ideas':
      return 'idea';
    case 'community':
    case 'communities':
      return 'community';
    case 'book':
    case 'books':
    case 'author_book':
    case 'author_books':
      return 'book';
    case 'organization':
    case 'organizations':
    case 'org':
      return 'organization';
    case 'organization_post':
    case 'organization_posts':
    case 'org_post':
      return 'organization_post';
    case 'event':
    case 'events':
      return 'event';
    case 'comment':
    case 'comments':
    case 'post_comment':
    case 'post_comments':
      return 'comment';
    case 'user':
    case 'users':
    case 'profile':
    case 'profiles':
      return 'profile';
    default:
      return clean || 'post';
  }
}

function isVideoTargetUrl(url?: string | null, mediaType?: string | null): boolean {
  if (mediaType === 'video' || mediaType === 'reel') return true;
  if (!url || typeof url !== 'string') return false;
  return (
    url.includes('/video/upload/') ||
    /\/api\/storage\/r2\/media\/konecta\/(?:reels?|studio_clips?)\//i.test(url) ||
    /\.(mp4|webm|mov|m4v|mkv|3gp|3g2)(\?|$)/i.test(url)
  );
}

function parseClientContentRefFromRoute(route?: string | null): {
  content_type: string;
  content_id: string | null;
} {
  const clean = String(route || '').trim();
  if (!clean) return { content_type: 'platform', content_id: null };
  let pathname = clean;
  try {
    if (/^https?:\/\//i.test(clean)) {
      pathname = new URL(clean).pathname || '/';
    }
  } catch {}
  const match = pathname.match(/^\/(p|r|i|c|l|u|op)\/([^/?#]+)/i);
  if (match) {
    const prefix = match[1].toLowerCase();
    const id = decodeURIComponent(match[2]);
    const prefixMap: Record<string, string> = {
      p: 'post',
      r: 'reel',
      i: 'idea',
      c: 'community',
      l: 'book',
      u: 'profile',
      op: 'organization_post',
    };
    return {
      content_type: prefixMap[prefix] || 'post',
      content_id: id,
    };
  }
  return { content_type: 'platform', content_id: null };
}

async function hydrateClientContentTargets(
  refs: Array<{ content_type?: string | null; content_id?: string | null }>
): Promise<Record<string, any>> {
  const postIds = new Set<string>();
  const reelIds = new Set<string>();
  const ideaIds = new Set<string>();
  const communityRefs = new Set<string>();
  const bookIds = new Set<string>();
  const orgIds = new Set<string>();
  const orgPostIds = new Set<string>();
  const profileIds = new Set<string>();
  const eventIds = new Set<string>();
  const commentIds = new Set<string>();

  for (const ref of refs) {
    const cid = typeof ref?.content_id === 'string' ? ref.content_id.trim() : '';
    if (!cid) continue;
    const ctype = normalizeClientContentType(ref.content_type);
    if (ctype === 'post') postIds.add(cid);
    else if (ctype === 'reel') reelIds.add(cid);
    else if (ctype === 'idea') ideaIds.add(cid);
    else if (ctype === 'community') communityRefs.add(cid);
    else if (ctype === 'book') bookIds.add(cid);
    else if (ctype === 'organization') orgIds.add(cid);
    else if (ctype === 'organization_post') orgPostIds.add(cid);
    else if (ctype === 'profile') profileIds.add(cid);
    else if (ctype === 'event') eventIds.add(cid);
    else if (ctype === 'comment') commentIds.add(cid);
  }

  const isUuidLike = (val: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
  const commUuids = Array.from(communityRefs).filter(isUuidLike);
  const commSlugs = Array.from(communityRefs).filter((v) => !isUuidLike(v));

  const [
    postsRes,
    postMediaRes,
    reelsRes,
    ideasRes,
    commsRes,
    commsSlugRes,
    booksRes,
    orgsRes,
    orgPostsRes,
    profsRes,
    eventsRes,
    commentsRes,
  ] = await Promise.allSettled([
    postIds.size
      ? supabase.from('posts').select('id, body, image_url, video_url, author_id, status, shared_from_type, shared_from_id, music_track_id, audio_url, music_start_ms, music_end_ms, music_volume, created_at').in('id', Array.from(postIds))
      : Promise.resolve({ data: [] }),
    postIds.size
      ? supabase.from('post_media').select('post_id, media_url, media_type, position').in('post_id', Array.from(postIds)).order('position', { ascending: true })
      : Promise.resolve({ data: [] }),
    reelIds.size
      ? supabase.from('reels').select('id, caption, video_url, thumbnail_url, cloudinary_public_id, format, bytes, duration_seconds, author_id, status, created_at').in('id', Array.from(reelIds))
      : Promise.resolve({ data: [] }),
    ideaIds.size
      ? supabase.from('ideas').select('id, title, description, image_url, cover_url, author_id, status, created_at').in('id', Array.from(ideaIds))
      : Promise.resolve({ data: [] }),
    commUuids.length
      ? supabase.from('communities').select('id, slug, name, description, avatar_url, cover_url, created_at').in('id', commUuids)
      : Promise.resolve({ data: [] }),
    commSlugs.length
      ? supabase.from('communities').select('id, slug, name, description, avatar_url, cover_url, created_at').in('slug', commSlugs)
      : Promise.resolve({ data: [] }),
    bookIds.size
      ? supabase.from('author_books').select('id, title, description, cover_url, author_id, created_at').in('id', Array.from(bookIds))
      : Promise.resolve({ data: [] }),
    orgIds.size
      ? supabase.from('organizations').select('id, name, description, logo_url, cover_url, owner_id').in('id', Array.from(orgIds))
      : Promise.resolve({ data: [] }),
    orgPostIds.size
      ? supabase.from('organization_posts').select('id, organization_id, author_id, title, content, media, status, post_type, created_at').in('id', Array.from(orgPostIds))
      : Promise.resolve({ data: [] }),
    profileIds.size
      ? supabase.from('profiles').select('user_id, display_name, username, avatar_url, cover_url').in('user_id', Array.from(profileIds))
      : Promise.resolve({ data: [] }),
    eventIds.size
      ? supabase.from('events').select('id, title, cover_photo_url, image_url, created_at').in('id', Array.from(eventIds))
      : Promise.resolve({ data: [] }),
    commentIds.size
      ? supabase.from('post_comments').select('id, post_id, body, author_id, status, created_at').in('id', Array.from(commentIds))
      : Promise.resolve({ data: [] }),
  ]);

  const result: Record<string, any> = {};
  const mediaByPost: Record<string, Array<{ url: string; media_type: string }>> = {};

  if (postMediaRes.status === 'fulfilled') {
    for (const m of postMediaRes.value?.data || []) {
      if (!m?.post_id || !m?.media_url) continue;
      if (!mediaByPost[m.post_id]) mediaByPost[m.post_id] = [];
      const resolvedUrl = resolvePublicMediaUrl(m.media_url) || m.media_url;
      mediaByPost[m.post_id].push({
        url: resolvedUrl,
        media_type: m.media_type || (isVideoTargetUrl(resolvedUrl) ? 'video' : 'image'),
      });
    }
  }

  const postsData = postsRes.status === 'fulfilled' ? postsRes.value?.data || [] : [];
  const postTrackIds = Array.from(new Set(postsData.map((p: any) => p.music_track_id).filter(Boolean)));
  const clientTracksMap: Record<string, any> = {};
  if (postTrackIds.length > 0) {
    try {
      const { data: tracksData } = await supabase
        .from('music_tracks')
        .select('id, title, artist, album, audio_url, cover_url, duration_ms')
        .in('id', postTrackIds);
      for (const tr of tracksData || []) {
        if (tr?.id) clientTracksMap[tr.id] = tr;
      }
    } catch {}
  }

  for (const p of postsData) {
    const items = mediaByPost[p.id] || [];
    const first = items[0] || null;
    const firstIsVideo = first ? isVideoTargetUrl(first.url, first.media_type) : false;
    const directImg = resolvePublicMediaUrl((p as any).image_url) || (p as any).image_url || null;
    const directVid = resolvePublicMediaUrl((p as any).video_url) || (p as any).video_url || null;
    const firstImg = items.find((it) => !isVideoTargetUrl(it.url, it.media_type))?.url || directImg || null;
    const firstVid = items.find((it) => isVideoTargetUrl(it.url, it.media_type))?.url || directVid || null;
    const primaryUrl = firstVid || firstImg || '';
    const resolvedTrack = p.music_track_id ? clientTracksMap[p.music_track_id] || null : null;
    result[`post:${p.id}`] = {
      id: p.id,
      content_type: 'post',
      body: p.body || null,
      author_id: p.author_id || null,
      status: p.status || null,
      created_at: p.created_at || null,
      image_url: firstImg,
      thumbnail_url: firstImg || (firstVid ? cldVideoPoster(firstVid) : null),
      video_url: firstVid,
      media_type: firstIsVideo ? 'video' : firstImg ? 'image' : 'none',
      media_items: items,
      music_track_id: p.music_track_id || null,
      music_track: resolvedTrack,
      audio_url: p.audio_url || resolvedTrack?.audio_url || null,
      music_start_ms: p.music_start_ms ?? null,
      music_end_ms: p.music_end_ms ?? null,
      music_volume: p.music_volume ?? null,
      storage_provider: primaryUrl ? (isR2MediaUrl(primaryUrl) ? 'r2' : 'cloudinary') : null,
      upload_incomplete: false,
    };
  }

  if (reelsRes.status === 'fulfilled') {
    for (const r of (reelsRes.value?.data || []) as any[]) {
      const safeThumb = r.thumbnail_url && !isVideoTargetUrl(r.thumbnail_url) ? r.thumbnail_url : null;
      const poster = safeThumb || cldVideoPoster(r.video_url) || null;
      const videoUrl = typeof r.video_url === 'string' ? r.video_url.trim() : '';
      result[`reel:${r.id}`] = {
        id: r.id,
        content_type: 'reel',
        caption: r.caption || null,
        author_id: r.author_id || null,
        status: r.status || null,
        created_at: r.created_at || null,
        image_url: poster,
        thumbnail_url: poster,
        video_url: videoUrl || null,
        media_type: videoUrl ? 'reel' : poster ? 'image' : 'none',
        media_items: videoUrl ? [{ url: videoUrl, media_type: 'reel' }] : [],
        storage_provider: videoUrl ? (isR2MediaUrl(videoUrl) ? 'r2' : 'cloudinary') : null,
        storage_key: r.cloudinary_public_id || null,
        format: r.format || null,
        bytes: typeof r.bytes === 'number' ? r.bytes : null,
        upload_incomplete: !videoUrl,
      };
    }
  }

  if (ideasRes.status === 'fulfilled') {
    for (const i of ideasRes.value?.data || []) {
      const img = resolvePublicMediaUrl(i.image_url || i.cover_url || null);
      result[`idea:${i.id}`] = {
        id: i.id,
        content_type: 'idea',
        title: i.title || null,
        description: i.description || null,
        author_id: i.author_id || null,
        status: i.status || null,
        created_at: i.created_at || null,
        image_url: img,
        thumbnail_url: img,
        video_url: null,
        media_type: img ? 'image' : 'none',
        media_items: img ? [{ url: img, media_type: 'image' }] : [],
      };
    }
  }

  const allCommunities = [
    ...(commsRes.status === 'fulfilled' ? commsRes.value?.data || [] : []),
    ...(commsSlugRes.status === 'fulfilled' ? commsSlugRes.value?.data || [] : []),
  ];
  for (const c of allCommunities) {
    const img = resolvePublicMediaUrl(c.cover_url || c.avatar_url || null);
    const thumb = resolvePublicMediaUrl(c.avatar_url) || img;
    const entry = {
      id: c.id,
      content_type: 'community',
      title: c.name || null,
      description: c.description || null,
      created_at: c.created_at || null,
      image_url: img,
      thumbnail_url: thumb,
      video_url: null,
      media_type: img ? 'image' : 'none',
      media_items: img ? [{ url: img, media_type: 'image' }] : [],
    };
    result[`community:${c.id}`] = entry;
    if (c.slug) {
      result[`community:${c.slug}`] = entry;
    }
  }

  if (booksRes.status === 'fulfilled') {
    for (const b of booksRes.value?.data || []) {
      const img = resolvePublicMediaUrl(b.cover_url || null);
      result[`book:${b.id}`] = {
        id: b.id,
        content_type: 'book',
        title: b.title || null,
        description: b.description || null,
        author_id: b.author_id || null,
        created_at: b.created_at || null,
        image_url: img,
        thumbnail_url: img,
        video_url: null,
        media_type: img ? 'image' : 'none',
        media_items: img ? [{ url: img, media_type: 'image' }] : [],
      };
    }
  }

  if (orgsRes.status === 'fulfilled') {
    for (const o of orgsRes.value?.data || []) {
      const img = o.cover_url || o.logo_url || null;
      result[`organization:${o.id}`] = {
        id: o.id,
        content_type: 'organization',
        title: o.name || null,
        description: o.description || null,
        author_id: o.owner_id || null,
        image_url: img,
        thumbnail_url: o.logo_url || img,
        video_url: null,
        media_type: img ? 'image' : 'none',
        media_items: img ? [{ url: img, media_type: 'image' }] : [],
      };
    }
  }

  if (orgPostsRes.status === 'fulfilled') {
    const orgPostsList = orgPostsRes.value?.data || [];
    const parentOrgIds = Array.from(new Set(orgPostsList.map((op: any) => op.organization_id).filter(Boolean)));
    const parentOrgsMap: Record<string, any> = {};
    if (parentOrgIds.length > 0) {
      try {
        const { data: pOrgs } = await supabase
          .from('organizations')
          .select('id, name, slug, logo_url, cover_url')
          .in('id', parentOrgIds);
        for (const o of pOrgs || []) {
          if (o?.id) parentOrgsMap[o.id] = o;
        }
      } catch {}
    }

    for (const op of orgPostsList as any[]) {
      const firstMedia = Array.isArray(op.media) && op.media.length > 0 ? resolvePublicMediaUrl(op.media[0]?.url) || op.media[0]?.url : null;
      const parentOrg = op.organization_id ? parentOrgsMap[op.organization_id] || null : null;
      const isVid = firstMedia ? isVideoTargetUrl(firstMedia) : false;
      const resolvedImg = !isVid ? firstMedia || parentOrg?.logo_url || null : parentOrg?.logo_url || null;
      const resolvedVid = isVid ? firstMedia : null;
      result[`organization_post:${op.id}`] = {
        id: op.id,
        content_type: 'organization_post',
        title: op.title || parentOrg?.name || 'Comunicado de Organização',
        body: op.content || op.body || null,
        author_id: op.author_id || null,
        status: op.status || null,
        created_at: op.created_at || null,
        organization_id: op.organization_id || null,
        organization_name: parentOrg?.name || null,
        organization_slug: parentOrg?.slug || null,
        image_url: resolvedImg,
        thumbnail_url: resolvedImg || parentOrg?.logo_url || null,
        video_url: resolvedVid,
        media_type: resolvedVid ? 'video' : resolvedImg ? 'image' : 'none',
        media_items: firstMedia ? [{ url: firstMedia, media_type: isVid ? 'video' : 'image' }] : [],
      };
    }
  }

  if (profsRes.status === 'fulfilled') {
    for (const p of profsRes.value?.data || []) {
      const img = p.avatar_url || p.cover_url || null;
      result[`profile:${p.user_id}`] = {
        id: p.user_id,
        content_type: 'profile',
        title: p.display_name || p.username || null,
        author_id: p.user_id,
        image_url: img,
        thumbnail_url: p.avatar_url || img,
        video_url: null,
        media_type: img ? 'image' : 'none',
        media_items: img ? [{ url: img, media_type: 'image' }] : [],
      };
    }
  }

  if (eventsRes.status === 'fulfilled') {
    for (const ev of eventsRes.value?.data || []) {
      const img = ev.cover_photo_url || ev.image_url || null;
      result[`event:${ev.id}`] = {
        id: ev.id,
        content_type: 'event',
        title: ev.title || null,
        created_at: ev.created_at || null,
        image_url: img,
        thumbnail_url: img,
        video_url: null,
        media_type: img ? 'image' : 'none',
        media_items: img ? [{ url: img, media_type: 'image' }] : [],
      };
    }
  }

  if (commentsRes.status === 'fulfilled') {
    for (const cm of commentsRes.value?.data || []) {
      result[`comment:${cm.id}`] = {
        id: cm.id,
        content_type: 'comment',
        body: cm.body || null,
        author_id: cm.author_id || null,
        status: cm.status || null,
        created_at: cm.created_at || null,
        image_url: null,
        thumbnail_url: null,
        video_url: null,
        media_type: 'none',
        media_items: [],
      };
    }
  }

  return result;
}

export const d1Client: any = {
  moderation: {
    async analyze(data: { text?: string; image_urls?: string[]; video_frame_urls?: string[]; content_type: string; content_id?: string }): Promise<any> {
      const res = await moderateContent({
        contentType: data.content_type,
        text: data.text,
        imageUrls: data.image_urls,
        videoFrameUrls: data.video_frame_urls
      });
      return { data: res, error: null };
    }
  },
  auth: {
    async register(data: { email: string; password: string; full_name?: string; username?: string; province?: string; municipality?: string; language?: string; captchaToken?: string }): Promise<any> {
      const cleanEmail = data.email.trim().toLowerCase();
      const displayName = data.full_name?.trim() || cleanEmail.split('@')[0];
      const preferredLanguage = data.language === 'en' ? 'en' : 'pt';
      try {
        localStorage.setItem('konecta_language', preferredLanguage);
      } catch {}

      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: cleanEmail,
        password: data.password,
        options: {
          captchaToken: data.captchaToken,
          data: {
            full_name: displayName,
            username: data.username ? data.username.trim().replace(/^@+/, '') : undefined,
            province: data.province || 'Luanda',
            municipality: data.municipality || '',
            language: preferredLanguage
          }
        }
      });

      if (authError || !authData.user) {
        return { data: null, error: authError };
      }

      const user = authData.user;
      const rawUsername = (data.username || displayName).trim().replace(/^@+/, '');
      const username = rawUsername
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9_]/g, '') || `user_${user.id.slice(0, 6)}`;

      // Ensure profile exists in `profiles` table (using user_id, NOT id)
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      let profile = existingProfile;
      if (!profile) {
        const { data: createdProfile } = await supabase
          .from('profiles')
          .insert({
            user_id: user.id,
            username,
            display_name: displayName,
            bio: 'Membro da comunidade Konecta Angola',
            province: data.province || 'Luanda',
            municipality: data.municipality || '',
            avatar_url: null,
            cover_url: null,
            visibility: 'public',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          })
          .select()
          .maybeSingle();

        profile = createdProfile || {
          user_id: user.id,
          username,
          display_name: displayName,
          bio: 'Membro da comunidade Konecta Angola',
          province: data.province || 'Luanda',
          municipality: data.municipality || '',
          avatar_url: null,
          cover_url: null,
          visibility: 'public'
        };
      }

      const formattedProfile = {
        ...profile,
        id: profile.user_id,
        full_name: profile.display_name,
        province: profile.province || data.province || 'Luanda',
        municipality: profile.municipality || data.municipality || '',
        language: preferredLanguage
      };

      const userObj = {
        ...user,
        role: 'member',
        user_metadata: {
          ...user.user_metadata,
          ...formattedProfile
        }
      };

      return {
        data: {
          user: userObj,
          profile: formattedProfile,
          session: authData.session
        },
        error: null
      };
    },

    async login(credentials: { email: string; password: string; captchaToken?: string }): Promise<any> {
      const cleanEmail = credentials.email.trim().toLowerCase();
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: credentials.password,
        options: { captchaToken: credentials.captchaToken }
      });

      if (authError || !authData.user) {
        return { data: null, error: authError };
      }

      const user = authData.user;

      // Check or create profile (satisfies: 1 user in auth, 0 in profiles -> create without duplicates)
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      let profile = existingProfile;
      if (!profile) {
        const displayName = user.user_metadata?.full_name || cleanEmail.split('@')[0] || 'Inovador Konecta';
        const username = displayName
          .toLowerCase()
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9_]/g, '') || `user_${user.id.slice(0, 6)}`;

        const { data: createdProfile } = await supabase
          .from('profiles')
          .insert({
            user_id: user.id,
            username,
            display_name: displayName,
            bio: 'Membro da comunidade Konecta Angola',
            avatar_url: user.user_metadata?.avatar_url || null,
            cover_url: null,
            visibility: 'public',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          })
          .select()
          .maybeSingle();

        profile = createdProfile || {
          user_id: user.id,
          username,
          display_name: displayName,
          avatar_url: user.user_metadata?.avatar_url || null
        };
      }

      const formattedProfile = {
        ...profile,
        id: profile.user_id,
        full_name: profile.display_name,
        province: profile.province || user.user_metadata?.province || 'Luanda',
        municipality: profile.municipality || user.user_metadata?.municipality || ''
      };

      const userObj = {
        ...user,
        role: 'member',
        province: formattedProfile.province,
        municipality: formattedProfile.municipality,
        user_metadata: {
          ...user.user_metadata,
          ...formattedProfile
        }
      };

      return {
        data: {
          user: userObj,
          profile: formattedProfile,
          session: authData.session
        },
        error: null
      };
    },

    async me(): Promise<any> {
      const { data: { user }, error: userErr } = await supabase.auth.getUser();
      if (userErr || !user) return { data: null, error: null };

      // Query profiles by user_id
      let { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!profile) {
        const displayName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Inovador Konecta';
        const username = displayName
          .toLowerCase()
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9_]/g, '') || `user_${user.id.slice(0, 6)}`;

        const { data: created } = await supabase
          .from('profiles')
          .insert({
            user_id: user.id,
            username,
            display_name: displayName,
            bio: 'Membro da comunidade Konecta Angola',
            province: user.user_metadata?.province || 'Luanda',
            municipality: user.user_metadata?.municipality || '',
            avatar_url: user.user_metadata?.avatar_url || null,
            cover_url: null,
            visibility: 'public',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          })
          .select()
          .maybeSingle();

        profile = created || {
          user_id: user.id,
          username,
          display_name: displayName,
          province: user.user_metadata?.province || 'Luanda',
          municipality: user.user_metadata?.municipality || ''
        };
      }

      const formattedProfile = {
        ...profile,
        id: profile.user_id,
        full_name: profile.display_name,
        province: profile.province || user.user_metadata?.province || 'Luanda',
        municipality: profile.municipality || user.user_metadata?.municipality || ''
      };

      const userObj = {
        ...user,
        role: 'member',
        province: formattedProfile.province,
        municipality: formattedProfile.municipality,
        user_metadata: {
          ...user.user_metadata,
          ...formattedProfile
        }
      };

      return {
        data: {
          user: userObj,
          profile: formattedProfile
        },
        error: null
      };
    },

    async logout(): Promise<any> {
      await supabase.auth.signOut();
    }
  },

  profiles: {
    async get(userId: string): Promise<any> {
      const cleanKey = String(userId || '').trim();
      if (!cleanKey) return { data: null, error: null };

      let { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', cleanKey)
        .maybeSingle();

      if (!data) {
        const byUsername = await supabase
          .from('profiles')
          .select('*')
          .ilike('username', cleanKey)
          .maybeSingle();
        if (byUsername.data) {
          data = byUsername.data;
          error = byUsername.error;
        }
      }

      if (data) {
        const formatted = { 
          ...data, 
          id: data.user_id, 
          full_name: data.display_name || data.full_name || data.username,
          province: data.province || 'Luanda',
          municipality: data.municipality || ''
        };
        return { data: wrapObject(formatted), error: null };
      }
      return { data: null, error };
    },

    async update(userId: string, data: any): Promise<any> {
      const textToModerate = [data.display_name || data.full_name, data.username, data.bio]
        .filter(Boolean)
        .join(' ');

      if (textToModerate.trim()) {
        const mod = await moderateContent({
          contentType: 'profile',
          text: textToModerate.trim()
        });

        if (mod.decision === 'block' || (mod.decision === 'review' && !mod.unavailable)) {
          return { success: false, error: { message: mod.message || 'Perfil não permitido por motivos de segurança.' } };
        }
      }

      const payload: any = { updated_at: new Date().toISOString() };
      if (data.full_name) payload.display_name = data.full_name;
      if (data.display_name) payload.display_name = data.display_name;
      if (data.bio !== undefined) payload.bio = data.bio;
      if (data.avatar_url !== undefined) payload.avatar_url = data.avatar_url;
      if (data.cover_url !== undefined) payload.cover_url = data.cover_url;
      if (data.visibility !== undefined) payload.visibility = data.visibility;
      if (data.username !== undefined) payload.username = data.username;
      if (data.province !== undefined) payload.province = data.province;
      if (data.municipality !== undefined) payload.municipality = data.municipality;

      const { data: updated, error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('user_id', userId)
        .select()
        .maybeSingle();

      const formatted = updated ? { 
        ...updated, 
        id: updated.user_id, 
        full_name: updated.display_name,
        province: updated.province || 'Luanda',
        municipality: updated.municipality || ''
      } : null;
      return {
        data: wrapObject(formatted),
        error
      };
    },

    async getFollowers(userId: string): Promise<any> {
      const { data: followRows, error: fErr } = await supabase
        .from('follows')
        .select('follower_id, created_at')
        .eq('following_id', userId);

      if (fErr) {
        console.warn('Erro ao carregar seguidores:', fErr);
      }

      const followerIds = Array.from(new Set((followRows || []).map(f => f.follower_id).filter(Boolean)));
      if (followerIds.length === 0) return { data: wrapArray([]), error: null };

      const { data: profs } = await supabase
        .from('profiles')
        .select('*')
        .in('user_id', followerIds);

      const formatted = (profs || []).map(p => ({
        ...p,
        id: p.user_id,
        user_id: p.user_id,
        full_name: p.display_name || p.username || 'Membro Konecta',
        display_name: p.display_name || p.username || 'Membro Konecta'
      }));
      return { data: wrapArray(formatted), error: null };
    },

    async getFollowing(userId: string): Promise<any> {
      const { data: followRows, error: fErr } = await supabase
        .from('follows')
        .select('following_id, created_at')
        .eq('follower_id', userId);

      if (fErr) {
        console.warn('Erro ao carregar quem segue:', fErr);
      }

      const followingIds = Array.from(new Set((followRows || []).map(f => f.following_id).filter(Boolean)));
      if (followingIds.length === 0) return { data: wrapArray([]), error: null };

      const { data: profs } = await supabase
        .from('profiles')
        .select('*')
        .in('user_id', followingIds);

      const formatted = (profs || []).map(p => ({
        ...p,
        id: p.user_id,
        user_id: p.user_id,
        full_name: p.display_name || p.username || 'Membro Konecta',
        display_name: p.display_name || p.username || 'Membro Konecta'
      }));
      return { data: wrapArray(formatted), error: null };
    },

    async toggleFollow(targetUserId: string, follow: boolean): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };
      if (user.id === targetUserId) return { success: false, error: 'Não podes seguir-te a ti próprio.' };

      if (follow) {
        const { error } = await supabase.from('follows').insert({
          follower_id: user.id,
          following_id: targetUserId,
          created_at: new Date().toISOString()
        });
        if (error && error.code === '23505') {
          return { success: true, error: null };
        }
        return { success: !error, error };
      } else {
        const { error } = await supabase.from('follows').delete().match({
          follower_id: user.id,
          following_id: targetUserId
        });
        return { success: !error, error };
      }
    },

    async list(limit = 20): Promise<any> {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .limit(limit)
        .order('created_at', { ascending: false });

      const formatted = (data || []).map(p => ({ ...p, id: p.user_id, full_name: p.display_name }));
      return { data: wrapArray(formatted), error };
    }
  },

  posts: {
    async list(
      limit = 30,
      userId?: string,
      communityId?: string,
      offset = 0,
      scope?: 'all' | 'network' | 'communities'
    ): Promise<any> {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      // Vídeos são guardados na tabela `videos`, separada de `post_media`.
      // Hidrata-os aqui para que Início, Feed Social e outros feeds possam mostrá-los.
      const hydrateVideoPosts = async (rows: any[]) => {
        const postIds = Array.from(new Set((rows || []).map((row: any) => row?.id).filter(Boolean)));
        if (postIds.length === 0) return rows || [];
        const { data: videoRows, error: videoError } = await supabase
          .from('videos')
          .select('id, post_id, video_url, thumbnail_url, status, duration_ms, width, height, aspect_ratio')
          .in('post_id', postIds)
          .order('created_at', { ascending: false });
        if (videoError) {
          console.warn('Não foi possível associar vídeos às publicações:', videoError.message);
          return rows || [];
        }
        const byPostId: Record<string, any> = {};
        (videoRows || []).forEach((video: any) => {
          if (video.post_id && !byPostId[video.post_id]) byPostId[video.post_id] = video;
        });
        return (rows || []).map((post: any) => {
          const video = byPostId[post.id];
          return video ? {
            ...post,
            video,
            video_id: video.id,
            video_url: video.video_url,
            video_thumbnail_url: video.thumbnail_url,
            video_status: video.status,
            video_duration_ms: video.duration_ms,
          } : post;
        });
      };

      // Primary hydrated feed via backend (ensures public posts, author profiles, communities & reactions are visible to all)
      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const params = new URLSearchParams({
            limit: String(limit),
            offset: String(offset)
          });
          if (userId) params.set('userId', userId);
          if (communityId) params.set('communityId', communityId);
          if (scope) params.set('scope', scope);

          const resp = await fetch(`/api/posts/public?${params.toString()}`, {
            cache: 'no-store',
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
          });
          if (resp.ok) {
            const json = await resp.json();
            if (json?.success && Array.isArray(json.posts)) {
              const postsWithVideos = await hydrateVideoPosts(json.posts);
              return { data: wrapArray(postsWithVideos), error: null };
            }
          }
        } catch {
          // Fall back to direct Supabase query below
        }
      }

      const { data: { user } } = await supabase.auth.getUser();
      const currentUserId = user?.id;

      const isOwnProfileFallback = Boolean(userId && currentUserId && userId === currentUserId);
      const statusOrFilter = isOwnProfileFallback
        ? 'status.is.null,status.eq.published,status.eq.approved,status.eq.review,status.eq.pending,status.eq.draft'
        : currentUserId
          ? `status.is.null,status.eq.published,status.eq.approved,and(status.eq.review,author_id.eq.${currentUserId})`
          : `status.is.null,status.eq.published,status.eq.approved`;

      const applyCommonFilters = (q: any, useDbStatusFilter: boolean) => {
        let next = q
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);

        if (useDbStatusFilter) {
          next = next.or(statusOrFilter);
        }
        if (userId) {
          next = next.eq('author_id', userId);
        }
        if (communityId) {
          next = next.eq('community_id', communityId);
        } else if (scope === 'network') {
          next = next.is('community_id', null);
        } else if (scope === 'communities') {
          next = next.not('community_id', 'is', null);
        }
        return next;
      };

      let postRows: any[] | null = null;
      let queryError: any = null;

      // Primary query with full relations & DB-level status filter before range
      const primary = await applyCommonFilters(
        supabase
          .from('posts')
          .select('*, post_media(*), post_comments(*), post_reactions(*), communities(*)'),
        true
      );

      if (!primary.error && primary.data) {
        postRows = primary.data;
      } else {
        queryError = primary.error;
        // Fallback 1: without communities/comments/reactions joins in case a join RLS/schema issue occurs
        const fallback1 = await applyCommonFilters(
          supabase.from('posts').select('*, post_media(*)'),
          true
        );

        if (!fallback1.error && fallback1.data) {
          postRows = fallback1.data;
          queryError = null;
        } else {
          // Fallback 2: include post_media without .or status filter + generous window + JS filtering
          let fallback2Query = supabase
            .from('posts')
            .select('*, post_media(*)')
            .order('created_at', { ascending: false })
            .range(offset, offset + Math.max(limit * 2, 60) - 1);

          if (userId) fallback2Query = fallback2Query.eq('author_id', userId);
          if (communityId) fallback2Query = fallback2Query.eq('community_id', communityId);
          else if (scope === 'network') fallback2Query = fallback2Query.is('community_id', null);
          else if (scope === 'communities') fallback2Query = fallback2Query.not('community_id', 'is', null);

          const fallback2 = await fallback2Query;
          if (!fallback2.error && fallback2.data) {
            postRows = fallback2.data;
            queryError = null;
          } else {
            queryError = fallback2.error || queryError;
          }
        }
      }

      if (!postRows) return { data: wrapArray([]), error: queryError };

      // Safety filter in JS as well
      const visiblePosts = postRows
        .filter(p => {
          const st = String(p.status || '').toLowerCase();
          if (st === 'removed' || st === 'rejected' || st === 'blocked') return false;
          if ((st === 'review' || st === 'pending' || st === 'draft') && p.author_id !== currentUserId) return false;
          return true;
        })
        .slice(0, limit);
      const postsWithVideos = await hydrateVideoPosts(visiblePosts);

      // Fetch profiles using user_id
      const authorIds = Array.from(new Set(postsWithVideos.map(p => p.author_id).filter(Boolean)));
      const profilesMap: Record<string, any> = {};

      if (authorIds.length > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('*')
          .in('user_id', authorIds);

        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      // If communities weren't joined (fallback path), hydrate community info
      const missingCommunityIds = Array.from(
        new Set(postsWithVideos.filter(p => p.community_id && !p.communities).map(p => p.community_id))
      );
      const communitiesMap: Record<string, any> = {};
      if (missingCommunityIds.length > 0) {
        const { data: comms } = await supabase
          .from('communities')
          .select('*')
          .in('id', missingCommunityIds);
        (comms || []).forEach(c => {
          communitiesMap[c.id] = c;
        });
      }

      // Hydrate post_media directly for any post where nested embed returned empty
      const missingMediaIds = new Set<string>();
      postsWithVideos.forEach(p => {
        if (!Array.isArray(p.post_media) || p.post_media.length === 0) {
          missingMediaIds.add(p.id);
          if (p.shared_from_type === 'post' && p.shared_from_id) {
            missingMediaIds.add(p.shared_from_id);
          }
        }
      });

      const directMediaMap: Record<string, any[]> = {};
      if (missingMediaIds.size > 0) {
        const { data: extraMedia } = await supabase
          .from('post_media')
          .select('*')
          .in('post_id', Array.from(missingMediaIds));
        (extraMedia || []).forEach(m => {
          if (!directMediaMap[m.post_id]) directMediaMap[m.post_id] = [];
          directMediaMap[m.post_id].push(m);
        });
      }

      const shareCountsMap = await d1Client.shares.getCounts(
        'post',
        postsWithVideos.map(p => p.id)
      );

      const isAudioUrl = (url?: string | null) => {
        if (!url || typeof url !== 'string') return false;
        return /\.(mp3|wav|ogg|m4a|aac)($|\?)/i.test(url) || url.includes('/music/');
      };

      const allCandidateAudioUrls: string[] = [];
      const allCandidateTrackIds: string[] = [];
      postsWithVideos.forEach(p => {
        const rawMedia =
          Array.isArray(p.post_media) && p.post_media.length > 0
            ? p.post_media
            : directMediaMap[p.id] ||
              (p.shared_from_type === 'post' && p.shared_from_id ? directMediaMap[p.shared_from_id] : []) ||
              [];
        rawMedia.forEach((m: any) => {
          if (m.media_type === 'audio' || isAudioUrl(m.media_url || m.url)) {
            const u = m.media_url || m.url;
            if (u) allCandidateAudioUrls.push(u);
          }
        });
        if (p.audio_url) allCandidateAudioUrls.push(p.audio_url);
        if (p.music_track_id) allCandidateTrackIds.push(p.music_track_id);
      });

      const uniqueAudioUrls = Array.from(new Set(allCandidateAudioUrls));
      const uniqueTrackIds = Array.from(new Set(allCandidateTrackIds));
      const tracksByUrl: Record<string, any> = {};
      const tracksById: Record<string, any> = {};
      if (uniqueTrackIds.length > 0 || uniqueAudioUrls.length > 0) {
        try {
          const queries: Promise<any>[] = [];
          if (uniqueTrackIds.length > 0) {
            queries.push(
              supabase
                .from('music_tracks')
                .select('*, music_categories(*)')
                .in('id', uniqueTrackIds) as any
            );
          }
          if (uniqueAudioUrls.length > 0) {
            queries.push(
              supabase
                .from('music_tracks')
                .select('*, music_categories(*)')
                .in('audio_url', uniqueAudioUrls) as any
            );
          }
          const results = await Promise.all(queries);
          results.forEach((res) => {
            (res?.data || []).forEach((t: any) => {
              if (t?.id) tracksById[t.id] = t;
              if (t?.audio_url) tracksByUrl[t.audio_url] = t;
            });
          });
        } catch (err) {
          console.warn('Erro ao carregar faixas associadas a posts:', err);
        }
      }

      const formatted = postsWithVideos.map(p => {
        const rawMedia =
          Array.isArray(p.post_media) && p.post_media.length > 0
            ? p.post_media
            : directMediaMap[p.id] ||
              (p.shared_from_type === 'post' && p.shared_from_id ? directMediaMap[p.shared_from_id] : []) ||
              [];
        const sortedMedia = [...rawMedia].sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0));
        const imageItem = sortedMedia.find(
          (m: any) => m.media_type === 'image' || (!m.media_type && !isAudioUrl(m.media_url || m.url))
        );
        const audioItem = sortedMedia.find(
          (m: any) => m.media_type === 'audio' || isAudioUrl(m.media_url || m.url)
        );
        const firstMediaUrl = imageItem?.media_url || imageItem?.url || p.image_url || null;
        const matchedMusicTrack =
          (p.music_track_id && tracksById[p.music_track_id]) ||
          (audioItem?.media_url && tracksByUrl[audioItem.media_url]) ||
          (audioItem?.url && tracksByUrl[audioItem.url]) ||
          (p.audio_url && tracksByUrl[p.audio_url]) ||
          p.music_track ||
          null;
        const postAudioUrl = audioItem?.media_url || audioItem?.url || p.audio_url || matchedMusicTrack?.audio_url || null;
        const resolvedStartMs = Number(p.music_start_ms ?? 0) || 0;
        const resolvedEndMs = p.music_end_ms != null ? Number(p.music_end_ms) : null;
        const resolvedVolume = p.music_volume != null ? Number(p.music_volume) : 1;

        return {
          id: p.id,
          author_id: p.author_id,
          user_id: p.author_id,
          content: p.body,
          body: p.body,
          community_id: p.community_id,
          communities: p.communities || (p.community_id ? communitiesMap[p.community_id] || null : null),
          visibility: p.visibility,
          status: p.status,
          image_url: firstMediaUrl,
          audio_url: postAudioUrl,
          music_track_id: p.music_track_id || matchedMusicTrack?.id || null,
          music_start_ms: resolvedStartMs,
          music_end_ms: resolvedEndMs,
          music_volume: resolvedVolume,
          music_track: matchedMusicTrack
            ? {
                ...matchedMusicTrack,
                music_start_ms: resolvedStartMs,
                music_end_ms: resolvedEndMs,
                music_volume: resolvedVolume
              }
            : null,
          post_media: sortedMedia,
          video: p.video || null,
          video_id: p.video_id || p.video?.id || null,
          video_url: p.video_url || p.video?.video_url || null,
          video_thumbnail_url: p.video_thumbnail_url || p.video?.thumbnail_url || null,
          video_status: p.video_status || p.video?.status || null,
          post_reactions: p.post_reactions || [],
          is_liked: Boolean(
            currentUserId &&
              Array.isArray(p.post_reactions) &&
              p.post_reactions.some((r: any) => r?.user_id === currentUserId)
          ),
          likes_count: p.post_reactions?.length ?? p.likes_count ?? 0,
          comments_count: Array.isArray(p.post_comments)
            ? p.post_comments.filter((c: any) => c.status !== 'removed').length
            : (p.comments_count ?? 0),
          shares_count: shareCountsMap[p.id] || 0,
          created_at: p.created_at,
          profiles: profilesMap[p.author_id] || {
            id: p.author_id,
            user_id: p.author_id,
            full_name: 'Inovador Konecta',
            display_name: 'Inovador Konecta',
            avatar_url: null
          }
        };
      });

      return { data: wrapArray(formatted), error: null };
    },

    async create(data: {
      content?: string;
      body?: string;
      image_url?: string;
      image_urls?: string[];
      music_track?: any;
      music_track_id?: string;
      music_start_ms?: number | null;
      music_end_ms?: number | null;
      music_volume?: number | null;
      audio_url?: string;
      community_id?: string;
      status?: string;
    }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        return { data: null, error: { message: 'Autenticação necessária para publicar.' } };
      }

      const postBody = (data.content || data.body || '').trim();
      const imageUrls = data.image_url ? [data.image_url] : (data.image_urls || []);
      const attachedAudioUrl = data.music_track?.audio_url || data.audio_url || null;
      const musicTrackId = data.music_track_id || data.music_track?.id || null;
      const musicStartMs = Math.max(
        0,
        Number(data.music_start_ms ?? data.music_track?.music_start_ms ?? data.music_track?.start_ms ?? 0) || 0
      );
      const rawEndMs = data.music_end_ms ?? data.music_track?.music_end_ms ?? data.music_track?.end_ms ?? null;
      const musicEndMs =
        rawEndMs != null && Number(rawEndMs) > musicStartMs ? Number(rawEndMs) : null;
      const musicVolume = Math.max(
        0,
        Math.min(1, Number(data.music_volume ?? data.music_track?.music_volume ?? 1) || 1)
      );

      if (!postBody && imageUrls.length === 0 && !attachedAudioUrl && !musicTrackId) {
        return { data: null, error: { message: 'O post precisa de texto, imagem ou música.' } };
      }

      // 1. Generate real UUID v4 for the content
      const contentId = crypto.randomUUID();
      const nowIso = new Date().toISOString();

      // Check if user is an administrator
      await supabase.rpc('is_konecta_admin');
      const initialStatus = 'review';

      // 2. Insert into posts table (with music attachment fields when present)
      const insertPayload: Record<string, any> = {
        id: contentId,
        author_id: user.id,
        body: postBody,
        community_id: data.community_id || null,
        visibility: 'public',
        status: initialStatus,
        created_at: nowIso,
        updated_at: nowIso
      };
      if (musicTrackId) {
        insertPayload.music_track_id = musicTrackId;
        insertPayload.music_start_ms = musicStartMs;
        insertPayload.music_end_ms = musicEndMs;
        insertPayload.music_volume = musicVolume;
      }

      let { data: newPost, error: postErr } = await supabase
        .from('posts')
        .insert(insertPayload)
        .select()
        .single();

      if (postErr && musicTrackId) {
        // Retry without music columns if schema/RLS rejects optional music fields on initial insert
        const retryPayload = { ...insertPayload };
        delete retryPayload.music_track_id;
        delete retryPayload.music_start_ms;
        delete retryPayload.music_end_ms;
        delete retryPayload.music_volume;
        const retry = await supabase.from('posts').insert(retryPayload).select().single();
        newPost = retry.data;
        postErr = retry.error;
      }

      if (postErr || !newPost) {
        console.error('Erro ao inserir publicação no Supabase:', postErr);
        return { data: null, error: postErr };
      }

      // 3. Insert images into post_media with post_id = contentId
      let firstMediaUrl = null;
      for (let i = 0; i < imageUrls.length; i++) {
        const url = imageUrls[i];
        const { data: mediaData } = await supabase
          .from('post_media')
          .insert({
            post_id: contentId,
            media_url: url,
            media_type: 'image',
            position: i,
            created_at: nowIso
          })
          .select()
          .maybeSingle();
        if (i === 0) firstMediaUrl = mediaData?.media_url || url;
      }

      // If a music track / audio is attached, insert into post_media as audio backup
      if (attachedAudioUrl) {
        const { error: audioMediaErr } = await supabase
          .from('post_media')
          .insert({
            post_id: contentId,
            media_url: attachedAudioUrl,
            media_type: 'audio',
            position: imageUrls.length,
            created_at: nowIso
          });
        if (audioMediaErr) {
          console.warn('Aviso ao guardar faixa em post_media:', audioMediaErr);
        }
      }

      // 4. Send this verified contentId to Edge Function moderate-content
      const mod = await moderateContent({
        contentType: 'post',
        contentId,
        text: postBody,
        imageUrls
      });

      if (mod.decision === 'block') {
        // If blocked, prevent publishing and remove draft
        await supabase.from('post_media').delete().eq('post_id', contentId);
        await supabase.from('posts').delete().eq('id', contentId);
        return {
          data: null,
          error: { message: mod.message || 'Este conteúdo viola as regras da comunidade e não pode ser publicado.' },
          blocked: true
        };
      }

      // 5. Ensure final status & visibility in DB
      const modUnavailable = Boolean(mod.unavailable);
      let finalStatus = 'review';
      let finalVisibility = newPost.visibility || 'public';

      // Queue for manual admin approval before being visible to everyone
      try {
        await supabase.from('content_moderation_queue').insert({
          content_id: contentId,
          content_type: 'post',
          submitted_by: user.id,
          status: 'pending',
          source: modUnavailable ? 'unavailable_fallback' : 'user_submission',
          priority: 2,
          content_excerpt: postBody ? postBody.slice(0, 500) : null,
          media_urls: imageUrls,
          created_at: nowIso
        });
      } catch {}

      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          if (accessToken) {
            const finResp = await fetch('/api/posts/finalize', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${accessToken}`
              },
              body: JSON.stringify({
                postId: contentId,
                modDecision: mod.decision,
                modUnavailable: Boolean(mod.unavailable)
              })
            });
            if (finResp.ok) {
              const finJson = await finResp.json();
              if (finJson?.post?.status) finalStatus = finJson.post.status;
              if (finJson?.post?.visibility) finalVisibility = finJson.post.visibility;
            }
          }
        } catch {
          // Best-effort server finalization; direct DB readback below confirms truth
        }
      }

      // Verify actual DB status so UI never masks review state
      const { data: verifiedPost } = await supabase
        .from('posts')
        .select('status, visibility')
        .eq('id', contentId)
        .maybeSingle();
      if (verifiedPost?.status) finalStatus = verifiedPost.status;
      if (verifiedPost?.visibility) finalVisibility = verifiedPost.visibility;

      // Fetch profile and community info for instant UI feedback
      const { data: profile } = await supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle();
      let communityData = null;
      if (newPost.community_id) {
        const { data: comm } = await supabase.from('communities').select('*').eq('id', newPost.community_id).maybeSingle();
        communityData = comm;
      }

      const formattedProfile = profile
        ? { ...profile, id: profile.user_id, full_name: profile.display_name }
        : {
            id: user.id,
            user_id: user.id,
            full_name: user.user_metadata?.full_name || 'Inovador Konecta',
            display_name: user.user_metadata?.full_name || 'Inovador Konecta',
            avatar_url: user.user_metadata?.avatar_url || null
          };

      const formattedPost = {
        id: contentId,
        author_id: user.id,
        user_id: user.id,
        content: postBody,
        body: postBody,
        community_id: newPost.community_id,
        communities: communityData,
        image_url: firstMediaUrl,
        audio_url: attachedAudioUrl,
        music_track_id: musicTrackId,
        music_start_ms: musicStartMs,
        music_end_ms: musicEndMs,
        music_volume: musicVolume,
        music_track: data.music_track
          ? {
              ...data.music_track,
              music_start_ms: musicStartMs,
              music_end_ms: musicEndMs,
              music_volume: musicVolume
            }
          : null,
        post_media: [
          ...imageUrls.map((u, i) => ({ post_id: contentId, media_url: u, media_type: 'image', position: i })),
          ...(attachedAudioUrl ? [{ post_id: contentId, media_url: attachedAudioUrl, media_type: 'audio', position: imageUrls.length }] : [])
        ],
        visibility: finalVisibility,
        status: finalStatus,
        likes_count: 0,
        comments_count: 0,
        created_at: newPost.created_at,
        profiles: formattedProfile,
        _pending: false
      };

      return {
        data: wrapObject(formattedPost),
        message: finalStatus === 'review' ? (mod.message || 'Publicação em revisão pela moderação.') : undefined,
        error: null
      };
    },

    async getById(id: string): Promise<any> {
      const { data: p, error } = await supabase
        .from('posts')
        .select('*, post_media(*), post_comments(*), post_reactions(*), communities(*)')
        .eq('id', id)
        .maybeSingle();

      if (error || !p) return { data: null, error };

      let profile = null;
      if (p.author_id) {
        const { data: prof } = await supabase.from('profiles').select('*').eq('user_id', p.author_id).maybeSingle();
        if (prof) profile = { ...prof, id: prof.user_id, full_name: prof.display_name };
      }

      let rawMedia = Array.isArray(p.post_media) ? p.post_media : [];
      if (rawMedia.length === 0) {
        const { data: extraMedia } = await supabase.from('post_media').select('*').eq('post_id', p.id);
        if (extraMedia && extraMedia.length > 0) rawMedia = extraMedia;
      }
      const sortedMedia = [...rawMedia].sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0));
      const isAudioUrl = (url?: string | null) => {
        if (!url || typeof url !== 'string') return false;
        return /\.(mp3|wav|ogg|m4a|aac)($|\?)/i.test(url) || url.includes('/music/');
      };
      const imageItem = sortedMedia.find(
        (m: any) => m.media_type === 'image' || (!m.media_type && !isAudioUrl(m.media_url || m.url))
      );
      const audioItem = sortedMedia.find(
        (m: any) => m.media_type === 'audio' || isAudioUrl(m.media_url || m.url)
      );
      const rawAudioUrl = audioItem?.media_url || audioItem?.url || p.audio_url || null;

      let matchedMusicTrack = null;
      if (p.music_track_id) {
        try {
          const { data: trackData } = await supabase
            .from('music_tracks')
            .select('*, music_categories(*)')
            .eq('id', p.music_track_id)
            .maybeSingle();
          if (trackData) matchedMusicTrack = trackData;
        } catch {}
      }
      if (!matchedMusicTrack && rawAudioUrl) {
        try {
          const { data: trackData } = await supabase
            .from('music_tracks')
            .select('*, music_categories(*)')
            .eq('audio_url', rawAudioUrl)
            .maybeSingle();
          if (trackData) matchedMusicTrack = trackData;
        } catch {}
      }

      const postAudioUrl = rawAudioUrl || matchedMusicTrack?.audio_url || null;
      const resolvedStartMs = Number(p.music_start_ms ?? 0) || 0;
      const resolvedEndMs = p.music_end_ms != null ? Number(p.music_end_ms) : null;
      const resolvedVolume = p.music_volume != null ? Number(p.music_volume) : 1;

      const shareCount = await d1Client.shares.getCount('post', p.id);

      const formatted = {
        id: p.id,
        author_id: p.author_id,
        user_id: p.author_id,
        content: p.body,
        body: p.body,
        community_id: p.community_id,
        communities: p.communities,
        visibility: p.visibility,
        status: p.status,
        image_url: imageItem?.media_url || imageItem?.url || p.image_url || null,
        audio_url: postAudioUrl,
        music_track_id: p.music_track_id || matchedMusicTrack?.id || null,
        music_start_ms: resolvedStartMs,
        music_end_ms: resolvedEndMs,
        music_volume: resolvedVolume,
        music_track: matchedMusicTrack
          ? {
              ...matchedMusicTrack,
              music_start_ms: resolvedStartMs,
              music_end_ms: resolvedEndMs,
              music_volume: resolvedVolume
            }
          : null,
        post_media: sortedMedia,
        likes_count: p.post_reactions?.length || 0,
        comments_count: (p.post_comments || []).filter((c: any) => c.status !== 'removed').length,
        shares_count: shareCount,
        created_at: p.created_at,
        profiles: profile || { id: p.author_id, full_name: 'Membro Konecta' }
      };

      return { data: wrapObject(formatted), error: null };
    },

    async update(postId: string, data: { content?: string; body?: string }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      const newBody = (data.content !== undefined ? data.content : data.body || '').trim();
      if (!newBody) return { success: false, error: 'O conteúdo não pode estar vazio' };

      const { data: updated, error } = await supabase
        .from('posts')
        .update({
          body: newBody,
          updated_at: new Date().toISOString()
        })
        .match({ id: postId, author_id: user.id })
        .select()
        .single();

      return { success: !error, data: updated ? wrapObject(updated) : null, error };
    },

    async delete(postId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      // 1. Try secure server-side deletion endpoint with user token first
      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const token = sessionData?.session?.access_token;
          const resp = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
            method: 'DELETE',
            headers: token ? { Authorization: `Bearer ${token}` } : {}
          });
          if (resp.ok) {
            const json = await resp.json();
            if (json?.success) {
              window.dispatchEvent(new CustomEvent('konecta-posts-updated', { detail: { id: postId, deleted: true } }));
              return { success: true, error: null };
            }
          }
        } catch {
          // Fall back to direct Supabase query below
        }
      }

      const isAdminUser = await d1Client.isAdmin();

      // Check author authorization if not admin
      if (!isAdminUser) {
        const { data: checkPost } = await supabase
          .from('posts')
          .select('id, author_id')
          .eq('id', postId)
          .maybeSingle();

        if (checkPost && checkPost.author_id !== user.id) {
          return { success: false, error: 'Não tens permissão para eliminar esta publicação.' };
        }
      }

      // 2. Delete dependent rows first to prevent foreign key constraint violations
      try {
        await Promise.allSettled([
          supabase.from('post_media').delete().eq('post_id', postId),
          supabase.from('post_reactions').delete().eq('post_id', postId),
          supabase.from('saved_posts').delete().eq('post_id', postId),
          supabase.from('post_comments').delete().eq('post_id', postId),
          supabase.from('platform_pins').delete().match({ content_type: 'post', content_id: postId })
        ]);
      } catch (depErr) {
        console.warn('Aviso ao eliminar relações dependentes:', depErr);
      }

      // 3. Delete the post row itself
      let query = supabase.from('posts').delete().eq('id', postId);
      if (!isAdminUser) {
        query = query.eq('author_id', user.id);
      }

      const { error } = await query;
      if (error) {
        // Fallback: soft delete so it is removed from feeds and profile
        const { error: softErr } = await supabase
          .from('posts')
          .update({
            status: 'removed',
            visibility: 'private',
            updated_at: new Date().toISOString()
          })
          .eq('id', postId);

        if (softErr) {
          console.error('Erro ao eliminar publicação:', error);
          return { success: false, error: error.message || softErr.message || error };
        }
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('konecta-posts-updated', { detail: { id: postId, deleted: true } }));
      }

      return { success: true, error: null };
    },

    async toggleLike(postId: string, _isLiked?: boolean): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };
      if (!postId) return { success: false, error: 'Publicação inválida.' };

      // post_reactions tem chave primária composta (post_id, user_id), não possui coluna id.
      // Consultar a chave real evita falhas de leitura e tentativas de INSERT duplicadas.
      const { data: existing, error: lookupError } = await supabase
        .from('post_reactions')
        .select('post_id')
        .eq('post_id', postId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (lookupError) return { success: false, error: lookupError };

      if (existing) {
        const { error } = await supabase.from('post_reactions').delete().match({
          post_id: postId,
          user_id: user.id
        });
        return { success: !error, liked: false, error };
      }

      const { error } = await supabase.from('post_reactions').insert({
        post_id: postId,
        user_id: user.id,
        reaction: 'like',
      });
      return { success: !error, liked: !error, error };
    },

    async getLikes(postId: string, targetType: 'post' | 'idea' = 'post'): Promise<any> {
      try {
        let reactionRows: Array<{ user_id: string; created_at?: string }> = [];

        if (targetType === 'idea') {
          const { data } = await supabase
            .from('idea_votes')
            .select('user_id, created_at')
            .eq('idea_id', postId)
            .order('created_at', { ascending: false })
            .limit(100);
          reactionRows = data || [];
        } else {
          const { data } = await supabase
            .from('post_reactions')
            .select('user_id, created_at')
            .eq('post_id', postId)
            .order('created_at', { ascending: false })
            .limit(100);
          reactionRows = data || [];

          if (reactionRows.length === 0) {
            const { data: voteFallback } = await supabase
              .from('idea_votes')
              .select('user_id, created_at')
              .eq('idea_id', postId)
              .order('created_at', { ascending: false })
              .limit(100);
            if (voteFallback && voteFallback.length > 0) {
              reactionRows = voteFallback;
            }
          }
        }

        const uniqueUserIds: string[] = [];
        const seen = new Set<string>();
        const reactedAtMap = new Map<string, string>();
        for (const row of reactionRows) {
          const uid = String(row.user_id || '').trim();
          if (!uid || seen.has(uid)) continue;
          seen.add(uid);
          uniqueUserIds.push(uid);
          if (row.created_at) reactedAtMap.set(uid, row.created_at);
        }

        if (uniqueUserIds.length === 0) {
          return { data: wrapArray([]), error: null };
        }

        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, user_id, full_name, display_name, username, avatar_url, province, bio, verification_tier, verified')
          .in('user_id', uniqueUserIds);

        const profilesByUserId = new Map<string, any>();
        (profilesData || []).forEach((p: any) => {
          const key = String(p.user_id || p.id || '');
          if (key) profilesByUserId.set(key, p);
        });

        const users = uniqueUserIds
          .map((uid) => {
            const profile = profilesByUserId.get(uid);
            if (!profile) {
              return {
                id: uid,
                user_id: uid,
                full_name: 'Membro Konecta',
                avatar_url: null,
                reacted_at: reactedAtMap.get(uid) || null
              };
            }
            return {
              ...profile,
              id: profile.user_id || profile.id || uid,
              user_id: profile.user_id || uid,
              reacted_at: reactedAtMap.get(uid) || null
            };
          });

        return { data: wrapArray(users), error: null };
      } catch (err: any) {
        return { data: wrapArray([]), error: err?.message || 'Erro ao carregar curtidas' };
      }
    },

    async toggleBookmark(postId: string, isBookmarked: boolean): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      if (isBookmarked) {
        const { error } = await supabase.from('saved_posts').delete().match({
          post_id: postId,
          user_id: user.id
        });
        return { success: !error, error };
      } else {
        const { error } = await supabase.from('saved_posts').insert({
          post_id: postId,
          user_id: user.id,
          created_at: new Date().toISOString()
        });
        return { success: !error, error };
      }
    },

    async getBookmarks(): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: wrapArray([]), error: null };

      const { data: saves } = await supabase
        .from('saved_posts')
        .select('post_id')
        .eq('user_id', user.id);

      const postIds = (saves || []).map(s => s.post_id);
      if (postIds.length === 0) return { data: wrapArray([]), error: null };

      const { data: postRows, error } = await supabase
        .from('posts')
        .select('*, post_media(*), post_comments(*), post_reactions(*)')
        .in('id', postIds)
        .order('created_at', { ascending: false });

      if (error || !postRows) return { data: wrapArray([]), error };

      const authorIds = Array.from(new Set(postRows.map(p => p.author_id).filter(Boolean)));
      const profilesMap: Record<string, any> = {};

      if (authorIds.length > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('*')
          .in('user_id', authorIds);

        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      const formatted = postRows.map(p => ({
        id: p.id,
        post_id: p.id,
        user_id: p.author_id,
        author_id: p.author_id,
        content: p.body,
        image_url: p.post_media?.[0]?.media_url || null,
        likes_count: p.post_reactions?.length || 0,
        comments_count: (p.post_comments || []).filter((c: any) => c.status !== 'removed').length,
        created_at: p.created_at,
        profiles: profilesMap[p.author_id] || { id: p.author_id, full_name: 'Inovador Konecta' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async getComments(postId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      const currentUserId = user?.id;

      const { data: comments, error } = await supabase
        .from('post_comments')
        .select('*')
        .eq('post_id', postId)
        .order('created_at', { ascending: true });

      if (error || !comments) return { data: wrapArray([]), error };

      // Hide removed comments, show review comments only to their author
      const visibleComments = comments.filter(c => {
        if (c.status === 'removed') return false;
        if (c.status === 'review' && c.author_id !== currentUserId) return false;
        return true;
      });

      const authorIds = Array.from(new Set(visibleComments.map(c => c.author_id).filter(Boolean)));
      const profilesMap: Record<string, any> = {};

      if (authorIds.length > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('*')
          .in('user_id', authorIds);

        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      const formatted = visibleComments.map(c => ({
        id: c.id,
        post_id: c.post_id,
        parent_comment_id: c.parent_comment_id || null,
        user_id: c.author_id,
        author_id: c.author_id,
        content: c.body,
        body: c.body,
        status: c.status,
        created_at: c.created_at,
        profiles: profilesMap[c.author_id] || { id: c.author_id, full_name: 'Membro Konecta' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async addComment(postId: string, text: string, parentCommentId?: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const commentBody = text.trim();
      if (!commentBody) return { data: null, error: { message: 'O comentário não pode estar vazio.' } };

      // 1. Generate real UUID for the comment
      const commentId = crypto.randomUUID();

      // 2. Insert into post_comments with status 'published'
      const { data: newComment, error } = await supabase
        .from('post_comments')
        .insert({
          id: commentId,
          post_id: postId,
          author_id: user.id,
          parent_comment_id: parentCommentId || null,
          body: commentBody,
          status: 'published',
          created_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error || !newComment) return { data: null, error };

      // 3. Moderate content
      const mod = await moderateContent({
        contentType: 'comment',
        contentId: commentId,
        text: commentBody
      });

      if (mod.decision === 'block') {
        await supabase.from('post_comments').delete().eq('id', commentId);
        return { data: null, error: { message: mod.message || 'Comentário bloqueado por violar as regras.' }, blocked: true };
      }

      await supabase
        .from('post_comments')
        .update({ status: 'published', updated_at: new Date().toISOString() })
        .eq('id', commentId);

      // Dispatch notifications: @mentions and post/parent author notifications
      try {
        const { data: authorProfile } = await supabase
          .from('profiles')
          .select('display_name')
          .eq('user_id', user.id)
          .maybeSingle();
        const authorName = authorProfile?.display_name || user.user_metadata?.full_name || 'Alguém';

        // 1) Mentions: find @username in text
        const mentionMatches = commentBody.match(/@([a-zA-Z0-9_]+)/g);
        if (mentionMatches && mentionMatches.length > 0) {
          const usernames = Array.from(new Set(mentionMatches.map(m => m.slice(1).toLowerCase())));
          const { data: mentionedUsers } = await supabase
            .from('profiles')
            .select('user_id, username')
            .in('username', usernames);

          if (mentionedUsers && mentionedUsers.length > 0) {
            for (const mu of mentionedUsers) {
              if (mu.user_id !== user.id) {
                await supabase.from('notifications').insert({
                  user_id: mu.user_id,
                  actor_id: user.id,
                  title: 'Nova menção',
                  body: `${authorName} mencionou-te num comentário.`,
                  target_type: 'post',
                  target_id: postId,
                  notification_type: 'mention',
                  created_at: new Date().toISOString()
                });
              }
            }
          }
        }

        // 2) Parent comment author notification
        if (parentCommentId) {
          const { data: parentComm } = await supabase
            .from('post_comments')
            .select('author_id')
            .eq('id', parentCommentId)
            .maybeSingle();

          if (parentComm && parentComm.author_id && parentComm.author_id !== user.id) {
            await supabase.from('notifications').insert({
              user_id: parentComm.author_id,
              actor_id: user.id,
              title: 'Nova resposta',
              body: `${authorName} respondeu ao teu comentário.`,
              target_type: 'post',
              target_id: postId,
              notification_type: 'comment_reply',
              created_at: new Date().toISOString()
            });
          }
        }

        // 3) Post author notification
        const { data: targetPost } = await supabase
          .from('posts')
          .select('author_id')
          .eq('id', postId)
          .maybeSingle();

        if (targetPost && targetPost.author_id && targetPost.author_id !== user.id) {
          await supabase.from('notifications').insert({
            user_id: targetPost.author_id,
            actor_id: user.id,
            title: 'Novo comentário',
            body: `${authorName} comentou a tua publicação.`,
            target_type: 'post',
            target_id: postId,
            notification_type: 'post_comment',
            created_at: new Date().toISOString()
          });
        }
      } catch (notifErr) {
        console.warn('Aviso ao enviar notificações de comentário:', notifErr);
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      const formattedProfile = profile
        ? { ...profile, id: profile.user_id, full_name: profile.display_name }
        : {
            id: user.id,
            user_id: user.id,
            full_name: user.user_metadata?.full_name || 'Inovador Konecta',
            avatar_url: user.user_metadata?.avatar_url || null
          };

      const formatted = {
        id: commentId,
        post_id: postId,
        parent_comment_id: parentCommentId || null,
        user_id: user.id,
        author_id: user.id,
        content: commentBody,
        body: commentBody,
        status: 'published',
        created_at: newComment.created_at || new Date().toISOString(),
        profiles: formattedProfile
      };

      return { data: wrapObject(formatted), error: null };
    }
  },

  stories: {
    async list(limit = 30): Promise<any> {
      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          const resp = await fetch(`/api/stories?limit=${limit}`, {
            cache: 'no-store',
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
          });
          if (resp.ok) {
            const json = await resp.json();
            if (json?.success && Array.isArray(json.stories)) {
              return { data: wrapArray(json.stories), error: null };
            }
          }
        } catch {}
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const cutoff24hIso = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
      const { data: rows, error } = await supabase
        .from('stories')
        .select('*')
        .gte('created_at', cutoff24hIso)
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error || !rows) {
        return { data: wrapArray([]), error };
      }

      const activeRows = rows.filter((s: any) => {
        const createdMs = s.created_at ? new Date(s.created_at).getTime() : 0;
        const within24h = createdMs > 0 && nowMs - createdMs <= 24 * 60 * 60 * 1000;
        const notExpired = !s.expires_at || new Date(s.expires_at).getTime() > nowMs;
        return within24h && notExpired;
      });

      const authorIds = Array.from(new Set(activeRows.map((s: any) => s.author_id).filter(Boolean)));
      const trackIds = Array.from(new Set(activeRows.map((s: any) => s.music_track_id).filter(Boolean)));

      const profilesMap: Record<string, any> = {};
      if (authorIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', authorIds);
        (profs || []).forEach((p: any) => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name || p.full_name };
        });
      }

      const tracksMap: Record<string, any> = {};
      if (trackIds.length > 0) {
        const { data: tracks } = await supabase.from('music_tracks').select('*').in('id', trackIds);
        (tracks || []).forEach((t: any) => {
          tracksMap[t.id] = t;
        });
      }

      const formatted = activeRows.map((s: any) => {
        const matchedTrack = s.music_track_id ? tracksMap[s.music_track_id] || null : null;
        return {
          ...s,
          music_start_ms: Number(s.music_start_ms ?? 0) || 0,
          music_end_ms: s.music_end_ms != null ? Number(s.music_end_ms) : null,
          music_volume: s.music_volume != null ? Number(s.music_volume) : 1,
          music_track: matchedTrack
            ? {
                ...matchedTrack,
                music_start_ms: Number(s.music_start_ms ?? 0) || 0,
                music_end_ms: s.music_end_ms != null ? Number(s.music_end_ms) : null,
                music_volume: s.music_volume != null ? Number(s.music_volume) : 1
              }
            : null,
          profiles: profilesMap[s.author_id] || {
            id: s.author_id,
            user_id: s.author_id,
            full_name: 'Inovador Konecta',
            display_name: 'Inovador Konecta',
            avatar_url: null
          }
        };
      });

      return { data: wrapArray(formatted), error: null };
    },

    async getById(storyId: string): Promise<any> {
      if (!storyId) return { data: null, error: { message: 'ID inválido' } };
      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          const resp = await fetch(`/api/stories/${encodeURIComponent(storyId)}`, {
            cache: 'no-store',
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
          });
          if (resp.ok) {
            const json = await resp.json();
            if (json?.success && json.story) {
              return { data: json.story, error: null };
            }
          }
        } catch {}
      }

      const { data: row, error } = await supabase
        .from('stories')
        .select('*')
        .eq('id', storyId)
        .maybeSingle();

      if (error || !row) {
        return { data: null, error: error || { message: 'Story não encontrado.' } };
      }

      const nowMs = Date.now();
      const createdMs = row.created_at ? new Date(row.created_at).getTime() : 0;
      const within24h = createdMs > 0 && nowMs - createdMs <= 24 * 60 * 60 * 1000;
      const notExpired = !row.expires_at || new Date(row.expires_at).getTime() > nowMs;
      if (!within24h || !notExpired) {
        return { data: null, error: { message: 'Este story já expirou (24h).' } };
      }

      let profileData: any = null;
      if (row.author_id) {
        const { data: prof } = await supabase.from('profiles').select('*').eq('user_id', row.author_id).maybeSingle();
        if (prof) {
          profileData = { ...prof, id: prof.user_id, full_name: prof.display_name || prof.full_name };
        }
      }
      let trackData: any = null;
      if (row.music_track_id) {
        const { data: trk } = await supabase.from('music_tracks').select('*').eq('id', row.music_track_id).maybeSingle();
        if (trk) trackData = trk;
      }

      return {
        data: {
          ...row,
          music_start_ms: Number(row.music_start_ms ?? 0) || 0,
          music_end_ms: row.music_end_ms != null ? Number(row.music_end_ms) : null,
          music_volume: row.music_volume != null ? Number(row.music_volume) : 1,
          music_track: trackData
            ? {
                ...trackData,
                music_start_ms: Number(row.music_start_ms ?? 0) || 0,
                music_end_ms: row.music_end_ms != null ? Number(row.music_end_ms) : null,
                music_volume: row.music_volume != null ? Number(row.music_volume) : 1
              }
            : null,
          profiles: profileData || {
            id: row.author_id,
            user_id: row.author_id,
            full_name: 'Inovador Konecta',
            display_name: 'Inovador Konecta',
            avatar_url: null
          }
        },
        error: null
      };
    },

    async create(payload: {
      caption?: string;
      photo_url?: string | null;
      music_track?: any;
      music_track_id?: string | null;
      music_start_ms?: number | null;
      music_end_ms?: number | null;
      music_volume?: number | null;
      visibility?: string;
    }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        return { data: null, error: { message: 'Autenticação necessária para publicar um story.' } };
      }

      const caption = (payload.caption || '').trim() || null;
      const photoUrl = payload.photo_url || null;
      const musicTrackId = payload.music_track_id || payload.music_track?.id || null;
      const musicStartMs = Math.max(
        0,
        Number(payload.music_start_ms ?? payload.music_track?.music_start_ms ?? payload.music_track?.start_ms ?? 0) || 0
      );
      const rawEndMs = payload.music_end_ms ?? payload.music_track?.music_end_ms ?? payload.music_track?.end_ms ?? null;
      const musicEndMs = rawEndMs != null && Number(rawEndMs) > musicStartMs ? Number(rawEndMs) : null;
      const musicVolume = Math.max(0, Math.min(1, Number(payload.music_volume ?? payload.music_track?.music_volume ?? 1) || 1));

      if (!caption && !photoUrl && !musicTrackId) {
        return { data: null, error: { message: 'Adiciona uma fotografia, texto ou música ao teu story.' } };
      }

      const storyId = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      const { data: inserted, error: insertErr } = await supabase
        .from('stories')
        .insert({
          id: storyId,
          author_id: user.id,
          caption,
          photo_url: photoUrl,
          music_track_id: musicTrackId,
          music_start_ms: musicStartMs,
          music_end_ms: musicEndMs,
          music_volume: musicVolume,
          visibility: payload.visibility || 'public',
          expires_at: expiresAt,
          created_at: nowIso
        })
        .select()
        .single();

      let finalStory = inserted;
      if (insertErr && typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          if (accessToken) {
            const resp = await fetch('/api/stories', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${accessToken}`
              },
              body: JSON.stringify({
                caption,
                photo_url: photoUrl,
                music_track_id: musicTrackId,
                music_start_ms: musicStartMs,
                music_end_ms: musicEndMs,
                music_volume: musicVolume,
                visibility: payload.visibility || 'public'
              })
            });
            if (resp.ok) {
              const json = await resp.json();
              if (json?.story) finalStory = json.story;
            }
          }
        } catch {}
      }

      if (!finalStory) {
        return { data: null, error: insertErr || { message: 'Não foi possível publicar o story.' } };
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('konecta-stories-updated', { detail: { story: finalStory } }));
      }

      return { data: wrapObject(finalStory), error: null };
    },

    async delete(storyId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      const { error } = await supabase
        .from('stories')
        .delete()
        .eq('id', storyId)
        .eq('author_id', user.id);

      if (!error && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('konecta-stories-updated', { detail: { id: storyId, deleted: true } }));
      }
      return { success: !error, error };
    },

    async recordView(storyId: string): Promise<any> {
      if (!storyId) return { success: false };
      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          const resp = await fetch(`/api/stories/${encodeURIComponent(storyId)}/view`, {
            method: 'POST',
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
          });
          if (resp.ok) return { success: true };
        } catch {}
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false };
      const { error } = await supabase
        .from('story_views')
        .upsert({ story_id: storyId, viewer_id: user.id, viewed_at: new Date().toISOString() }, { onConflict: 'story_id,viewer_id' });
      return { success: !error, error };
    },

    async getViews(storyId: string): Promise<any> {
      if (!storyId) return { data: [], error: null };
      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          const resp = await fetch(`/api/stories/${encodeURIComponent(storyId)}/views`, {
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
          });
          if (resp.ok) {
            const json = await resp.json();
            if (json?.success && Array.isArray(json.views)) {
              return { data: wrapArray(json.views), error: null };
            }
          }
        } catch {}
      }
      const { data, error } = await supabase
        .from('story_views')
        .select('viewer_id, viewed_at')
        .eq('story_id', storyId)
        .order('viewed_at', { ascending: false });
      return { data: wrapArray(data || []), error };
    },

    async getMyViewedIds(): Promise<string[]> {
      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          const resp = await fetch('/api/stories/my-viewed', {
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
          });
          if (resp.ok) {
            const json = await resp.json();
            if (json?.success && Array.isArray(json.viewedIds)) {
              return json.viewedIds;
            }
          }
        } catch {}
      }
      return [];
    }
  },

  communities: {
    async list(): Promise<any> {
      const { data: commRows, error } = await supabase
        .from('communities')
        .select('*, community_members(*)')
        .order('created_at', { ascending: false });

      if (error || !commRows) return { data: wrapArray([]), error };

      const formatted = commRows.map(c => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        owner_id: c.owner_id,
        avatar_url: c.avatar_url,
        cover_url: c.cover_url,
        visibility: c.visibility,
        image_url: c.avatar_url || c.cover_url || null,
        member_count: c.community_members?.length || 0,
        created_at: c.created_at,
        updated_at: c.updated_at
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async getById(id: string): Promise<any> {
      const { data, error } = await supabase
        .from('communities')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (!data) return { data: null, error };
      const formatted = {
        ...data,
        image_url: data.avatar_url || data.cover_url || null
      };
      return { data: wrapObject(formatted), error: null };
    },

    async getBySlug(slug: string): Promise<any> {
      const { data, error } = await supabase
        .from('communities')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      const formatted = data ? { ...data, image_url: data.avatar_url || data.cover_url || null } : null;
      return { data: wrapObject(formatted), error };
    },

    async create(data: { name: string; description: string; image_url?: string; cover_url?: string; visibility?: string }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        return { data: null, error: { message: 'Autenticação necessária para criar comunidade.' } };
      }

      const cleanName = (data.name || '').trim();
      const cleanDesc = (data.description || '').trim();
      if (!cleanName) {
        return { data: null, error: { message: 'Nome da comunidade é obrigatório.' } };
      }

      const baseSlug = cleanName
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'comunidade';
      const slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

      const { data: comm, error: commErr } = await supabase
        .from('communities')
        .insert({
          name: cleanName,
          slug,
          owner_id: user.id,
          description: cleanDesc,
          avatar_url: data.image_url || null,
          cover_url: data.cover_url || null,
          visibility: data.visibility || 'public',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (commErr || !comm) {
        console.error('Falha ao criar comunidade no Supabase:', commErr);
        return { data: null, error: commErr };
      }

      try {
        await supabase
          .from('community_members')
          .insert({
            community_id: comm.id,
            user_id: user.id,
            joined_at: new Date().toISOString()
          });
      } catch (err: any) {
        console.warn('Aviso ao associar owner em community_members:', err);
      }

      const formatted = {
        ...comm,
        image_url: comm.avatar_url,
        member_count: 1
      };

      return { data: wrapObject(formatted), error: null };
    },

    async update(id: string, data: any): Promise<any> {
      const payload: any = { updated_at: new Date().toISOString() };
      if (data.name !== undefined) payload.name = data.name;
      if (data.description !== undefined) payload.description = data.description;
      if (data.avatar_url !== undefined) payload.avatar_url = data.avatar_url;
      if (data.cover_url !== undefined) payload.cover_url = data.cover_url;
      if (data.visibility !== undefined) payload.visibility = data.visibility;

      const { error } = await supabase
        .from('communities')
        .update(payload)
        .eq('id', id);
      return { success: !error, error };
    },

    async join(communityId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      const { error } = await supabase.from('community_members').insert({
        community_id: communityId,
        user_id: user.id,
        joined_at: new Date().toISOString()
      });
      return { success: !error, error };
    },

    async leave(communityId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      const { error } = await supabase.from('community_members').delete().match({
        community_id: communityId,
        user_id: user.id
      });
      return { success: !error, error };
    },

    async getMembers(communityId: string): Promise<any> {
      const { data: members, error } = await supabase
        .from('community_members')
        .select('*')
        .eq('community_id', communityId);

      if (error || !members) return { data: wrapArray([]), error };

      const userIds = members.map(m => m.user_id);
      let profilesMap: Record<string, any> = {};

      if (userIds.length > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('*')
          .in('user_id', userIds);

        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      const formatted = members.map(m => ({
        ...m,
        profiles: profilesMap[m.user_id] || { id: m.user_id, full_name: 'Membro Konecta' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async getAnnouncements(communityId: string): Promise<any> {
      const { data, error } = await supabase
        .from('community_announcements')
        .select('*')
        .eq('community_id', communityId)
        .order('created_at', { ascending: false });

      if (error || !data) return { data: wrapArray([]), error };

      const authorIds = Array.from(new Set(data.map(a => a.author_id).filter(Boolean)));
      let profilesMap: Record<string, any> = {};

      if (authorIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', authorIds);
        (profs || []).forEach(p => { profilesMap[p.user_id] = { ...p, full_name: p.display_name }; });
      }

      const formatted = data.map(a => ({
        ...a,
        profiles: profilesMap[a.author_id] || { full_name: 'Administrador' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async createAnnouncement(communityId: string, title: string, body: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: 'Não autenticado' };

      const { data, error } = await supabase
        .from('community_announcements')
        .insert({
          community_id: communityId,
          author_id: user.id,
          title: title.trim(),
          body: body.trim(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    async getRules(communityId: string): Promise<any> {
      const { data, error } = await supabase
        .from('community_rules')
        .select('*')
        .eq('community_id', communityId)
        .order('position', { ascending: true });

      return { data: wrapArray(data || []), error };
    },

    async createRule(communityId: string, title: string, body: string, position = 0): Promise<any> {
      const { data, error } = await supabase
        .from('community_rules')
        .insert({
          community_id: communityId,
          title: title.trim(),
          body: body.trim(),
          position,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    async deleteRule(ruleId: string): Promise<any> {
      const { error } = await supabase
        .from('community_rules')
        .delete()
        .eq('id', ruleId);
      return { success: !error, error };
    },

    async getTabSettings(communityId: string): Promise<any> {
      const { data, error } = await supabase
        .from('community_tab_settings')
        .select('*')
        .eq('community_id', communityId)
        .order('position', { ascending: true });

      return { data: wrapArray(data || []), error };
    },

    async updateTabSetting(communityId: string, tabKey: string, isEnabled: boolean): Promise<any> {
      const { error } = await supabase
        .from('community_tab_settings')
        .upsert({
          community_id: communityId,
          tab_key: tabKey,
          is_enabled: isEnabled,
          updated_at: new Date().toISOString()
        }, { onConflict: 'community_id,tab_key' });

      return { success: !error, error };
    }
  },

  ideas: {
    async list(limit = 40, category?: string): Promise<any> {
      let query = supabase
        .from('ideas')
        .select('*, idea_votes(*), idea_comments(*)')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (category && category !== 'all') {
        query = query.eq('category', category);
      }

      const { data, error } = await query;
      if (error || !data) {
        // Fallback to posts if ideas empty
        return d1Client.posts.list(limit);
      }

      const authorIds = Array.from(new Set(data.map(i => i.author_id).filter(Boolean)));
      let profilesMap: Record<string, any> = {};

      if (authorIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', authorIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      const ideaShareCounts = await d1Client.shares.getCounts(
        'idea',
        data.map(i => i.id)
      );

      const formatted = data.map(item => ({
        id: item.id,
        title: item.title,
        description: item.description,
        category: item.category || 'Inovação',
        status: item.status || 'open',
        image_url: item.image_url || item.cover_url || null,
        user_id: item.author_id,
        author_id: item.author_id,
        votes_count: item.idea_votes?.length || 0,
        comments_count: item.idea_comments?.length || 0,
        shares_count: ideaShareCounts[item.id] || 0,
        created_at: item.created_at,
        profiles: profilesMap[item.author_id] || { id: item.author_id, full_name: 'Inovador Konecta' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async getById(id: string): Promise<any> {
      const { data, error } = await supabase
        .from('ideas')
        .select('*, idea_votes(*), idea_comments(*), idea_collaborators(*)')
        .eq('id', id)
        .maybeSingle();

      if (!data) return { data: null, error };

      let profile = null;
      if (data.author_id) {
        const { data: p } = await supabase.from('profiles').select('*').eq('user_id', data.author_id).maybeSingle();
        if (p) profile = { ...p, id: p.user_id, full_name: p.display_name };
      }

      const shareCount = await d1Client.shares.getCount('idea', data.id);

      const formatted = {
        ...data,
        votes_count: data.idea_votes?.length || 0,
        comments_count: data.idea_comments?.length || 0,
        shares_count: shareCount,
        collaborators_count: data.idea_collaborators?.length || 0,
        profiles: profile || { id: data.author_id, full_name: 'Inovador Konecta' }
      };

      return { data: wrapObject(formatted), error: null };
    },

    async create(data: { title: string; description: string; category?: string; status?: string }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const cleanTitle = (data.title || '').trim();
      const baseSlug = cleanTitle
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'ideia';
      const slug = `${baseSlug}-${Math.random().toString(36).substring(2, 8)}`;

      const { data: insertedData, error: insertError } = await supabase
        .from('ideas')
        .insert({
          author_id: user.id,
          title: cleanTitle,
          slug,
          summary: data.description?.trim().substring(0, 300) || '',
          description: data.description?.trim() || '',
          category: data.category || 'Inovação',
          status: 'submitted',
          visibility: 'public',
        })
        .select()
        .maybeSingle();

      if (insertError || !insertedData) return { data: null, error: insertError };

      const formatted = {
        id: insertedData.id,
        title: insertedData.title,
        description: insertedData.description,
        category: insertedData.category,
        status: insertedData.status,
        author_id: insertedData.author_id,
        user_id: insertedData.author_id,
        votes_count: 0,
        comments_count: 0,
        created_at: insertedData.created_at,
        profiles: { id: user.id, full_name: user.user_metadata?.full_name || 'Inovador Konecta' }
      };

      return { data: wrapObject(formatted), error: null };
    },

    async toggleVote(ideaId: string, isVoted: boolean): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      if (isVoted) {
        const { error } = await supabase.from('idea_votes').delete().match({
          idea_id: ideaId,
          user_id: user.id
        });
        return { success: !error, error };
      } else {
        const { error } = await supabase.from('idea_votes').insert({
          idea_id: ideaId,
          user_id: user.id,
          created_at: new Date().toISOString()
        });
        return { success: !error, error };
      }
    },

    async getComments(ideaId: string): Promise<any> {
      const { data: comments, error } = await supabase
        .from('idea_comments')
        .select('*')
        .eq('idea_id', ideaId)
        .order('created_at', { ascending: true });

      if (error || !comments) return { data: wrapArray([]), error };

      const authorIds = Array.from(new Set(comments.map(c => c.author_id).filter(Boolean)));
      let profilesMap: Record<string, any> = {};

      if (authorIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', authorIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      const formatted = comments.map((c: any) => ({
        id: c.id,
        idea_id: c.idea_id,
        author_id: c.author_id,
        parent_comment_id: c.parent_comment_id || null,
        content: c.body,
        body: c.body,
        created_at: c.created_at,
        profiles: profilesMap[c.author_id] || { id: c.author_id, full_name: 'Membro Konecta' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async addComment(ideaId: string, text: string, parentCommentId?: string | null): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const payload: Record<string, any> = {
        idea_id: ideaId,
        author_id: user.id,
        body: text.trim(),
        created_at: new Date().toISOString()
      };
      if (parentCommentId) {
        payload.parent_comment_id = parentCommentId;
      }

      let { data: newComment, error } = await supabase
        .from('idea_comments')
        .insert(payload)
        .select()
        .single();

      if (error && parentCommentId && /parent_comment_id/i.test(String(error.message || ''))) {
        const retry = await supabase
          .from('idea_comments')
          .insert({
            idea_id: ideaId,
            author_id: user.id,
            body: text.trim(),
            created_at: new Date().toISOString()
          })
          .select()
          .single();
        newComment = retry.data;
        error = retry.error;
      }

      if (error || !newComment) return { data: null, error };

      const { data: profile } = await supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle();

      const formatted = {
        id: newComment.id,
        idea_id: newComment.idea_id,
        author_id: newComment.author_id,
        parent_comment_id: newComment.parent_comment_id || parentCommentId || null,
        content: newComment.body,
        body: newComment.body,
        created_at: newComment.created_at,
        profiles: profile ? { ...profile, full_name: profile.display_name } : { full_name: 'Membro Konecta' }
      };

      return { data: wrapObject(formatted), error: null };
    },

    async getCollaborators(ideaId: string): Promise<any> {
      const { data, error } = await supabase
        .from('idea_collaborators')
        .select('*')
        .eq('idea_id', ideaId);

      if (error || !data) return { data: wrapArray([]), error };

      const userIds = data.map(c => c.user_id);
      let profilesMap: Record<string, any> = {};

      if (userIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', userIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, full_name: p.display_name };
        });
      }

      const formatted = data.map(c => ({
        ...c,
        profiles: profilesMap[c.user_id] || { full_name: 'Colaborador' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async addCollaborator(ideaId: string, targetUserId: string): Promise<any> {
      const { error } = await supabase.from('idea_collaborators').insert({
        idea_id: ideaId,
        user_id: targetUserId
      });
      return { success: !error, error };
    },

    async update(ideaId: string, data: { title?: string; description?: string; category?: string }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      const payload: any = { updated_at: new Date().toISOString() };
      if (data.title !== undefined) {
        payload.title = data.title.trim();
        payload.summary = (data.description || '').trim().substring(0, 300);
      }
      if (data.description !== undefined) {
        payload.description = data.description.trim();
        if (!payload.summary) payload.summary = data.description.trim().substring(0, 300);
      }
      if (data.category !== undefined) payload.category = data.category;

      const { data: updated, error } = await supabase
        .from('ideas')
        .update(payload)
        .match({ id: ideaId, author_id: user.id })
        .select()
        .single();

      return { success: !error, data: updated ? wrapObject(updated) : null, error };
    },

    async delete(ideaId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      await supabase.from('idea_votes').delete().eq('idea_id', ideaId);
      await supabase.from('idea_comments').delete().eq('idea_id', ideaId);
      await supabase.from('idea_collaborators').delete().eq('idea_id', ideaId);

      const { error } = await supabase
        .from('ideas')
        .delete()
        .match({ id: ideaId, author_id: user.id });

      return { success: !error, error };
    }
  },

  challenges: {
    async list(): Promise<any> {
      const res = await d1Client.events.list();
      const items = res.data?.data || res.data || [];
      const formatted = items.map((ev: any) => ({
        id: ev.id,
        title: ev.title,
        description: ev.description,
        category: 'Inovação',
        status: 'open',
        user_id: ev.organizer_id,
        participants_count: ev.participant_count || 0,
        created_at: ev.created_at
      }));
      return { data: wrapArray(formatted), error: null };
    },

    async create(data: any): Promise<any> {
      return d1Client.events.create({
        title: data.title,
        description: data.description,
        date: data.deadline || new Date().toISOString()
      });
    },

    async join(challengeId: string): Promise<any> {
      return d1Client.events.join(challengeId);
    },

    async leave(challengeId: string): Promise<any> {
      return d1Client.events.leave(challengeId);
    }
  },

  projects: {
    async list(category?: string): Promise<any> {
      let query = supabase
        .from('projects')
        .select('*, project_members(*), project_tasks(*), project_followers(*)')
        .order('created_at', { ascending: false });

      if (category && category !== 'all') {
        query = query.eq('category', category);
      }

      const { data: rows, error } = await query;
      if (error || !rows) return { data: wrapArray([]), error };

      const ownerIds = Array.from(new Set(rows.map(p => p.owner_id).filter(Boolean)));
      let profilesMap: Record<string, any> = {};

      if (ownerIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', ownerIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      const formatted = rows.map(p => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        description: p.description,
        status: p.status || 'active',
        category: p.category || 'Geral',
        visibility: p.visibility || 'public',
        cover_url: p.cover_url || null,
        image_url: p.cover_url || null,
        owner_id: p.owner_id,
        leader_id: p.owner_id,
        created_at: p.created_at,
        updated_at: p.updated_at,
        members_count: p.project_members?.length || 0,
        tasks_count: p.project_tasks?.length || 0,
        followers_count: p.project_followers?.length || 0,
        profiles: profilesMap[p.owner_id] || { id: p.owner_id, full_name: 'Líder do Projeto' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async getById(id: string): Promise<any> {
      const { data, error } = await supabase
        .from('projects')
        .select('*, project_members(*), project_tasks(*), project_milestones(*), project_followers(*)')
        .eq('id', id)
        .maybeSingle();

      if (!data) return { data: null, error };

      let ownerProfile = null;
      if (data.owner_id) {
        const { data: p } = await supabase.from('profiles').select('*').eq('user_id', data.owner_id).maybeSingle();
        if (p) ownerProfile = { ...p, id: p.user_id, full_name: p.display_name };
      }

      const formatted = {
        ...data,
        leader_id: data.owner_id,
        image_url: data.cover_url,
        members_count: data.project_members?.length || 0,
        tasks_count: data.project_tasks?.length || 0,
        followers_count: data.project_followers?.length || 0,
        profiles: ownerProfile || { id: data.owner_id, full_name: 'Líder do Projeto' }
      };

      return { data: wrapObject(formatted), error: null };
    },

    async create(data: { title: string; description: string; category?: string; visibility?: string; cover_url?: string }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const cleanTitle = (data.title || '').trim();
      const baseSlug = cleanTitle
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'projeto';
      const slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

      const { data: created, error } = await supabase
        .from('projects')
        .insert({
          title: cleanTitle,
          slug,
          description: data.description?.trim() || '',
          category: data.category || 'Geral',
          visibility: data.visibility || 'public',
          cover_url: data.cover_url || null,
          status: 'active',
          owner_id: user.id,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error || !created) return { data: null, error };

      // Add owner as first member
      try {
        await supabase.from('project_members').insert({
          project_id: created.id,
          user_id: user.id,
          joined_at: new Date().toISOString()
        });
      } catch (e) {}

      const formatted = {
        ...created,
        leader_id: created.owner_id,
        image_url: created.cover_url,
        members_count: 1,
        tasks_count: 0
      };

      return { data: wrapObject(formatted), error: null };
    },

    async update(id: string, data: any): Promise<any> {
      const payload: any = { updated_at: new Date().toISOString() };
      if (data.title !== undefined) payload.title = data.title;
      if (data.description !== undefined) payload.description = data.description;
      if (data.category !== undefined) payload.category = data.category;
      if (data.status !== undefined) payload.status = data.status;
      if (data.visibility !== undefined) payload.visibility = data.visibility;
      if (data.cover_url !== undefined) payload.cover_url = data.cover_url;

      const { error } = await supabase.from('projects').update(payload).eq('id', id);
      return { success: !error, error };
    },

    async join(projectId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      const { error } = await supabase.from('project_members').insert({
        project_id: projectId,
        user_id: user.id,
        joined_at: new Date().toISOString()
      });
      return { success: !error, error };
    },

    async leave(projectId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      const { error } = await supabase.from('project_members').delete().match({
        project_id: projectId,
        user_id: user.id
      });
      return { success: !error, error };
    },

    async getMembers(projectId: string): Promise<any> {
      const { data: members, error } = await supabase
        .from('project_members')
        .select('*')
        .eq('project_id', projectId);

      if (error || !members) return { data: wrapArray([]), error };

      const userIds = members.map(m => m.user_id);
      let profilesMap: Record<string, any> = {};

      if (userIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', userIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      const formatted = members.map(m => ({
        ...m,
        id: `${m.project_id}_${m.user_id}`,
        profiles: profilesMap[m.user_id] || { id: m.user_id, full_name: 'Membro do Projeto' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async apply(projectId: string, payload: { message: string; skills: string[] }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const { data, error } = await supabase
        .from('project_applications')
        .insert({
          project_id: projectId,
          applicant_id: user.id,
          message: payload.message.trim(),
          skills: payload.skills || [],
          status: 'pending',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error) {
        if (error.code === '23505') {
          return { data: null, error: { message: 'Já tens uma candidatura pendente para este projeto.' } };
        }
        return { data: null, error };
      }

      return { data: wrapObject(data), error: null };
    },

    async getApplications(projectId: string): Promise<any> {
      const { data, error } = await supabase
        .from('project_applications')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error || !data) return { data: wrapArray([]), error };

      const applicantIds = Array.from(new Set(data.map(a => a.applicant_id).filter(Boolean)));
      let profilesMap: Record<string, any> = {};
      if (applicantIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', applicantIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      const formatted = data.map(a => ({
        ...a,
        profiles: profilesMap[a.applicant_id] || { id: a.applicant_id, full_name: 'Inovador Konecta' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async updateApplicationStatus(applicationId: string, status: 'accepted' | 'rejected' | 'withdrawn'): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      const { error } = await supabase
        .from('project_applications')
        .update({
          status,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', applicationId);

      if (error) return { success: false, error };

      return { success: true, error: null };
    },

    async getMyApplications(): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: wrapArray([]), error: null };

      const { data, error } = await supabase
        .from('project_applications')
        .select('*, projects(*)')
        .eq('applicant_id', user.id)
        .order('created_at', { ascending: false });

      return { data: wrapArray(data || []), error };
    },

    async convertIdeaToProject(ideaId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: 'Não autenticado' };

      const { data: idea, error: ideaErr } = await supabase
        .from('ideas')
        .select('*')
        .eq('id', ideaId)
        .maybeSingle();

      if (ideaErr || !idea) return { data: null, error: 'Ideia não encontrada' };

      const res = await d1Client.projects.create({
        title: idea.title,
        description: idea.description,
        category: idea.category || 'Inovação'
      });

      return res;
    },

    async getTasks(projectId: string): Promise<any> {
      const { data, error } = await supabase
        .from('project_tasks')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true });

      return { data: wrapArray(data || []), error };
    },

    async createTask(projectId: string, title: string, description?: string): Promise<any> {
      const { data, error } = await supabase
        .from('project_tasks')
        .insert({
          project_id: projectId,
          title: title.trim(),
          description: description?.trim() || null,
          status: 'todo',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    async updateTask(taskId: string, payload: any): Promise<any> {
      const updateData: any = { updated_at: new Date().toISOString() };
      if (payload.status !== undefined) updateData.status = payload.status;
      if (payload.title !== undefined) updateData.title = payload.title;
      if (payload.description !== undefined) updateData.description = payload.description;

      const { data, error } = await supabase
        .from('project_tasks')
        .update(updateData)
        .eq('id', taskId)
        .select()
        .maybeSingle();

      return { data: wrapObject(data), error };
    },

    async deleteTask(taskId: string): Promise<any> {
      const { error } = await supabase.from('project_tasks').delete().eq('id', taskId);
      return { success: !error, error };
    },

    async getMilestones(projectId: string): Promise<any> {
      const { data, error } = await supabase
        .from('project_milestones')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true });

      return { data: wrapArray(data || []), error };
    },

    async createMilestone(projectId: string, payload: { title: string; description?: string; due_date?: string }): Promise<any> {
      const { data, error } = await supabase
        .from('project_milestones')
        .insert({
          project_id: projectId,
          title: payload.title.trim(),
          description: payload.description?.trim() || null,
          due_date: payload.due_date || null,
          status: 'pending',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    async updateMilestone(milestoneId: string, payload: any): Promise<any> {
      const updateData: any = { updated_at: new Date().toISOString() };
      if (payload.status !== undefined) updateData.status = payload.status;
      if (payload.title !== undefined) updateData.title = payload.title;

      const { data, error } = await supabase
        .from('project_milestones')
        .update(updateData)
        .eq('id', milestoneId)
        .select()
        .maybeSingle();

      return { data: wrapObject(data), error };
    },

    // Feed do projeto (project_updates)
    async getUpdates(projectId: string): Promise<any> {
      const { data, error } = await supabase
        .from('project_updates')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error || !data) return { data: wrapArray([]), error };

      const authorIds = Array.from(new Set(data.map(u => u.author_id).filter(Boolean)));
      let profilesMap: Record<string, any> = {};

      if (authorIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', authorIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, full_name: p.display_name };
        });
      }

      const formatted = data.map(u => ({
        ...u,
        profiles: profilesMap[u.author_id] || { full_name: 'Líder do Projeto' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async createUpdate(projectId: string, payload: { title: string; body: string }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const { data, error } = await supabase
        .from('project_updates')
        .insert({
          project_id: projectId,
          author_id: user.id,
          title: payload.title.trim(),
          body: payload.body.trim(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    // Discussões do projeto (project_comments)
    async getComments(projectId: string): Promise<any> {
      const { data, error } = await supabase
        .from('project_comments')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true });

      if (error || !data) return { data: wrapArray([]), error };

      const authorIds = Array.from(new Set(data.map(c => c.author_id).filter(Boolean)));
      let profilesMap: Record<string, any> = {};

      if (authorIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', authorIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, full_name: p.display_name };
        });
      }

      const formatted = data.map(c => ({
        ...c,
        profiles: profilesMap[c.author_id] || { full_name: 'Membro Konecta' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async addComment(projectId: string, body: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const { data, error } = await supabase
        .from('project_comments')
        .insert({
          project_id: projectId,
          author_id: user.id,
          body: body.trim(),
          created_at: new Date().toISOString()
        })
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    // Anexos (project_attachments)
    async getAttachments(projectId: string): Promise<any> {
      const { data, error } = await supabase
        .from('project_attachments')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      return { data: wrapArray(data || []), error };
    },

    async addAttachment(projectId: string, fileUrl: string): Promise<any> {
      const { data, error } = await supabase
        .from('project_attachments')
        .insert({
          project_id: projectId,
          file_url: fileUrl,
          created_at: new Date().toISOString()
        })
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    // Seguidores (project_followers)
    async toggleFollow(projectId: string, isFollowing: boolean): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      if (isFollowing) {
        const { error } = await supabase.from('project_followers').delete().match({
          project_id: projectId,
          user_id: user.id
        });
        return { success: !error, error };
      } else {
        const { error } = await supabase.from('project_followers').insert({
          project_id: projectId,
          user_id: user.id,
          created_at: new Date().toISOString()
        });
        return { success: !error, error };
      }
    },

    async isFollowing(projectId: string): Promise<boolean> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return false;

      const { data } = await supabase
        .from('project_followers')
        .select('project_id')
        .match({ project_id: projectId, user_id: user.id })
        .maybeSingle();

      return !!data;
    }
  },

  reels: {
    async list(limit = 20, userId?: string): Promise<any> {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const params = new URLSearchParams({ limit: String(limit) });
          if (userId) params.set('userId', userId);
          const resp = await fetch(`/api/reels/public?${params.toString()}`, {
            cache: 'no-store',
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
          });
          if (resp.ok) {
            const json = await resp.json();
            if (json?.success && Array.isArray(json.reels)) {
              return { data: wrapArray(json.reels), error: null };
            }
          }
        } catch {
          // Fall back to direct Supabase query below
        }
      }

      const { data: { user } } = await supabase.auth.getUser();
      const currentUserId = user?.id;

      const statusOrFilter = currentUserId
        ? `status.is.null,status.eq.published,status.eq.approved,and(status.eq.review,author_id.eq.${currentUserId})`
        : `status.is.null,status.eq.published,status.eq.approved`;

      let query = supabase
        .from('reels')
        .select('*, reel_comments(*), reel_reactions(*), reel_saves(*), reel_music_uses(*, music_tracks(*))')
        .or(statusOrFilter)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (userId) {
        query = query.eq('author_id', userId);
      }

      const { data, error } = await query;

      if (error || !data) return { data: wrapArray([]), error };

      const visibleReels = data.filter((r: any) => {
        const st = String(r.status || '').toLowerCase();
        if (st === 'removed' || st === 'rejected' || st === 'blocked') return false;
        if ((st === 'review' || st === 'pending' || st === 'draft') && r.author_id !== currentUserId) return false;
        return true;
      });

      const authorIds = Array.from(new Set(visibleReels.map(r => r.author_id).filter(Boolean)));
      let profilesMap: Record<string, any> = {};

      if (authorIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', authorIds);
        (profs || []).forEach(p => {
          const realName = p.display_name || p.full_name || p.username || 'Criador Konecta';
          const profId = p.user_id || p.id;
          const mapped = { ...p, id: profId, user_id: profId, full_name: realName, display_name: realName };
          if (p.user_id) profilesMap[p.user_id] = mapped;
          if (p.id) profilesMap[p.id] = mapped;
        });
      }

      const reelShareCounts = await d1Client.shares.getCounts(
        'reel',
        visibleReels.map(r => r.id)
      );

      const formatted = visibleReels.map(r => {
        const rawUses = Array.isArray(r.reel_music_uses)
          ? [...r.reel_music_uses].sort((a: any, b: any) =>
              new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
            )
          : r.reel_music_uses
            ? [r.reel_music_uses]
            : [];
        const musicUse = rawUses[0] || null;
        const trackObj = musicUse?.music_tracks 
          ? (Array.isArray(musicUse.music_tracks) ? musicUse.music_tracks[0] : musicUse.music_tracks) 
          : null;

        return {
          id: r.id,
          author_id: r.author_id,
          cloudinary_public_id: r.cloudinary_public_id,
          storage_provider: r.storage_provider || (isR2MediaUrl(r.video_url) ? 'r2' : 'cloudinary'),
          storage_key: r.storage_key || r.cloudinary_public_id || null,
          caption: r.caption,
          video_url: r.video_url,
          thumbnail_url: r.thumbnail_url,
          format: r.format,
          width: r.width,
          height: r.height,
          visibility: r.visibility,
          status: r.status,
          created_at: r.created_at,
          likes_count: r.reel_reactions?.length || 0,
          comments_count: Array.isArray(r.reel_comments)
            ? r.reel_comments.filter((c: any) => c.status !== 'removed').length
            : 0,
          saves_count: r.reel_saves?.length || 0,
          shares_count: reelShareCounts[r.id] || 0,
          is_liked: currentUserId ? (r.reel_reactions || []).some((rx: any) => rx.user_id === currentUserId) : false,
          is_saved: currentUserId ? (r.reel_saves || []).some((s: any) => s.user_id === currentUserId) : false,
          profiles: profilesMap[r.author_id] || { id: r.author_id, full_name: 'Criador Konecta' },
          music_info: musicUse && trackObj ? {
            track: trackObj,
            settings: {
              startMs: musicUse.start_ms || 0,
              endMs: musicUse.end_ms || 0,
              musicVolume: musicUse.music_volume ?? 0.8,
              originalVolume: musicUse.original_audio_volume ?? 1
            }
          } : null
        };
      });

      return { data: wrapArray(formatted), error: null };
    },

    async create(payload: {
      cloudinary_public_id: string;
      video_url: string;
      caption?: string;
      thumbnail_url?: string;
      format?: string;
      width?: number;
      height?: number;
      duration_seconds?: number;
      bytes?: number;
      visibility?: string;
      status?: string;
      music?: {
        track_id: string;
        start_ms: number;
        end_ms: number;
        music_volume: number;
        original_audio_volume: number;
      };
    }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      if (!payload.cloudinary_public_id || !payload.video_url) {
        return { data: null, error: { message: 'Vídeo é obrigatório.' } };
      }
      if (!isAllowedKonectaMediaUrl(payload.video_url)) {
        return { data: null, error: { message: 'O ficheiro de vídeo não possui um URL de armazenamento válido.' } };
      }

      const reelId = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const storageProvider = isR2MediaUrl(payload.video_url) ? 'r2' : 'cloudinary';
      const storageKey = payload.cloudinary_public_id;
      const rawThumb = typeof payload.thumbnail_url === 'string' ? payload.thumbnail_url.trim() : '';
      const thumbLooksLikeVideo =
        /\.(mp4|webm|mov|m4v|mkv|3gp|3g2)(\?|$)/i.test(rawThumb) ||
        rawThumb.includes('/video/upload/') ||
        /\/konecta\/reels\/videos\//i.test(rawThumb);
      const safeThumbnailUrl =
        rawThumb && !thumbLooksLikeVideo
          ? rawThumb
          : storageProvider === 'r2'
            ? null
            : cldVideoPoster(payload.video_url, 540) || null;

      const { data, error } = await supabase
        .from('reels')
        .insert({
          id: reelId,
          author_id: user.id,
          cloudinary_public_id: payload.cloudinary_public_id,
          storage_provider: storageProvider,
          storage_key: storageKey,
          video_url: payload.video_url,
          caption: payload.caption || '',
          thumbnail_url: safeThumbnailUrl,
          format: payload.format || 'mp4',
          width: payload.width || null,
          height: payload.height || null,
          duration_seconds: payload.duration_seconds || null,
          bytes: payload.bytes || null,
          visibility: payload.visibility || 'public',
          status: 'published',
          created_at: nowIso,
          updated_at: nowIso
        })
        .select()
        .single();

      if (error || !data) {
        console.error('Error inserting reel in Supabase:', error);
        return { data: null, error };
      }

      // Link music immediately on DB before finalize/broadcast so subscribers never see a music-less frame
      if (payload.music?.track_id) {
        const musicRow = {
          reel_id: reelId,
          track_id: payload.music.track_id,
          start_ms: Math.max(0, payload.music.start_ms || 0),
          end_ms: payload.music.end_ms > (payload.music.start_ms || 0)
            ? payload.music.end_ms
            : (payload.music.start_ms || 0) + 30000,
          music_volume: payload.music.music_volume ?? 0.85,
          original_audio_volume: payload.music.original_audio_volume ?? 0.2,
          created_by: user.id,
          created_at: nowIso
        };
        const { error: musicErr } = await supabase.from('reel_music_uses').insert(musicRow);
        if (musicErr) {
          console.warn('Primeira tentativa de associar música ao reel falhou, a tentar novamente:', musicErr.message);
          const { error: retryErr } = await supabase.from('reel_music_uses').insert(musicRow);
          if (retryErr) {
            console.error('Erro ao persistir reel_music_uses:', retryErr.message);
          }
        }
      }

      // Vídeos e Reels são publicados de imediato sem passar pela moderação
      let finalStatus: string = 'published';
      let finalVisibility: string = data.visibility || payload.visibility || 'public';

      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          if (accessToken) {
            const finResp = await fetch('/api/reels/finalize', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${accessToken}`
              },
              body: JSON.stringify({
                reelId,
                modDecision: 'allow',
                modUnavailable: false,
                musicTrackId: payload.music?.track_id,
                musicSettings: payload.music,
                storageProvider,
                storageKey
              })
            });
            if (finResp.ok) {
              const finJson = await finResp.json();
              if (finJson?.reel?.status) finalStatus = finJson.reel.status;
              if (finJson?.reel?.visibility) finalVisibility = finJson.reel.visibility;
            }
          }
        } catch {
          // Fallback readback below
        }
      }

      if (data.status && data.status !== 'published') {
        try {
          await supabase
            .from('reels')
            .update({
              status: 'published',
              visibility: finalVisibility,
              updated_at: new Date().toISOString()
            })
            .eq('id', reelId);
        } catch {}
      }

      const { data: verifiedReel } = await supabase
        .from('reels')
        .select('status, visibility, video_url, thumbnail_url, storage_provider, storage_key, format, width, height, duration_seconds, bytes')
        .eq('id', reelId)
        .maybeSingle();
      if (verifiedReel?.status && !['removed', 'rejected', 'blocked'].includes(verifiedReel.status)) {
        finalStatus = verifiedReel.status === 'review' ? 'published' : verifiedReel.status;
      }
      if (verifiedReel?.visibility) finalVisibility = verifiedReel.visibility;

      const { data: profile } = await supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle();

      const formatted = {
        ...data,
        video_url: verifiedReel?.video_url || data.video_url,
        thumbnail_url: verifiedReel?.thumbnail_url || data.thumbnail_url,
        format: verifiedReel?.format || data.format,
        width: verifiedReel?.width ?? data.width,
        height: verifiedReel?.height ?? data.height,
        duration_seconds: verifiedReel?.duration_seconds ?? data.duration_seconds,
        bytes: verifiedReel?.bytes ?? data.bytes,
        storage_provider: verifiedReel?.storage_provider || (data as any).storage_provider || storageProvider,
        storage_key: verifiedReel?.storage_key || (data as any).storage_key || storageKey,
        status: finalStatus,
        visibility: finalVisibility,
        likes_count: 0,
        comments_count: 0,
        saves_count: 0,
        is_liked: false,
        is_saved: false,
        profiles: profile
          ? { ...profile, id: profile.user_id, full_name: profile.display_name }
          : {
              id: user.id,
              user_id: user.id,
              full_name: user.user_metadata?.full_name || 'Criador Konecta',
              display_name: user.user_metadata?.full_name || 'Criador Konecta',
              avatar_url: user.user_metadata?.avatar_url || null
            }
      };

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('konecta-reels-updated', { detail: { reel: formatted } }));
      }

      return {
        data: wrapObject(formatted),
        error: null
      };
    },

    async toggleReaction(reelId: string, _isLiked?: boolean): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };
      if (!reelId) return { success: false, error: 'Vídeo inválido.' };

      // reel_reactions também usa chave composta (reel_id, user_id), sem coluna id.
      const { data: existing, error: lookupError } = await supabase
        .from('reel_reactions')
        .select('reel_id')
        .eq('reel_id', reelId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (lookupError) return { success: false, error: lookupError };

      if (existing) {
        const { error } = await supabase.from('reel_reactions').delete().match({
          reel_id: reelId,
          user_id: user.id
        });
        return { success: !error, liked: false, error };
      }

      const { error } = await supabase.from('reel_reactions').insert({
        reel_id: reelId,
        user_id: user.id,
        reaction: 'like',
      });
      return { success: !error, liked: !error, error };
    },

    async getComments(reelId: string): Promise<any> {
      const { data, error } = await supabase
        .from('reel_comments')
        .select('*')
        .eq('reel_id', reelId)
        .order('created_at', { ascending: true });

      if (error || !data) return { data: wrapArray([]), error };

      const authorIds = Array.from(new Set(data.map(c => c.author_id).filter(Boolean)));
      let profilesMap: Record<string, any> = {};

      if (authorIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', authorIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, full_name: p.display_name };
        });
      }

      const formatted = data.map(c => ({
        ...c,
        content: c.body,
        profiles: profilesMap[c.author_id] || { full_name: 'Membro Konecta' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async addComment(reelId: string, body: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const mod = await moderateContent({
        contentType: 'reel_comment',
        text: body.trim()
      });

      if (mod.decision === 'block' || (mod.decision === 'review' && !mod.unavailable)) {
        return { data: null, error: { message: mod.message || 'Comentário não permitido por motivos de segurança.' } };
      }

      const { data, error } = await supabase
        .from('reel_comments')
        .insert({
          id: mod.contentId,
          reel_id: reelId,
          author_id: user.id,
          body: body.trim(),
          created_at: new Date().toISOString()
        })
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    async toggleSave(reelId: string, isSaved: boolean): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      if (isSaved) {
        const { error } = await supabase.from('reel_saves').delete().match({
          reel_id: reelId,
          user_id: user.id
        });
        return { success: !error, error };
      } else {
        const { error } = await supabase.from('reel_saves').insert({
          reel_id: reelId,
          user_id: user.id,
          created_at: new Date().toISOString()
        });
        return { success: !error, error };
      }
    },

    async delete(reelId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      // 1. Try secure server-side deletion endpoint with user token first
      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const token = sessionData?.session?.access_token;
          const resp = await fetch(`/api/reels/${encodeURIComponent(reelId)}`, {
            method: 'DELETE',
            headers: token ? { Authorization: `Bearer ${token}` } : {}
          });
          if (resp.ok) {
            const json = await resp.json();
            if (json?.success) {
              window.dispatchEvent(new CustomEvent('konecta-reels-updated', { detail: { id: reelId, deleted: true } }));
              return { success: true, error: null };
            }
          }
        } catch {
          // Fall back to direct Supabase query below
        }
      }

      const isAdminUser = await d1Client.isAdmin();

      // Check author authorization if not admin
      if (!isAdminUser) {
        const { data: checkReel } = await supabase
          .from('reels')
          .select('id, author_id')
          .eq('id', reelId)
          .maybeSingle();

        if (checkReel && checkReel.author_id !== user.id) {
          return { success: false, error: 'Não tens permissão para eliminar este reel.' };
        }
      }

      // 2. Delete dependent rows first
      try {
        await Promise.allSettled([
          supabase.from('reel_reactions').delete().eq('reel_id', reelId),
          supabase.from('reel_comments').delete().eq('reel_id', reelId),
          supabase.from('reel_saves').delete().eq('reel_id', reelId),
          supabase.from('reel_music_uses').delete().eq('reel_id', reelId),
          supabase.from('platform_pins').delete().match({ content_type: 'reel', content_id: reelId })
        ]);
      } catch (depErr) {
        console.warn('Aviso ao eliminar relações dependentes do reel:', depErr);
      }

      // 3. Try hard delete
      let query = supabase.from('reels').delete().eq('id', reelId);
      if (!isAdminUser) {
        query = query.eq('author_id', user.id);
      }

      const { error } = await query;
      if (error) {
        // Fallback: soft delete so it disappears from reels feed and profile
        const { error: softErr } = await supabase
          .from('reels')
          .update({
            status: 'removed',
            visibility: 'private',
            updated_at: new Date().toISOString()
          })
          .eq('id', reelId);

        if (softErr) {
          console.error('Erro ao eliminar reel:', error);
          return { success: false, error: error.message || softErr.message || error };
        }
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('konecta-reels-updated', { detail: { id: reelId, deleted: true } }));
      }

      return { success: true, error: null };
    }
  },

  events: {
    async list(filter?: { event_type?: string; format?: string; category?: string; search?: string }): Promise<any> {
      let query = supabase
        .from('events')
        .select('*, event_attendees(*)')
        .order('starts_at', { ascending: true });

      if (filter?.event_type) {
        query = query.eq('event_type', filter.event_type);
      }
      if (filter?.format) {
        query = query.eq('format', filter.format);
      }
      if (filter?.category && filter.category !== 'all') {
        query = query.eq('category', filter.category);
      }

      const { data: eventRows, error } = await query;
      if (error || !eventRows) return { data: wrapArray([]), error };

      const organizerIds = Array.from(new Set(eventRows.map(e => e.organizer_id).filter(Boolean)));
      let profilesMap: Record<string, any> = {};
      if (organizerIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', organizerIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      let filtered = eventRows;
      if (filter?.search) {
        const q = filter.search.toLowerCase();
        filtered = eventRows.filter(e => 
          e.title?.toLowerCase().includes(q) || 
          e.description?.toLowerCase().includes(q) ||
          e.venue?.toLowerCase().includes(q)
        );
      }

      const formatted = filtered.map(ev => ({
        id: ev.id,
        title: ev.title,
        description: ev.description,
        starts_at: ev.starts_at,
        ends_at: ev.ends_at,
        date: ev.starts_at,
        venue: ev.venue || ev.location || 'Luanda / Híbrido',
        online_url: ev.online_url,
        format: ev.format || 'presencial',
        event_type: ev.event_type || 'event',
        capacity: ev.capacity || 100,
        category: ev.category || 'Inovação',
        requirements: ev.requirements,
        agenda: ev.agenda,
        certificate_available: ev.certificate_available || false,
        status: ev.status || 'published',
        visibility: ev.visibility || 'public',
        cover_photo_url: ev.cover_photo_url || ev.image_url,
        image_url: ev.cover_photo_url || ev.image_url,
        organizer_id: ev.organizer_id,
        community_id: ev.community_id,
        participant_count: (ev.event_attendees || []).filter((a: any) => a.response === 'going').length || ev.event_attendees?.length || 0,
        attendees: ev.event_attendees || [],
        profiles: profilesMap[ev.organizer_id] || { id: ev.organizer_id, full_name: 'Organizador Konecta' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async getById(id: string): Promise<any> {
      const { data: ev, error } = await supabase
        .from('events')
        .select('*, event_attendees(*)')
        .eq('id', id)
        .maybeSingle();

      if (error || !ev) return { data: null, error };

      let profile = null;
      if (ev.organizer_id) {
        const { data: p } = await supabase.from('profiles').select('*').eq('user_id', ev.organizer_id).maybeSingle();
        if (p) profile = { ...p, id: p.user_id, full_name: p.display_name };
      }

      const formatted = {
        ...ev,
        date: ev.starts_at,
        venue: ev.venue || 'Luanda',
        image_url: ev.cover_photo_url || ev.image_url,
        participant_count: (ev.event_attendees || []).filter((a: any) => a.response === 'going').length || ev.event_attendees?.length || 0,
        profiles: profile || { id: ev.organizer_id, full_name: 'Organizador Konecta' }
      };

      return { data: wrapObject(formatted), error: null };
    },

    async create(data: {
      title: string;
      description: string;
      starts_at: string;
      ends_at?: string;
      venue?: string;
      online_url?: string;
      format?: string;
      event_type?: string;
      capacity?: number;
      category?: string;
      requirements?: string;
      agenda?: string;
      certificate_available?: boolean;
      visibility?: string;
      cover_photo_url?: string;
      community_id?: string;
    }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const { data: newEvent, error } = await supabase
        .from('events')
        .insert({
          title: data.title.trim(),
          description: data.description.trim(),
          starts_at: data.starts_at,
          ends_at: data.ends_at || data.starts_at,
          venue: data.venue?.trim() || 'Luanda',
          online_url: data.online_url?.trim() || null,
          format: data.format || 'presencial',
          event_type: data.event_type || 'event',
          capacity: data.capacity || 100,
          category: data.category || 'Inovação',
          requirements: data.requirements?.trim() || null,
          agenda: data.agenda?.trim() || null,
          certificate_available: !!data.certificate_available,
          visibility: data.visibility || 'public',
          cover_photo_url: data.cover_photo_url || null,
          community_id: data.community_id || null,
          organizer_id: user.id,
          status: 'scheduled',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (newEvent) {
        // Automatically join organizer as going
        try {
          await supabase.from('event_attendees').insert({
            event_id: newEvent.id,
            user_id: user.id,
            response: 'going',
            responded_at: new Date().toISOString()
          });
        } catch (e) {}
      }

      return { data: wrapObject(newEvent), error };
    },

    async update(id: string, payload: any): Promise<any> {
      const updateData: any = { updated_at: new Date().toISOString() };
      if (payload.title !== undefined) updateData.title = payload.title;
      if (payload.description !== undefined) updateData.description = payload.description;
      if (payload.starts_at !== undefined) updateData.starts_at = payload.starts_at;
      if (payload.ends_at !== undefined) updateData.ends_at = payload.ends_at;
      if (payload.venue !== undefined) updateData.venue = payload.venue;
      if (payload.online_url !== undefined) updateData.online_url = payload.online_url;
      if (payload.format !== undefined) updateData.format = payload.format;
      if (payload.capacity !== undefined) updateData.capacity = payload.capacity;
      if (payload.category !== undefined) updateData.category = payload.category;
      if (payload.requirements !== undefined) updateData.requirements = payload.requirements;
      if (payload.agenda !== undefined) updateData.agenda = payload.agenda;
      if (payload.certificate_available !== undefined) updateData.certificate_available = payload.certificate_available;
      if (payload.status !== undefined) updateData.status = payload.status;
      if (payload.cover_photo_url !== undefined) updateData.cover_photo_url = payload.cover_photo_url;

      const { data, error } = await supabase
        .from('events')
        .update(updateData)
        .eq('id', id)
        .select()
        .maybeSingle();

      return { data: wrapObject(data), error };
    },

    async cancel(id: string): Promise<any> {
      const { error } = await supabase
        .from('events')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', id);
      return { success: !error, error };
    },

    async join(eventId: string, response: 'going' | 'interested' | 'not_going' = 'going'): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      // Check capacity if going
      if (response === 'going') {
        const { data: ev } = await supabase.from('events').select('capacity, status').eq('id', eventId).maybeSingle();
        if (ev?.status === 'cancelled') return { success: false, error: 'Este evento foi cancelado.' };
        
        const { count } = await supabase
          .from('event_attendees')
          .select('*', { count: 'exact', head: true })
          .eq('event_id', eventId)
          .eq('response', 'going');

        if (ev?.capacity && count !== null && count >= ev.capacity) {
          return { success: false, error: 'Este evento esgotou a capacidade de participantes.' };
        }
      }

      // Upsert attendee response
      const { error } = await supabase.from('event_attendees').upsert({
        event_id: eventId,
        user_id: user.id,
        response,
        responded_at: new Date().toISOString()
      }, { onConflict: 'event_id,user_id' });

      return { success: !error, error };
    },

    async leave(eventId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      const { error } = await supabase.from('event_attendees').delete().match({
        event_id: eventId,
        user_id: user.id
      });
      return { success: !error, error };
    },

    async getMyAttendances(): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: wrapArray([]), error: null };

      const { data: attendees } = await supabase
        .from('event_attendees')
        .select('event_id, response, events(*, event_attendees(*))')
        .eq('user_id', user.id);

      const items = (attendees || []).map(a => ({
        ...(a.events as any),
        my_response: a.response,
        participant_count: (((a.events || {}) as any).event_attendees || []).filter((at: any) => at.response === 'going').length
      })).filter(Boolean);

      return { data: wrapArray(items), error: null };
    },

    async getMyEvents(): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: wrapArray([]), error: null };

      const { data: eventRows } = await supabase
        .from('events')
        .select('*, event_attendees(*)')
        .eq('organizer_id', user.id)
        .order('starts_at', { ascending: false });

      const formatted = (eventRows || []).map(ev => ({
        ...ev,
        participant_count: (ev.event_attendees || []).filter((a: any) => a.response === 'going').length
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async getAttendees(eventId: string): Promise<any> {
      const { data, error } = await supabase
        .from('event_attendees')
        .select('*')
        .eq('event_id', eventId);

      if (error || !data) return { data: wrapArray([]), error };

      const userIds = data.map(a => a.user_id);
      let profilesMap: Record<string, any> = {};
      if (userIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', userIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      const formatted = data.map(a => ({
        ...a,
        profiles: profilesMap[a.user_id] || { id: a.user_id, full_name: 'Inovador Konecta' }
      }));

      return { data: wrapArray(formatted), error: null };
    }
  },

  messages: {
    async searchProfiles(query: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      const clean = query.trim().toLowerCase();
      if (!clean) return { data: wrapArray([]), error: null };

      let { data: profs, error } = await supabase
        .from('profiles')
        .select('*')
        .or(`display_name.ilike.%${clean}%,username.ilike.%${clean}%`)
        .limit(20);

      if (error || !profs || profs.length === 0) {
        const { data: allProfs } = await supabase.from('profiles').select('*').limit(50);
        profs = (allProfs || []).filter(p => 
          p.display_name?.toLowerCase().includes(clean) ||
          p.username?.toLowerCase().includes(clean)
        );
      }

      if (user) {
        profs = profs.filter(p => p.user_id !== user.id);

        try {
          const { data: blocks } = await supabase
            .from('user_blocks')
            .select('blocked_id, blocker_id')
            .or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`);

          if (blocks && blocks.length > 0) {
            const blockedIds = new Set(
              blocks.map(b => b.blocker_id === user.id ? b.blocked_id : b.blocker_id)
            );
            profs = profs.filter(p => !blockedIds.has(p.user_id));
          }
        } catch (e) {}
      }

      const formatted = profs.map(p => ({
        ...p,
        id: p.user_id,
        user_id: p.user_id,
        full_name: p.display_name || p.username || 'Membro Konecta',
        display_name: p.display_name || p.username || 'Membro Konecta',
        username: p.username,
        avatar_url: p.avatar_url,
        province: p.province || 'Angola'
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async listConversations(): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: wrapArray([]), error: null };

      const { data: memberRows } = await supabase
        .from('conversation_members')
        .select('conversation_id')
        .eq('user_id', user.id);

      const convIds = (memberRows || []).map(m => m.conversation_id);
      if (convIds.length === 0) return { data: wrapArray([]), error: null };

      const { data: conversations, error } = await supabase
        .from('conversations')
        .select('*, conversation_members(*)')
        .in('id', convIds)
        .order('updated_at', { ascending: false });

      if (error || !conversations) return { data: wrapArray([]), error };

      const allUserIds = new Set<string>();
      conversations.forEach(c => {
        (c.conversation_members || []).forEach((m: any) => {
          if (m.user_id) allUserIds.add(m.user_id);
        });
      });

      let profilesMap: Record<string, any> = {};
      if (allUserIds.size > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('*')
          .in('user_id', Array.from(allUserIds));

        (profs || []).forEach(p => {
          profilesMap[p.user_id] = {
            id: p.user_id,
            user_id: p.user_id,
            full_name: p.display_name || p.username || 'Membro Konecta',
            display_name: p.display_name || p.username || 'Membro Konecta',
            username: p.username,
            avatar_url: p.avatar_url,
            province: p.province || 'Angola'
          };
        });
      }

      const formattedConvs = await Promise.all(
        conversations.map(async (c) => {
          const { data: lastMsg } = await supabase
            .from('messages')
            .select('*')
            .eq('conversation_id', c.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          const myMember = (c.conversation_members || []).find((m: any) => m.user_id === user.id);
          const myLastReadAt = myMember?.last_read_at;

          let unreadCount = 0;
          if (myLastReadAt) {
            const { count } = await supabase
              .from('messages')
              .select('id', { count: 'exact', head: true })
              .eq('conversation_id', c.id)
              .neq('sender_id', user.id)
              .gt('created_at', myLastReadAt);
            unreadCount = count || 0;
          } else {
            const { count } = await supabase
              .from('messages')
              .select('id', { count: 'exact', head: true })
              .eq('conversation_id', c.id)
              .neq('sender_id', user.id);
            unreadCount = count || 0;
          }

          const participants = (c.conversation_members || []).map((m: any) => {
            return profilesMap[m.user_id] || {
              id: m.user_id,
              user_id: m.user_id,
              full_name: 'Membro Konecta',
              avatar_url: null
            };
          });

          return {
            ...c,
            participants,
            conversation_members: c.conversation_members,
            last_message: lastMsg?.body || 'Conversa iniciada',
            last_message_at: lastMsg?.created_at || c.updated_at || c.created_at,
            unread_count: unreadCount
          };
        })
      );

      return { data: wrapArray(formattedConvs), error: null };
    },

    async getUnreadCount(): Promise<number> {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return 0;

        const { data: memberRows } = await supabase
          .from('conversation_members')
          .select('conversation_id, last_read_at')
          .eq('user_id', user.id);

        if (!memberRows || memberRows.length === 0) return 0;

        const counts = await Promise.all(
          memberRows.map(async (m: any) => {
            let query = supabase
              .from('messages')
              .select('id', { count: 'exact', head: true })
              .eq('conversation_id', m.conversation_id)
              .neq('sender_id', user.id);
            if (m.last_read_at) {
              query = query.gt('created_at', m.last_read_at);
            }
            const { count } = await query;
            return count || 0;
          })
        );

        return counts.reduce((sum, n) => sum + n, 0);
      } catch {
        return 0;
      }
    },

    async getPresenceForUsers(userIds: string[]): Promise<any> {
      if (!userIds || userIds.length === 0) return { data: wrapObject({}), error: null };
      try {
        const { data, error } = await supabase
          .from('user_presence')
          .select('user_id, last_seen_at, updated_at')
          .in('user_id', userIds);

        if (error) {
          console.error('Erro ao ler user_presence:', error);
          return { data: wrapObject({}), error };
        }

        const presenceMap: Record<string, any> = {};
        (data || []).forEach((p: any) => {
          presenceMap[p.user_id] = p;
        });

        return { data: wrapObject(presenceMap), error: null };
      } catch (err) {
        console.error('Exceção ao ler user_presence:', err);
        return { data: wrapObject({}), error: err };
      }
    },

    async getMessages(convId: string): Promise<any> {
      const nowIso = new Date().toISOString();
      const { data: messages, error } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', convId)
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
        .order('created_at', { ascending: true });

      if (error) {
        console.error('Erro ao ler mensagens do Supabase:', error);
      }

      const formatted = (messages || []).map(m => ({
        id: m.id,
        conversation_id: m.conversation_id,
        sender_id: m.sender_id,
        content: m.body,
        body: m.body,
        media_url: m.attachment_url || null,
        attachment_url: m.attachment_url || null,
        message_type: m.message_type || (m.attachment_url ? 'image' : 'text'),
        expires_at: m.expires_at,
        created_at: m.created_at
      }));

      return { data: wrapArray(formatted), error };
    },

    async sendMessage(convId: string, content: string, mediaUrl?: string, expiresHours?: number, messageType?: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const trimmedContent = (content || '').trim();
      let determinedType = messageType;
      if (!determinedType) {
        if (mediaUrl) {
          const lower = (mediaUrl + ' ' + trimmedContent).toLowerCase();
          if (lower.includes('nota de voz') || lower.includes('.webm') || lower.match(/\.(mp3|wav|ogg|m4a)(\?.*)?$/i)) {
            determinedType = 'audio';
          } else if (lower.match(/\.(mp4|mov|m4v|avi)(\?.*)?$/i)) {
            determinedType = 'video';
          } else if (lower.match(/\.(pdf|docx?|xlsx?|pptx?|txt|csv|odt|epub)(\?.*)?$/i) || lower.includes('drive.google.com') || lower.includes('documento')) {
            determinedType = 'document';
          } else {
            determinedType = 'image';
          }
        } else {
          determinedType = 'text';
        }
      }

      const expiresAt = expiresHours && expiresHours > 0 
        ? new Date(Date.now() + expiresHours * 3600 * 1000).toISOString() 
        : null;

      const insertPayload: any = {
        conversation_id: convId,
        sender_id: user.id,
        body: trimmedContent || (mediaUrl ? 'Mídia enviada' : 'Mensagem'),
        attachment_url: mediaUrl || null,
        message_type: determinedType,
        expires_at: expiresAt
      };

      const { data: newMsg, error } = await supabase
        .from('messages')
        .insert(insertPayload)
        .select()
        .single();

      if (error) {
        console.error('Erro no Supabase ao inserir mensagem:', error);
        return { data: null, error };
      }

      await supabase
        .from('conversations')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', convId);

      const formatted = newMsg ? {
        id: newMsg.id,
        conversation_id: newMsg.conversation_id,
        sender_id: newMsg.sender_id,
        content: newMsg.body,
        body: newMsg.body,
        media_url: newMsg.attachment_url || null,
        attachment_url: newMsg.attachment_url || null,
        message_type: newMsg.message_type,
        expires_at: newMsg.expires_at,
        created_at: newMsg.created_at
      } : null;

      return {
        data: wrapObject(formatted),
        error: null
      };
    },

    async getEligibleOnlineFriends(): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: wrapObject({ friends: [], isMyStatusVisible: true }), error: null };

      // 1. Check current user privacy settings
      const { data: userSetting } = await supabase
        .from('user_settings')
        .select('privacy_settings')
        .eq('user_id', user.id)
        .maybeSingle();

      const isMyStatusVisible = userSetting?.privacy_settings?.show_online_status !== false;

      // 2. Fetch friend candidates: following, followers, accepted friend requests
      const [followingRes, followersRes, friendReqsRes] = await Promise.all([
        supabase.from('follows').select('following_id').eq('follower_id', user.id),
        supabase.from('follows').select('follower_id').eq('following_id', user.id),
        supabase.from('friend_requests').select('sender_id, receiver_id').eq('status', 'accepted').or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
      ]);

      const candidateIds = new Set<string>();
      (followingRes.data || []).forEach(f => { if (f.following_id && f.following_id !== user.id) candidateIds.add(f.following_id); });
      (followersRes.data || []).forEach(f => { if (f.follower_id && f.follower_id !== user.id) candidateIds.add(f.follower_id); });
      (friendReqsRes.data || []).forEach(r => {
        const other = r.sender_id === user.id ? r.receiver_id : r.sender_id;
        if (other && other !== user.id) candidateIds.add(other);
      });

      // If friend pool is small, supplement with co-members in shared communities
      if (candidateIds.size < 10) {
        const { data: myComms } = await supabase
          .from('community_members')
          .select('community_id')
          .eq('user_id', user.id);
        const myCommIds = (myComms || []).map(c => c.community_id);
        if (myCommIds.length > 0) {
          const { data: coMembers } = await supabase
            .from('community_members')
            .select('user_id')
            .in('community_id', myCommIds)
            .neq('user_id', user.id)
            .limit(30);
          (coMembers || []).forEach(m => { if (m.user_id) candidateIds.add(m.user_id); });
        }
      }

      if (candidateIds.size === 0) {
        return { data: wrapObject({ friends: [], isMyStatusVisible }), error: null };
      }

      const idList = Array.from(candidateIds);

      // 3. Batch query user_presence for all candidate IDs
      const { data: presenceRows } = await supabase
        .from('user_presence')
        .select('user_id, last_seen_at, updated_at')
        .in('user_id', idList);

      const nowTime = Date.now();
      const onlineUserIds = new Set<string>();
      (presenceRows || []).forEach(p => {
        const raw = p.last_seen_at || p.updated_at;
        if (raw && (nowTime - new Date(raw).getTime() < 300000)) { // 5 minutes
          onlineUserIds.add(p.user_id);
        }
      });

      if (onlineUserIds.size === 0) {
        return { data: wrapObject({ friends: [], isMyStatusVisible }), error: null };
      }

      // 4. Batch fetch profiles for online users
      const { data: onlineProfiles } = await supabase
        .from('profiles')
        .select('*')
        .in('user_id', Array.from(onlineUserIds));

      const formattedFriends = (onlineProfiles || []).map(p => ({
        ...p,
        id: p.user_id,
        user_id: p.user_id,
        full_name: p.display_name || p.username || 'Membro',
        display_name: p.display_name || p.username || 'Membro'
      }));

      return { data: wrapObject({ friends: formattedFriends, isMyStatusVisible }), error: null };
    },

    async deleteMessage(messageId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      const { error } = await supabase
        .from('messages')
        .delete()
        .match({ id: messageId, sender_id: user.id });

      return { success: !error, error };
    },

    async startConversation(targetUserId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Sessão expirada. Por favor, inicie sessão.' } };

      if (user.id === targetUserId) {
        return { data: null, error: { message: 'Não é possível iniciar conversa consigo próprio.' } };
      }

      try {
        const { data: blocks, error: blockErr } = await supabase
          .from('user_blocks')
          .select('blocker_id')
          .or(`and(blocker_id.eq.${user.id},blocked_id.eq.${targetUserId}),and(blocker_id.eq.${targetUserId},blocked_id.eq.${user.id})`);

        if (blockErr) {
          console.error('Erro ao verificar user_blocks:', blockErr);
        }

        if (blocks && blocks.length > 0) {
          return { data: null, error: { message: 'Não é possível enviar mensagens a este utilizador devido a restrições de privacidade ou bloqueio.' } };
        }
      } catch (e) {
        console.error('Exceção ao verificar user_blocks:', e);
      }

      const { data: myMembers } = await supabase
        .from('conversation_members')
        .select('conversation_id')
        .eq('user_id', user.id);

      if (myMembers && myMembers.length > 0) {
        const myConvIds = myMembers.map(m => m.conversation_id);
        const { data: sharedMembers } = await supabase
          .from('conversation_members')
          .select('conversation_id')
          .in('conversation_id', myConvIds)
          .eq('user_id', targetUserId);

        if (sharedMembers && sharedMembers.length > 0) {
          const sharedConvId = sharedMembers[0].conversation_id;
          const { data: existingConv } = await supabase
            .from('conversations')
            .select('*, conversation_members(*)')
            .eq('id', sharedConvId)
            .maybeSingle();

          if (existingConv) {
            return { data: wrapObject(existingConv), error: null };
          }
        }
      }

      try {
        const { data: rpcConvId, error: rpcErr } = await supabase.rpc('start_direct_conversation', {
          p_target_user_id: targetUserId
        });

        if (!rpcErr && rpcConvId) {
          const { data: convData } = await supabase
            .from('conversations')
            .select('*, conversation_members(*)')
            .eq('id', rpcConvId)
            .maybeSingle();

          if (convData) return { data: wrapObject(convData), error: null };
        }
      } catch (e) {
        console.warn('RPC start_direct_conversation fallback to manual insert:', e);
      }

      const { data: newConv, error } = await supabase
        .from('conversations')
        .insert({
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error || !newConv) return { data: null, error: error || { message: 'Erro ao criar conversa.' } };

      await supabase.from('conversation_members').insert([
        { conversation_id: newConv.id, user_id: user.id, joined_at: new Date().toISOString() },
        { conversation_id: newConv.id, user_id: targetUserId, joined_at: new Date().toISOString() }
      ]);

      const { data: fullConv } = await supabase
        .from('conversations')
        .select('*, conversation_members(*)')
        .eq('id', newConv.id)
        .maybeSingle();

      return { data: wrapObject(fullConv || newConv), error: null };
    }
  },

  notifications: notificationsService,

  reports: reportsService,

  stats: statsService,

  search: searchService,

  music: {
    async listCategories(): Promise<any> {
      const { data, error } = await supabase
        .from('music_categories')
        .select('*')
        .order('name', { ascending: true });
      return { data: wrapArray(data || []), error };
    },

    async createCategory(name: string): Promise<any> {
      const slug = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, '-');
      const { data, error } = await supabase
        .from('music_categories')
        .insert({ name, slug, created_at: new Date().toISOString() })
        .select()
        .single();
      return { data: wrapObject(data), error };
    },

    async deleteCategory(id: string): Promise<any> {
      const { error } = await supabase.from('music_categories').delete().eq('id', id);
      return { success: !error, error };
    },

    async listTracks(filters?: { category_id?: string; status?: string; search?: string }): Promise<any> {
      let query = supabase
        .from('music_tracks')
        .select('*, music_categories(*)')
        .order('created_at', { ascending: false });

      if (filters?.category_id && filters.category_id !== 'all') {
        query = query.eq('category_id', filters.category_id);
      }
      if (filters?.status) {
        query = query.eq('status', filters.status);
      } else {
        query = query.eq('status', 'published');
      }
      if (filters?.search) {
        query = query.or(`title.ilike.%${filters.search}%,artist.ilike.%${filters.search}%`);
      }

      const { data, error } = await query;
      return { data: wrapArray(data || []), error };
    },

    async getTrackById(id: string): Promise<any> {
      const { data, error } = await supabase
        .from('music_tracks')
        .select('*, music_categories(*)')
        .eq('id', id)
        .maybeSingle();
      return { data: wrapObject(data), error };
    },

    async createTrack(payload: any): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: 'Não autenticado' };

      const { data, error } = await supabase
        .from('music_tracks')
        .insert({
          ...payload,
          uploaded_by: user.id,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();
      return { data: wrapObject(data), error };
    },

    async updateTrack(id: string, payload: any): Promise<any> {
      const { error } = await supabase
        .from('music_tracks')
        .update({
          ...payload,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);
      return { success: !error, error };
    },

    async deleteTrack(id: string): Promise<any> {
      const { error } = await supabase
        .from('music_tracks')
        .delete()
        .eq('id', id);
      return { success: !error, error };
    },

    async isAdmin(): Promise<boolean> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return false;

      if (await d1Client.isAdmin()) return true;

      const { data } = await supabase
        .from('music_library_admins')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle();
      return !!data;
    },

    async addMusicToReel(reelId: string, trackId: string, settings: { start_ms: number; end_ms: number; music_volume: number; original_audio_volume: number }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      const { error } = await supabase
        .from('reel_music_uses')
        .insert({
          reel_id: reelId,
          track_id: trackId,
          ...settings,
          created_by: user.id,
          created_at: new Date().toISOString()
        });
      return { success: !error, error };
    },

    async getReelMusic(reelId: string): Promise<any> {
      const { data, error } = await supabase
        .from('reel_music_uses')
        .select('*, music_tracks(*)')
        .eq('reel_id', reelId)
        .maybeSingle();
      return { data: wrapObject(data), error };
    }
  },
  organizations: {
    async list(filter?: { category?: string; province?: string; search?: string; verified?: boolean; owner_id?: string; my_member?: string }): Promise<any> {
      const buildQuery = (withRelations: boolean) => {
        let query = supabase
          .from('organizations')
          .select(withRelations ? '*, organization_members(*), organization_followers(*)' : '*')
          .order('created_at', { ascending: false });

        if (filter?.category && filter.category !== 'all') {
          query = query.eq('category', filter.category);
        }
        if (filter?.province && filter.province !== 'all') {
          query = query.eq('province', filter.province);
        }
        if (filter?.verified) {
          query = query.eq('verification_status', 'verified');
        }
        if (filter?.owner_id) {
          query = query.eq('owner_id', filter.owner_id);
        }
        return query;
      };

      let { data, error } = await buildQuery(true);
      if (error) {
        const fallback = await buildQuery(false);
        data = fallback.data;
        error = fallback.error;
      }

      if (error || !data) return { data: wrapArray([]), error: null };

      let filtered = data;
      if (filter?.search) {
        const q = filter.search.toLowerCase();
        filtered = data.filter((o: any) =>
          o.name?.toLowerCase().includes(q) ||
          o.description?.toLowerCase().includes(q) ||
          o.municipality?.toLowerCase().includes(q)
        );
      }

      const formatted = filtered.map((org: any) => ({
        ...org,
        followers_count: org.organization_followers?.length || org.followers_count || 0,
        members_count: org.organization_members?.length || org.members_count || 0,
        image_url: org.logo_url || org.cover_url,
        website: org.website_url || org.website,
        email: org.contact_email || org.email,
        phone: org.contact_phone || org.phone,
        verified: org.verification_status === 'verified'
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async getBySlug(slug: string): Promise<any> {
      const cleanSlug = decodeURIComponent(slug || '').trim();
      if (!cleanSlug) return { data: null, error: null };

      const formatOrg = (row: any) => ({
        ...row,
        followers_count: row.organization_followers?.length || row.followers_count || 0,
        members_count: row.organization_members?.length || row.members_count || 0,
        image_url: row.logo_url || row.cover_url,
        website: row.website_url || row.website,
        email: row.contact_email || row.email,
        phone: row.contact_phone || row.phone,
        verified: row.verification_status === 'verified'
      });

      const querySingle = async (column: 'slug' | 'id', value: string) => {
        let { data, error } = await supabase
          .from('organizations')
          .select('*, organization_members(*), organization_followers(*)')
          .eq(column, value)
          .maybeSingle();

        if (error) {
          const fallback = await supabase
            .from('organizations')
            .select('*')
            .eq(column, value)
            .maybeSingle();
          data = fallback.data;
        }
        return data;
      };

      let data = await querySingle('slug', cleanSlug);
      if (!data) {
        const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (uuidPattern.test(cleanSlug)) {
          data = await querySingle('id', cleanSlug);
        }
      }

      if (!data) return { data: null, error: null };
      return { data: wrapObject(formatOrg(data)), error: null };
    },

    async getById(id: string): Promise<any> {
      return this.getBySlug(id);
    },

    async create(payload: {
      name: string;
      category: string;
      description?: string;
      mission?: string;
      logo_url?: string;
      cover_url?: string;
      website?: string;
      email?: string;
      phone?: string;
      address?: string;
      province?: string;
      municipality?: string;
    }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Sessão expirada ou não autenticada. Por favor, inicie sessão.' } };

      const baseSlug = payload.name
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'org';
      const slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

      const { data, error } = await supabase
        .from('organizations')
        .insert({
          name: payload.name.trim(),
          slug,
          category: payload.category,
          description: payload.description?.trim() || null,
          mission: payload.mission?.trim() || null,
          logo_url: payload.logo_url || null,
          cover_url: payload.cover_url || null,
          website_url: payload.website?.trim() || null,
          contact_email: payload.email?.trim() || null,
          contact_phone: payload.phone?.trim() || null,
          address: payload.address?.trim() || null,
          province: payload.province || 'Luanda',
          municipality: payload.municipality?.trim() || '',
          owner_id: user.id,
          verification_status: 'unverified',
          visibility: 'public',
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .maybeSingle();

      if (data) {
        try {
          await supabase.from('organization_members').insert({
            organization_id: data.id,
            user_id: user.id,
            member_role: 'leader',
            status: 'active',
            joined_at: new Date().toISOString()
          });
        } catch (e) {
          console.warn('Failed adding owner to organization_members:', e);
        }
      }

      return { data: wrapObject(data), error };
    },

    async update(id: string, payload: any): Promise<any> {
      const cleaned = { ...payload };
      if ('banner_url' in cleaned) {
        if (!cleaned.cover_url) {
          cleaned.cover_url = cleaned.banner_url;
        }
        delete cleaned.banner_url;
      }
      if ('website' in cleaned && !('website_url' in cleaned)) {
        cleaned.website_url = cleaned.website;
        delete cleaned.website;
      }
      if ('email' in cleaned && !('contact_email' in cleaned)) {
        cleaned.contact_email = cleaned.email;
        delete cleaned.email;
      }
      if ('phone' in cleaned && !('contact_phone' in cleaned)) {
        cleaned.contact_phone = cleaned.phone;
        delete cleaned.phone;
      }

      const { data, error } = await supabase
        .from('organizations')
        .update({ ...cleaned, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .maybeSingle();

      return { success: !error, data: wrapObject(data), error };
    },

    async toggleFollow(orgId: string, isFollowing: boolean): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: 'Não autenticado' };

      if (isFollowing) {
        const { error } = await supabase.from('organization_followers').delete().match({
          organization_id: orgId,
          user_id: user.id
        });
        return { success: !error, error };
      } else {
        const { error } = await supabase.from('organization_followers').insert({
          organization_id: orgId,
          user_id: user.id,
          created_at: new Date().toISOString()
        });
        return { success: !error, error };
      }
    },

    async getMembers(orgId: string): Promise<any> {
      const { data, error } = await supabase
        .from('organization_members')
        .select('*')
        .eq('organization_id', orgId);

      if (error || !data) return { data: wrapArray([]), error: null };

      const userIds = data.map(m => m.user_id);
      let profilesMap: Record<string, any> = {};
      if (userIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', userIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      const formatted = data.map(m => ({
        ...m,
        role: m.member_role || m.role || 'membro',
        profiles: profilesMap[m.user_id] || { id: m.user_id, full_name: 'Membro' }
      }));

      return { data: wrapArray(formatted), error: null };
    },

    async addMember(orgId: string, userId: string, role = 'member'): Promise<any> {
      const dbRole = role === 'owner' ? 'leader' : role;
      const { error } = await supabase.from('organization_members').upsert({
        organization_id: orgId,
        user_id: userId,
        member_role: dbRole,
        status: 'active',
        joined_at: new Date().toISOString()
      }, { onConflict: 'organization_id,user_id' });
      return { success: !error, error };
    },

    async updateMemberRole(orgId: string, userId: string, role: string): Promise<any> {
      const dbRole = role === 'owner' ? 'leader' : role;
      const { error } = await supabase
        .from('organization_members')
        .update({ member_role: dbRole })
        .match({ organization_id: orgId, user_id: userId });
      return { success: !error, error };
    },

    async removeMember(orgId: string, userId: string): Promise<any> {
      const { error } = await supabase
        .from('organization_members')
        .delete()
        .match({ organization_id: orgId, user_id: userId });
      return { success: !error, error };
    },

    async getPosts(orgId: string): Promise<any> {
      const { data } = await supabase
        .from('organization_posts')
        .select('*')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false });

      const formatted = (data || []).map(p => ({
        ...p,
        body: p.content || p.body,
        media_url: Array.isArray(p.media) && p.media.length > 0 ? p.media[0].url : p.media_url
      }));
      return { data: wrapArray(formatted), error: null };
    },

    async getPostById(postId: string): Promise<any> {
      const { data, error } = await supabase
        .from('organization_posts')
        .select('*')
        .eq('id', postId)
        .maybeSingle();
      if (error || !data) return { data: null, error };
      let org: any = null;
      if (data.organization_id) {
        const { data: orgRow } = await supabase
          .from('organizations')
          .select('id, name, slug, logo_url, cover_url, verified, verification_status')
          .eq('id', data.organization_id)
          .maybeSingle();
        org = orgRow || null;
      }
      const mediaUrl = Array.isArray(data.media) && data.media.length > 0 ? resolvePublicMediaUrl(data.media[0]?.url) || data.media[0]?.url : null;
      return {
        data: wrapObject({
          ...data,
          body: data.content || data.body || '',
          content: data.content || data.body || '',
          image_url: mediaUrl && !isVideoTargetUrl(mediaUrl) ? mediaUrl : null,
          video_url: mediaUrl && isVideoTargetUrl(mediaUrl) ? mediaUrl : null,
          organization: org,
        }),
        error: null,
      };
    },

    async createPost(orgId: string, payload: { title?: string; body: string; media_url?: string; post_type?: string }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: 'Não autenticado' };

      const content = payload.body.trim();
      const imageUrls = payload.media_url ? [payload.media_url] : [];

      const mod = await moderateContent({
        contentType: 'organization_post',
        text: (payload.title ? payload.title + '\n' + content : content),
        imageUrls
      });

      if (mod.decision === 'block') {
        return { data: null, error: { message: mod.message || 'Publicação não permitida por motivos de segurança.' }, blocked: true };
      }

      const postStatus = mod.decision === 'review' ? 'review' : 'published';
      const media = payload.media_url ? [{ url: payload.media_url }] : [];

      const { data, error } = await supabase
        .from('organization_posts')
        .insert({
          id: mod.contentId,
          organization_id: orgId,
          author_id: user.id,
          title: payload.title?.trim() || null,
          content,
          media,
          status: postStatus,
          post_type: payload.post_type || 'announcement',
          created_at: new Date().toISOString()
        })
        .select()
        .maybeSingle();

      return { data: wrapObject(data), error, message: mod.decision === 'review' ? mod.message : undefined };
    },

    async getDocuments(orgId: string): Promise<any> {
      const { data } = await supabase
        .from('organization_documents')
        .select('*')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false });

      const formatted = (data || []).map(d => ({
        ...d,
        category: d.document_category || d.category
      }));
      return { data: wrapArray(formatted), error: null };
    },

    async uploadDocument(orgId: string, payload: { title: string; category?: string; file_url: string; visibility?: string }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: 'Não autenticado' };

      const categoryMap: Record<string, string> = {
        'Estatutos': 'statute',
        'Manifesto': 'manifesto',
        'Manifestos': 'manifesto',
        'Relatório': 'report',
        'Relatórios': 'report',
        'Estudos': 'guide',
        'Políticas': 'bylaws',
        'Livros': 'guide',
        'Atas': 'report',
        'Regulamento': 'bylaws',
        'Guia': 'guide',
        'Geral': 'other'
      };
      const cat = categoryMap[payload.category || ''] || 'other';

      const { data, error } = await supabase
        .from('organization_documents')
        .insert({
          organization_id: orgId,
          uploaded_by: user.id,
          title: payload.title.trim(),
          document_category: cat,
          file_url: payload.file_url,
          file_type: 'pdf',
          file_size_bytes: 0,
          created_at: new Date().toISOString()
        })
        .select()
        .maybeSingle();
      return { data: wrapObject(data), error };
    },

    async deleteDocument(docId: string): Promise<any> {
      const { error } = await supabase.from('organization_documents').delete().eq('id', docId);
      return { success: !error, error };
    },

    async requestVerification(orgId: string, payload: { details: string; proof_url?: string }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: 'Não autenticado' };

      const { data, error } = await supabase
        .from('organization_verifications')
        .insert({
          organization_id: orgId,
          requested_by: user.id,
          evidence_description: payload.details.trim(),
          evidence_url: payload.proof_url || null,
          status: 'pending',
          created_at: new Date().toISOString()
        })
        .select()
        .single();
      return { data: wrapObject(data), error };
    },

    async listVerificationRequests(): Promise<any> {
      const { data, error } = await supabase
        .from('organization_verifications')
        .select('*, organizations(*)')
        .order('created_at', { ascending: false });
      return { data: wrapArray(data || []), error };
    },

    async reviewVerification(requestId: string, status: 'approved' | 'rejected', orgId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      const { error: reqErr } = await supabase
        .from('organization_verifications')
        .update({ 
          status, 
          reviewed_at: new Date().toISOString(),
          reviewed_by: user?.id || null 
        })
        .eq('id', requestId);

      if (reqErr) return { success: false, error: reqErr };

      if (status === 'approved') {
        await supabase
          .from('organizations')
          .update({ 
            verification_status: 'verified', 
            verified_at: new Date().toISOString(),
            updated_at: new Date().toISOString() 
          })
          .eq('id', orgId);
      }
      return { success: true, error: null };
    },

    // Digital Library / Authors & Books
    async listBooks(filter?: { author_id?: string; genre?: string; search?: string }): Promise<any> {
      let query = supabase
        .from('author_books')
        .select('*, book_chapters(*), book_reviews(*)')
        .order('created_at', { ascending: false });

      if (filter?.author_id) {
        query = query.eq('author_id', filter.author_id);
      }
      if (filter?.genre && filter.genre !== 'all') {
        query = query.eq('genre', filter.genre);
      }

      const { data, error } = await query;
      if (error || !data) return { data: wrapArray([]), error };

      let filtered = data;
      if (filter?.search) {
        const q = filter.search.toLowerCase();
        filtered = data.filter(b => 
          b.title?.toLowerCase().includes(q) || 
          b.synopsis?.toLowerCase().includes(q)
        );
      }

      const authorIds = Array.from(new Set(filtered.map(b => b.author_id).filter(Boolean)));
      let profilesMap: Record<string, any> = {};
      if (authorIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', authorIds);
        (profs || []).forEach(p => {
          profilesMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name };
        });
      }

      const formatted = filtered.map(book => {
        const reviews = book.book_reviews || [];
        const avgRating = reviews.length > 0 ? reviews.reduce((acc: number, r: any) => acc + (r.rating || 0), 0) / reviews.length : 0;
        return {
          ...book,
          chapters_count: book.book_chapters?.length || 0,
          reviews_count: reviews.length,
          average_rating: parseFloat(avgRating.toFixed(1)),
          profiles: profilesMap[book.author_id] || { id: book.author_id, full_name: 'Autor Konecta' }
        };
      });

      return { data: wrapArray(formatted), error: null };
    },

    async getBookById(id: string): Promise<any> {
      const { data, error } = await supabase
        .from('author_books')
        .select('*, book_chapters(*)')
        .eq('id', id)
        .maybeSingle();

      if (!data) return { data: null, error };

      let profile = null;
      if (data.author_id) {
        const { data: p } = await supabase.from('profiles').select('*').eq('user_id', data.author_id).maybeSingle();
        if (p) profile = { ...p, id: p.user_id, full_name: p.display_name || p.username };
      }

      // Fetch reviews with profiles from the real database view
      const { data: reviewsData } = await supabase
        .from('book_reviews_with_profiles')
        .select('*')
        .eq('book_id', id)
        .order('created_at', { ascending: false });

      const reviews = reviewsData || [];
      const avgRating = reviews.length > 0 ? reviews.reduce((acc: number, r: any) => acc + (r.rating || 0), 0) / reviews.length : 0;
      const chapters = (data.book_chapters || []).sort((a: any, b: any) => (a.chapter_number || 0) - (b.chapter_number || 0));

      const formatted = {
        ...data,
        book_chapters: chapters,
        book_reviews: reviews,
        chapters_count: chapters.length,
        reviews_count: reviews.length,
        average_rating: parseFloat(avgRating.toFixed(1)),
        profiles: profile || { id: data.author_id, full_name: 'Autor Konecta' }
      };

      return { data: wrapObject(formatted), error: null };
    },

    async createBook(payload: {
      title: string;
      subtitle?: string;
      synopsis?: string;
      genre: string;
      language?: string;
      copyright_notice?: string;
      cover_url?: string;
      pdf_url?: string;
    }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const cleanTitle = payload.title.trim();
      const baseSlug = cleanTitle
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'livro';
      const slug = `${baseSlug}-${Math.random().toString(36).substring(2, 8)}`;

      const { data, error } = await supabase
        .from('author_books')
        .insert({
          author_id: user.id,
          title: cleanTitle,
          slug,
          subtitle: payload.subtitle?.trim() || null,
          synopsis: payload.synopsis?.trim() || null,
          genre: payload.genre || 'Literatura',
          language: payload.language || 'Português',
          copyright_notice: payload.copyright_notice?.trim() || 'Todos os direitos reservados',
          cover_url: payload.cover_url || null,
          pdf_url: payload.pdf_url || null,
          publication_status: 'published',
          published_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();
      return { data: wrapObject(data), error };
    },

    async updateBook(id: string, payload: any): Promise<any> {
      const { error } = await supabase
        .from('author_books')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', id);
      return { success: !error, error };
    },

    async deleteBook(id: string): Promise<any> {
      await supabase.from('book_chapters').delete().eq('book_id', id);
      await supabase.from('book_review_replies').delete().eq('book_id', id);
      await supabase.from('book_reviews').delete().eq('book_id', id);
      const { error } = await supabase.from('author_books').delete().eq('id', id);
      return { success: !error, error };
    },

    async createChapter(bookId: string, payload: { title: string; content: string; chapter_number?: number }): Promise<any> {
      const cleanTitle = payload.title.trim();
      const baseSlug = cleanTitle
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'capitulo';
      const slug = `${baseSlug}-${Math.random().toString(36).substring(2, 8)}`;

      const { data, error } = await supabase
        .from('book_chapters')
        .insert({
          book_id: bookId,
          title: cleanTitle,
          slug,
          content: payload.content.trim(),
          chapter_number: payload.chapter_number || 1,
          status: 'published',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();
      return { data: wrapObject(data), error };
    },

    async updateChapter(chapterId: string, payload: any): Promise<any> {
      const { error } = await supabase
        .from('book_chapters')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', chapterId);
      return { success: !error, error };
    },

    async deleteChapter(chapterId: string): Promise<any> {
      const { error } = await supabase.from('book_chapters').delete().eq('id', chapterId);
      return { success: !error, error };
    },

    async addReview(bookId: string, rating: number, comment: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      const { data, error } = await supabase
        .from('book_reviews')
        .upsert({
          book_id: bookId,
          user_id: user.id,
          rating,
          review: comment.trim(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }, { onConflict: 'book_id,user_id' })
        .select()
        .single();
      return { data: wrapObject(data), error };
    },

    async addReviewReply(payload: {
      bookId: string;
      reviewerId: string;
      reply: string;
      replyId?: string;
    }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: { message: 'Não autenticado' } };

      // Verify user is the author of this book
      const { data: book } = await supabase
        .from('author_books')
        .select('author_id')
        .eq('id', payload.bookId)
        .maybeSingle();

      if (!book || book.author_id !== user.id) {
        return { data: null, error: { message: 'Apenas o autor da obra pode responder a esta avaliação.' } };
      }

      if (payload.replyId) {
        const { data, error } = await supabase
          .from('book_review_replies')
          .update({
            reply: payload.reply.trim(),
            updated_at: new Date().toISOString()
          })
          .eq('id', payload.replyId)
          .eq('author_id', user.id)
          .select()
          .single();
        return { data: wrapObject(data), error };
      }

      // Check if existing reply exists for this reviewer & book
      const { data: existing } = await supabase
        .from('book_review_replies')
        .select('id')
        .eq('book_id', payload.bookId)
        .eq('reviewer_id', payload.reviewerId)
        .maybeSingle();

      if (existing) {
        const { data, error } = await supabase
          .from('book_review_replies')
          .update({
            reply: payload.reply.trim(),
            updated_at: new Date().toISOString()
          })
          .eq('id', existing.id)
          .eq('author_id', user.id)
          .select()
          .single();
        return { data: wrapObject(data), error };
      } else {
        const { data, error } = await supabase
          .from('book_review_replies')
          .insert({
            book_id: payload.bookId,
            reviewer_id: payload.reviewerId,
            author_id: user.id,
            reply: payload.reply.trim(),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          })
          .select()
          .single();
        return { data: wrapObject(data), error };
      }
    },

    async deleteReviewReply(replyId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { success: false, error: { message: 'Não autenticado' } };

      const { error } = await supabase
        .from('book_review_replies')
        .delete()
        .eq('id', replyId)
        .eq('author_id', user.id);

      return { success: !error, error };
    },

    async uploadBookAsset(
      userId: string,
      bookFolder: string,
      file: File,
      type: 'cover' | 'pdf'
    ): Promise<{ url: string | null; error: any }> {
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = `${userId}/${bookFolder}/${type}_${Date.now()}_${cleanName}`;

      try {
        const { data, error } = await supabase.storage
          .from('konecta-author-books')
          .upload(filePath, file, {
            contentType: file.type || (type === 'pdf' ? 'application/pdf' : 'image/jpeg'),
            upsert: true
          });

        if (error) {
          console.error('Erro no Supabase Storage (konecta-author-books):', error);
          return { url: null, error };
        }

        const { data: pubData } = supabase.storage
          .from('konecta-author-books')
          .getPublicUrl(data.path);

        return { url: pubData.publicUrl, error: null };
      } catch (err: any) {
        console.error('Exceção no upload para konecta-author-books:', err);
        return { url: null, error: err };
      }
    }
  },

  digitalLibrary: {
    listBooks: (filter?: any) => d1Client.organizations.listBooks(filter),
    getBookById: (id: string) => d1Client.organizations.getBookById(id),
    createBook: (payload: any) => d1Client.organizations.createBook(payload),
    updateBook: (id: string, payload: any) => d1Client.organizations.updateBook(id, payload),
    deleteBook: (id: string) => d1Client.organizations.deleteBook(id),
    createChapter: (bookId: string, payload: any) => d1Client.organizations.createChapter(bookId, payload),
    updateChapter: (id: string, payload: any) => d1Client.organizations.updateChapter(id, payload),
    deleteChapter: (id: string) => d1Client.organizations.deleteChapter(id),
    addReview: (bookId: string, rating: number, comment: string) => d1Client.organizations.addReview(bookId, rating, comment),
    addReviewReply: (payload: any) => d1Client.organizations.addReviewReply(payload),
    deleteReviewReply: (replyId: string) => d1Client.organizations.deleteReviewReply(replyId),
    uploadBookAsset: (userId: string, bookFolder: string, file: File, type: 'cover' | 'pdf') =>
      d1Client.organizations.uploadBookAsset(userId, bookFolder, file, type),
  },

  paymentMethods: {
    async getActiveMethods(): Promise<any> {
      try {
        const { data, error } = await supabase
          .from('konecta_payment_methods')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true });
        return { data: wrapArray(data || []), error };
      } catch (err: any) {
        return { data: wrapArray([]), error: err };
      }
    }
  },

  storage: {
    async uploadPrivateProof(userId: string, folder: string, file: File): Promise<string> {
      const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      // Folder structure strictly has authenticated userId as top-level folder
      const filePath = `${userId}/${folder}/${Date.now()}_${cleanFileName}`;
      try {
        const { data, error } = await supabase.storage
          .from('konecta-payment-proofs')
          .upload(filePath, file, { upsert: true });
        if (error) {
          console.warn('Upload bucket konecta-payment-proofs avisou:', error.message);
          return filePath;
        }
        return data?.path || filePath;
      } catch (err: any) {
        console.warn('Erro ao enviar documento privado:', err?.message || err);
        return filePath;
      }
    },

    async getSignedDocumentUrl(path: string): Promise<string> {
      if (!path) return '';
      if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
        return path;
      }
      try {
        const { data, error } = await supabase.storage
          .from('konecta-payment-proofs')
          .createSignedUrl(path, 3600);
        if (!error && data?.signedUrl) {
          return data.signedUrl;
        }
      } catch (err) {
        console.warn('Erro ao gerar URL assinado:', err);
      }
      return path;
    }
  },

  verification: {
    async getPricing(): Promise<any> {
      try {
        const { data, error } = await supabase
          .from('verification_pricing')
          .select('*');
        if (!error && data && data.length > 0) {
          const formatted = data.map((item: any) => ({
            ...item,
            target_type: item.account_type || item.target_type || (item.id === 'organization' ? 'organization' : 'profile')
          }));
          return { data: wrapArray(formatted), error: null };
        }
      } catch (err) {
        console.warn('Aviso ao consultar verification_pricing:', err);
      }

      // Default canonical pricing
      const fallbackPricing = [
        {
          id: 'pricing-profile',
          account_type: 'profile',
          target_type: 'profile',
          price_amount: 5000,
          currency: 'Kz',
          duration_days: 30,
          is_active: true
        },
        {
          id: 'pricing-organization',
          account_type: 'organization',
          target_type: 'organization',
          price_amount: 10000,
          currency: 'Kz',
          duration_days: 30,
          is_active: true
        }
      ];
      return { data: wrapArray(fallbackPricing), error: null };
    },

    async updatePricing(accountType: 'profile' | 'organization', priceAmount: number, durationDays: number = 30): Promise<any> {
      const { data: existing } = await supabase
        .from('verification_pricing')
        .select('*')
        .eq('account_type', accountType)
        .maybeSingle();

      if (existing) {
        const { data, error } = await supabase
          .from('verification_pricing')
          .update({
            price_amount: Number(priceAmount),
            duration_days: Number(durationDays),
            updated_at: new Date().toISOString()
          })
          .eq('id', existing.id)
          .select()
          .maybeSingle();
        return { data: wrapObject(data), error };
      } else {
        const { data, error } = await supabase
          .from('verification_pricing')
          .insert({
            account_type: accountType,
            price_amount: Number(priceAmount),
            currency: 'Kz',
            duration_days: Number(durationDays),
            is_active: true,
            updated_at: new Date().toISOString()
          })
          .select()
          .maybeSingle();
        return { data: wrapObject(data), error };
      }
    },

    async checkPendingRequest(userId: string, targetType: 'profile' | 'organization', orgId?: string): Promise<boolean> {
      try {
        if (targetType === 'profile') {
          const { data } = await supabase
            .from('profile_verification_requests')
            .select('id, status')
            .eq('user_id', userId)
            .eq('status', 'pending')
            .maybeSingle();
          return !!data;
        } else {
          let query = supabase
            .from('organization_verification_requests')
            .select('id, status')
            .eq('status', 'pending');
          if (orgId) {
            query = query.eq('organization_id', orgId);
          } else {
            query = query.eq('requested_by', userId);
          }
          const { data } = await query.maybeSingle();
          return !!data;
        }
      } catch {
        return false;
      }
    },

    async requestProfileVerification(payload: {
      fullName: string;
      accountHandle: string;
      idType: string;
      idNumber: string;
      country: string;
      reason: string;
      frontFile: File;
      backFile: File;
      proofFile: File;
      priceAmount?: number;
    }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: 'Utilizador não autenticado' };

      const hasPending = await d1Client.verification.checkPendingRequest(user.id, 'profile');
      if (hasPending) {
        return { data: null, error: 'Já possui um pedido de verificação pessoal pendente sob análise.' };
      }

      const [frontPath, backPath, proofPath] = await Promise.all([
        d1Client.storage.uploadPrivateProof(user.id, 'id_front', payload.frontFile),
        d1Client.storage.uploadPrivateProof(user.id, 'id_back', payload.backFile),
        d1Client.storage.uploadPrivateProof(user.id, 'verification_proof', payload.proofFile)
      ]);

      const evidenceMeta = {
        full_name: payload.fullName,
        account_handle: payload.accountHandle,
        id_type: payload.idType,
        id_number: payload.idNumber,
        country: payload.country || 'Angola',
        reason: payload.reason,
        doc_front_path: frontPath,
        doc_back_path: backPath,
        proof_path: proofPath,
        submitted_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from('profile_verification_requests')
        .insert({
          user_id: user.id,
          status: 'pending',
          proof_path: proofPath,
          price_amount: Number(payload.priceAmount) || 5000,
          currency: 'Kz',
          duration_days: 30,
          explanation: payload.reason || '',
          evidence_url: JSON.stringify(evidenceMeta)
        })
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    async requestOrganizationVerification(payload: {
      organizationId?: string;
      organizationName: string;
      commercialName: string;
      nif?: string;
      country: string;
      municipality: string;
      description: string;
      registrationDoc?: File | null;
      isRegistrationExempt?: boolean;
      exemptReason?: string;
      repIdDoc?: File | null;
      isRepIdExempt?: boolean;
      repIdExemptReason?: string;
      proofFile: File;
      priceAmount?: number;
    }): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: 'Utilizador não autenticado' };

      const hasPending = await d1Client.verification.checkPendingRequest(user.id, 'organization', payload.organizationId);
      if (hasPending) {
        return { data: null, error: 'Já existe um pedido de verificação pendente para esta organização.' };
      }

      let regPath = '';
      if (payload.registrationDoc) {
        regPath = await d1Client.storage.uploadPrivateProof(user.id, 'org_registration', payload.registrationDoc);
      }

      let repPath = '';
      if (payload.repIdDoc) {
        repPath = await d1Client.storage.uploadPrivateProof(user.id, 'org_rep_id', payload.repIdDoc);
      }

      const proofPath = await d1Client.storage.uploadPrivateProof(user.id, 'org_proof', payload.proofFile);

      const evidenceMeta = {
        organization_name: payload.organizationName,
        commercial_name: payload.commercialName,
        nif: payload.nif || '',
        country: payload.country || 'Angola',
        municipality: payload.municipality || '',
        description: payload.description || '',
        registration_doc_path: regPath,
        is_registration_exempt: !!payload.isRegistrationExempt,
        registration_exempt_reason: payload.exemptReason || '',
        rep_id_doc_path: repPath,
        is_rep_id_exempt: !!payload.isRepIdExempt,
        rep_id_exempt_reason: payload.repIdExemptReason || '',
        proof_path: proofPath,
        submitted_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from('organization_verification_requests')
        .insert({
          organization_id: payload.organizationId || null,
          requested_by: user.id,
          status: 'pending',
          proof_path: proofPath,
          price_amount: Number(payload.priceAmount) || 10000,
          currency: 'Kz',
          duration_days: 30,
          evidence_url: JSON.stringify(evidenceMeta)
        })
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    async getMyRequests(userId: string): Promise<any> {
      try {
        const [pRes, oRes] = await Promise.all([
          supabase
            .from('profile_verification_requests')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false }),
          supabase
            .from('organization_verification_requests')
            .select('*, organizations(*)')
            .eq('requested_by', userId)
            .order('created_at', { ascending: false })
        ]);

        return {
          data: {
            profiles: pRes.data || [],
            organizations: oRes.data || []
          },
          error: pRes.error || oRes.error
        };
      } catch (err: any) {
        return { data: { profiles: [], organizations: [] }, error: err };
      }
    },

    async listVerificationRequests(): Promise<any> {
      const [pReqs, oReqs] = await Promise.all([
        supabase
          .from('profile_verification_requests')
          .select('*, profiles(*)')
          .order('created_at', { ascending: false }),
        supabase
          .from('organization_verification_requests')
          .select('*, organizations(*)')
          .order('created_at', { ascending: false })
      ]);
      return { 
        data: { 
          profiles: pReqs.data || [], 
          organizations: oReqs.data || [] 
        }, 
        error: pReqs.error || oReqs.error 
      };
    },

    async reviewVerification(
      requestId: string,
      targetType: 'profile' | 'organization',
      decision: 'approved' | 'rejected',
      note?: string,
      targetId?: string
    ): Promise<any> {
      const rpcName = targetType === 'profile' 
        ? 'admin_review_profile_verification' 
        : 'admin_review_organization_verification';
      
      let rpcSuccess = false;
      let rpcError = null;

      try {
        const res = await supabase.rpc(rpcName, { 
          p_request_id: requestId, 
          p_decision: decision, 
          p_note: note || '' 
        });
        if (!res.error) {
          rpcSuccess = true;
        } else {
          rpcError = res.error;
          console.warn(`RPC ${rpcName} retornou erro, aplicando fallback seguro:`, res.error.message);
        }
      } catch (err: any) {
        rpcError = err;
      }

      const table = targetType === 'profile' ? 'profile_verification_requests' : 'organization_verification_requests';
      const { data: updatedReq, error: updateErr } = await supabase
        .from(table)
        .update({
          status: decision,
          reviewed_at: new Date().toISOString()
        })
        .eq('id', requestId)
        .select()
        .maybeSingle();

      if (decision === 'approved') {
        const now = new Date();
        const durationDays = Number(updatedReq?.duration_days) || 30;
        const validUntil = new Date(now.getTime() + durationDays * 86400000).toISOString();

        if (targetType === 'profile') {
          const profileUserId = updatedReq?.user_id || targetId;
          if (profileUserId) {
            await supabase
              .from('profiles')
              .update({ 
                is_verified: true, 
                verified_at: now.toISOString(),
                verified_until: validUntil,
                updated_at: now.toISOString() 
              })
              .eq('user_id', profileUserId);
          }
        } else if (targetType === 'organization') {
          const orgId = updatedReq?.organization_id || targetId;
          if (orgId) {
            await supabase
              .from('organizations')
              .update({ 
                verification_status: 'verified', 
                verified_at: now.toISOString(),
                verified_until: validUntil,
                updated_at: now.toISOString() 
              })
              .eq('id', orgId);
          }
        }
      }

      return { data: updatedReq, error: rpcSuccess ? null : (updateErr || rpcError) };
    },

    getDiditConfig() {
      return {
        environment: 'LIVE' as const,
        applicationId: '62f38a2d-9350-4254-9434-c0d05fd3fea4',
        clientId: '_Yr1x4oNxr9LJCmbG_ivYw',
        individual: {
          workflowId: 'fbc9d30a-f5c7-495a-be80-ba5146674d9e',
          type: 'KYC' as const,
          priceKz: 5000,
        },
        organization: {
          workflowId: 'd6093bb1-ba84-44d0-b65c-196f169d942f',
          type: 'KYB' as const,
          priceKz: 10000,
        }
      };
    },

    async fetchLiveDiditConfig() {
      try {
        const res = await fetch('/api/didit/config');
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    },

    async checkSessionStatus(sessionOrRequestId: string) {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }
      const res = await fetch(`/api/verification/session/${encodeURIComponent(sessionOrRequestId)}`, {
        headers
      });
      const data = await res.json();
      return { data: res.ok ? data : null, error: res.ok ? null : (data?.error || 'Erro ao consultar verificação') };
    },

    async createDiditSession(payload: {
      targetType: 'profile' | 'organization';
      targetId: string;
      fullName: string;
      nifOrBi: string;
    }) {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user || !session?.access_token) {
        return { data: null, error: 'Não autenticado' };
      }

      const isOrg = payload.targetType === 'organization';
      const endpoint = isOrg ? '/api/verification/company/start' : '/api/verification/bi/start';

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({
            userId: user.id,
            targetId: payload.targetId,
            organizationId: isOrg ? payload.targetId : undefined,
            fullName: payload.fullName,
            companyName: isOrg ? payload.fullName : undefined,
            biNumber: !isOrg ? payload.nifOrBi : undefined,
            nif: isOrg ? payload.nifOrBi : undefined
          })
        });

        const text = await response.text();
        let resData: any = {};
        try {
          resData = JSON.parse(text);
        } catch {
          resData = { error: text || `Erro HTTP ${response.status}: resposta inválida do servidor` };
        }

        if (!response.ok || resData.error) {
          return { data: null, error: resData.error || `Erro ao iniciar sessão Didit LIVE (${response.status})` };
        }

        return {
          data: {
            environment: resData.environment || 'LIVE',
            workflowType: resData.workflowType || (isOrg ? 'KYB' : 'KYC'),
            sessionId: resData.sessionId,
            workflowId: resData.workflowId,
            verificationUrl: resData.verificationUrl,
            priceKz: resData.priceAOA || resData.priceKz,
            status: resData.status || 'payment_pending',
            requestId: resData.requestId
          },
          error: null
        };
      } catch (err: any) {
        console.error('Backend API request error:', err);
        return { data: null, error: err.message || 'Falha na comunicação com o servidor de verificação.' };
      }
    },

    async confirmPayment(payload: {
      requestId: string;
      targetType: 'profile' | 'organization';
      paymentMethod: string;
      phoneNumber?: string;
      captchaToken?: string;
    }) {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        return { data: null, error: 'Sessão expirada. Faça login novamente.' };
      }

      try {
        const res = await fetch('/api/verification/confirm-payment', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({
            requestId: payload.requestId,
            targetType: payload.targetType,
            paymentMethod: payload.paymentMethod,
            phoneNumber: payload.phoneNumber || '',
            turnstileToken: payload.captchaToken || ''
          })
        });

        const data = await res.json();
        if (!res.ok || data?.error) {
          return { data: null, error: data?.error || 'Falha ao confirmar pagamento.' };
        }

        return { data: data.request || data, error: null };
      } catch (err: any) {
        return { data: null, error: err?.message || 'Erro de rede ao confirmar pagamento.' };
      }
    },

    async adminUpdateBadge(payload: {
      requestId?: string;
      targetType: 'profile' | 'organization';
      targetId: string;
      decision: 'approved' | 'rejected' | 'subscription_expired' | 'badge_suspended' | 'not_verified';
      reason?: string;
    }) {
      const { data: { session } } = await supabase.auth.getSession();
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (!session?.access_token || !currentUser) {
        return { data: null, error: 'Autenticação administrativa necessária.' };
      }
      const cleanUuid = (payload.requestId || '').trim();
      const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanUuid);

      const apiRes = await tryApiJson('/api/verification/admin-badge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          ...payload,
          requestId: isValidUuid ? cleanUuid : undefined
        })
      });

      if (apiRes.available) {
        return {
          data: apiRes.json,
          error: apiRes.ok ? null : (apiRes.json?.error || 'Erro ao atualizar selo.')
        };
      }

      // Direct Supabase fallback for static deployments
      const isAdminCaller = await d1Client.isAdmin();
      if (!isAdminCaller) {
        return { data: null, error: 'Acesso restrito a administradores.' };
      }

      try {
        const nowIso = new Date().toISOString();
        const isApproved = payload.decision === 'approved';
        const isProfile = payload.targetType === 'profile';

        if (isValidUuid) {
          const reqTable = isProfile ? 'profile_verification_requests' : 'organization_verification_requests';
          await supabase
            .from(reqTable)
            .update({
              status: payload.decision,
              rejection_reason: isApproved ? null : (payload.reason || null),
              updated_at: nowIso
            })
            .eq('id', cleanUuid);
        }

        if (isProfile) {
          const { error: profErr } = await supabase
            .from('profiles')
            .update({
              is_verified: isApproved,
              updated_at: nowIso
            })
            .eq('user_id', payload.targetId);
          if (profErr) return { data: null, error: profErr.message };

          try {
            await supabase.from('notifications').insert({
              user_id: payload.targetId,
              actor_id: currentUser.id,
              title: isApproved ? 'Selo de Verificação Ativo' : 'Estado do Selo Atualizado',
              body: isApproved
                ? 'O teu selo de verificação KONECTA está ativo!'
                : payload.reason || `Estado da verificação alterado para: ${payload.decision}`,
              notification_type: 'official_notice',
              target_type: 'profile',
              target_id: payload.targetId,
              created_at: nowIso
            });
          } catch {}
        } else {
          const { error: orgErr } = await supabase
            .from('organizations')
            .update({
              is_verified: isApproved,
              updated_at: nowIso
            })
            .eq('id', payload.targetId);
          if (orgErr) return { data: null, error: orgErr.message };
        }

        return { data: { success: true, decision: payload.decision }, error: null };
      } catch (err: any) {
        return { data: null, error: err?.message || 'Erro ao atualizar selo.' };
      }
    },

    async suspendBadge(targetType: 'profile' | 'organization', targetId: string, requestId?: string, reason?: string) {
      return d1Client.verification.adminUpdateBadge({
        requestId,
        targetType,
        targetId,
        decision: 'badge_suspended',
        reason: reason || 'Selo suspenso pela administração.'
      });
    },

    async reactivateBadge(targetType: 'profile' | 'organization', targetId: string, requestId?: string) {
      return d1Client.verification.adminUpdateBadge({
        requestId,
        targetType,
        targetId,
        decision: 'approved'
      });
    },

    async renewSubscription(targetType: 'profile' | 'organization', targetId: string, requestId?: string) {
      return d1Client.verification.adminUpdateBadge({
        requestId,
        targetType,
        targetId,
        decision: 'approved'
      });
    }
  },

  subscriptions: {
    async listPlans(includeInactive = false): Promise<any> {
      let query = supabase.from('subscription_plans').select('*');
      if (!includeInactive) {
        query = query.eq('is_active', true);
      }
      const { data, error } = await query.order('price_amount', { ascending: true });
      return { data: wrapArray(data || []), error };
    },

    async createPlan(planData: {
      name: string;
      description?: string;
      price_amount: number;
      currency?: string;
      duration_days?: number;
      benefits?: string[];
      limits?: string;
      is_recommended?: boolean;
      is_active?: boolean;
    }): Promise<any> {
      const benefitsList = Array.isArray(planData.benefits) ? [...planData.benefits] : [];
      if (planData.limits && planData.limits.trim()) {
        benefitsList.push(`Limites: ${planData.limits.trim()}`);
      }

      const payload = {
        name: planData.name.trim(),
        description: planData.description?.trim() || '',
        price_amount: Number(planData.price_amount) || 0,
        currency: planData.currency || 'Kz',
        duration_days: Number(planData.duration_days) || 30,
        benefits: benefitsList,
        is_recommended: Boolean(planData.is_recommended),
        is_active: planData.is_active !== undefined ? Boolean(planData.is_active) : true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from('subscription_plans')
        .insert(payload)
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    async updatePlan(planId: string, planData: Partial<any>): Promise<any> {
      const payload: any = {
        updated_at: new Date().toISOString()
      };

      if (planData.name !== undefined) payload.name = planData.name;
      if (planData.description !== undefined) payload.description = planData.description;
      if (planData.price_amount !== undefined) payload.price_amount = Number(planData.price_amount);
      if (planData.currency !== undefined) payload.currency = planData.currency;
      if (planData.duration_days !== undefined) payload.duration_days = Number(planData.duration_days);
      if (planData.benefits !== undefined) payload.benefits = planData.benefits;
      if (planData.is_recommended !== undefined) payload.is_recommended = Boolean(planData.is_recommended);
      if (planData.is_active !== undefined) payload.is_active = Boolean(planData.is_active);

      const { data, error } = await supabase
        .from('subscription_plans')
        .update(payload)
        .eq('id', planId)
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    async togglePlanActive(planId: string, isActive: boolean): Promise<any> {
      const { data, error } = await supabase
        .from('subscription_plans')
        .update({
          is_active: isActive,
          updated_at: new Date().toISOString()
        })
        .eq('id', planId)
        .select()
        .single();
      return { data: wrapObject(data), error };
    },

    async deletePlan(planId: string): Promise<any> {
      const { error } = await supabase
        .from('subscription_plans')
        .delete()
        .eq('id', planId);
      return { success: !error, error };
    },

    async requestSubscription(planId: string): Promise<any> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { data: null, error: 'Não autenticado' };

      const { data, error } = await supabase
        .from('subscription_requests')
        .insert({
          user_id: user.id,
          plan_id: planId,
          status: 'awaiting_proof',
          currency: 'Kz',
          created_at: new Date().toISOString()
        })
        .select()
        .single();

      return { data: wrapObject(data), error };
    },

    async submitProof(requestId: string, proofPath: string, paymentMethod: string, paymentReference: string): Promise<any> {
      let rpcSuccess = false;
      let rpcError = null;

      try {
        const res = await supabase.rpc('submit_subscription_request_proof', {
          p_request_id: requestId,
          p_proof_path: proofPath,
          p_payment_method: paymentMethod || 'bank_transfer',
          p_payment_reference: paymentReference || `REF-${Date.now()}`
        });
        if (!res.error) {
          rpcSuccess = true;
        } else {
          rpcError = res.error;
          console.warn('RPC submit_subscription_request_proof aviso:', res.error.message);
        }
      } catch (err: any) {
        rpcError = err;
      }

      const { data, error } = await supabase
        .from('subscription_requests')
        .update({
          proof_path: proofPath,
          payment_method: paymentMethod,
          payment_reference: paymentReference,
          status: 'pending_review',
          updated_at: new Date().toISOString()
        })
        .eq('id', requestId)
        .select()
        .maybeSingle();

      return { data: wrapObject(data), error: rpcSuccess ? null : (error || rpcError) };
    },

    async getMySubscriptions(userId: string): Promise<any> {
      try {
        const [reqs, subs] = await Promise.all([
          supabase
            .from('subscription_requests')
            .select('*, subscription_plans(*)')
            .eq('user_id', userId)
            .order('created_at', { ascending: false }),
          supabase
            .from('user_subscriptions')
            .select('*, subscription_plans(*)')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
        ]);

        return {
          data: {
            requests: reqs.data || [],
            subscriptions: subs.data || []
          },
          error: reqs.error || subs.error
        };
      } catch (err: any) {
        return { data: { requests: [], subscriptions: [] }, error: err };
      }
    },

    async listSubscriptionRequests(): Promise<any> {
      const { data, error } = await supabase
        .from('subscription_requests')
        .select('*, profiles(*), subscription_plans(*)')
        .order('created_at', { ascending: false });
      return { data: wrapArray(data || []), error };
    },

    async listUserSubscriptions(): Promise<any> {
      const { data, error } = await supabase
        .from('user_subscriptions')
        .select('*, profiles(*), subscription_plans(*)')
        .order('created_at', { ascending: false });
      return { data: wrapArray(data || []), error };
    },

    async reviewSubscriptionRequest(
      requestId: string, 
      decision: 'approved' | 'rejected', 
      note?: string,
      planId?: string,
      userId?: string,
      durationDays: number = 30
    ): Promise<any> {
      let rpcSuccess = false;
      let rpcError = null;

      try {
        const res = await supabase.rpc('admin_review_subscription_request', {
          p_request_id: requestId,
          p_decision: decision,
          p_note: note || ''
        });
        if (!res.error) {
          rpcSuccess = true;
        } else {
          rpcError = res.error;
          console.warn('RPC admin_review_subscription_request aviso:', res.error.message);
        }
      } catch (err: any) {
        rpcError = err;
      }

      const { data: updatedReq, error: updateErr } = await supabase
        .from('subscription_requests')
        .update({
          status: decision,
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', requestId)
        .select()
        .maybeSingle();

      if (decision === 'approved') {
        const targetUserId = userId || updatedReq?.user_id;
        const targetPlanId = planId || updatedReq?.plan_id;

        if (targetUserId && targetPlanId) {
          const startDate = new Date();
          const periodEnd = new Date(startDate.getTime() + (Number(durationDays) || 30) * 86400000);
          await supabase
            .from('user_subscriptions')
            .insert({
              user_id: targetUserId,
              plan_id: targetPlanId,
              status: 'active',
              started_at: startDate.toISOString(),
              current_period_end: periodEnd.toISOString(),
              created_at: new Date().toISOString()
            });
        }
      }

      return { data: updatedReq, error: rpcSuccess ? null : (updateErr || rpcError) };
    },

    async getUserActiveSubscription(userId: string): Promise<any> {
      try {
        const { data, error } = await supabase
          .from('user_subscriptions')
          .select('*, subscription_plans(*)')
          .eq('user_id', userId)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (error || !data) return { data: null, error };

        // Expiration check
        if (data.current_period_end) {
          const endDate = new Date(data.current_period_end);
          if (endDate.getTime() < Date.now()) {
            return { data: null, error: null };
          }
        }
        return { data: wrapObject(data), error: null };
      } catch (err: any) {
        return { data: null, error: err };
      }
    }
  },

  settings: settingsService,

  blocks: blocksService,

  admin: {
    async getOverview(): Promise<{ stats: any; recentActivity: any[] }> {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (token) {
          const resp = await fetch('/api/admin/overview', {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (resp.ok) {
            const json = await resp.json();
            if (json?.success && json.stats) {
              return {
                stats: json.stats,
                recentActivity: Array.isArray(json.recentActivity) ? json.recentActivity : []
              };
            }
          }
        }
      } catch {}

      const activeThresholdIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const [
        usersRes,
        activePresenceRes,
        postsRes,
        reelsRes,
        orgsRes,
        commsRes,
        ideasRes,
        projectsRes,
        challengesRes,
        eventsRes,
        reportsRes,
        commentReportsRes,
        profVerifRes,
        orgVerifRes,
        queueRes,
        recentActionsRes
      ] = await Promise.allSettled([
        supabase.from('profiles').select('user_id', { count: 'exact', head: true }),
        supabase.from('user_presence').select('user_id', { count: 'exact', head: true }).gte('last_seen_at', activeThresholdIso),
        supabase.from('posts').select('id', { count: 'exact', head: true }).neq('status', 'removed'),
        supabase.from('reels').select('id', { count: 'exact', head: true }).neq('status', 'removed'),
        supabase.from('organizations').select('id', { count: 'exact', head: true }),
        supabase.from('communities').select('id', { count: 'exact', head: true }),
        supabase.from('ideas').select('id', { count: 'exact', head: true }),
        supabase.from('projects').select('id', { count: 'exact', head: true }),
        supabase.from('challenges').select('id', { count: 'exact', head: true }),
        supabase.from('events').select('id', { count: 'exact', head: true }),
        supabase.from('reports').select('id', { count: 'exact', head: true }).in('status', ['open', 'pending']),
        supabase.from('comment_reports').select('id', { count: 'exact', head: true }).in('status', ['open', 'pending']),
        supabase.from('profile_verification_requests').select('id', { count: 'exact', head: true }).in('status', ['pending', 'in_review', 'verification_pending']),
        supabase.from('organization_verification_requests').select('id', { count: 'exact', head: true }).in('status', ['pending', 'in_review', 'verification_pending']),
        supabase.from('content_moderation_queue').select('id', { count: 'exact', head: true }).in('status', ['pending', 'assigned', 'escalated', 'open', 'review']),
        supabase.from('moderation_actions').select('*').order('created_at', { ascending: false }).limit(15)
      ]);

      const countOf = (r: PromiseSettledResult<any>) =>
        r.status === 'fulfilled' && typeof r.value?.count === 'number' ? r.value.count : 0;

      return {
        stats: {
          users: countOf(usersRes),
          activeUsers: countOf(activePresenceRes),
          posts: countOf(postsRes),
          reels: countOf(reelsRes),
          organizations: countOf(orgsRes),
          communities: countOf(commsRes),
          ideas: countOf(ideasRes),
          projects: countOf(projectsRes),
          challenges: countOf(challengesRes),
          events: countOf(eventsRes),
          pendingReports: countOf(reportsRes) + countOf(commentReportsRes),
          pendingVerifications: countOf(profVerifRes) + countOf(orgVerifRes),
          pendingModeration: countOf(queueRes)
        },
        recentActivity:
          recentActionsRes.status === 'fulfilled' && Array.isArray(recentActionsRes.value?.data)
            ? recentActionsRes.value.data
            : []
      };
    },

    async getMetrics(): Promise<any> {
      const overview = await d1Client.admin.getOverview();
      return {
        data: {
          users: overview.stats.users || 0,
          activeUsers: overview.stats.activeUsers || 0,
          posts: overview.stats.posts || 0,
          reels: overview.stats.reels || 0,
          organizations: overview.stats.organizations || 0,
          ideas: overview.stats.ideas || 0,
          projects: overview.stats.projects || 0,
          challenges: overview.stats.challenges || 0,
          communities: overview.stats.communities || 0,
          events: overview.stats.events || 0,
          reports: overview.stats.pendingReports || 0,
          pendingVerifications: overview.stats.pendingVerifications || 0,
          pendingModeration: overview.stats.pendingModeration || 0,
          recentActivity: overview.recentActivity || []
        }
      };
    },

    async listUsers(params?: { q?: string; status?: string; limit?: number }): Promise<{ users: any[]; error?: string }> {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (token) {
        const qs = new URLSearchParams();
        if (params?.q) qs.set('q', params.q);
        if (params?.status) qs.set('status', params.status);
        if (params?.limit) qs.set('limit', String(params.limit));
        const apiRes = await tryApiJson(`/api/admin/users?${qs.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (apiRes.available && apiRes.ok) {
          return { users: Array.isArray(apiRes.json?.users) ? apiRes.json.users : [] };
        }
      }

      try {
        const search = String(params?.q || '').trim();
        const statusFilter = String(params?.status || 'all').trim().toLowerCase();
        const limit = Math.min(100, Math.max(10, Number(params?.limit) || 50));

        let query = supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(limit);

        if (search) {
          query = query.or(`display_name.ilike.%${search}%,username.ilike.%${search}%,province.ilike.%${search}%`);
        }
        if (statusFilter === 'suspended') {
          query = query.eq('account_status', 'suspended');
        } else if (statusFilter === 'verified') {
          query = query.eq('is_verified', true);
        }

        const { data: profs, error } = await query;
        if (error) {
          return { users: [], error: error.message || 'Não foi possível carregar a lista de utilizadores.' };
        }

        const userIds = (profs || []).map((p: any) => p.user_id).filter(Boolean);
        const rolesMap: Record<string, string[]> = {};
        const warningsCountMap: Record<string, number> = {};
        const presenceMap: Record<string, string> = {};

        if (userIds.length > 0) {
          const [rolesRes, warnRes, presRes] = await Promise.allSettled([
            supabase.from('user_roles').select('user_id, role').in('user_id', userIds),
            supabase.from('user_warnings').select('user_id').in('user_id', userIds),
            supabase.from('user_presence').select('user_id, last_seen_at').in('user_id', userIds)
          ]);

          if (rolesRes.status === 'fulfilled' && Array.isArray(rolesRes.value?.data)) {
            for (const r of rolesRes.value.data) {
              if (!rolesMap[r.user_id]) rolesMap[r.user_id] = [];
              rolesMap[r.user_id].push(r.role);
            }
          }
          if (warnRes.status === 'fulfilled' && Array.isArray(warnRes.value?.data)) {
            for (const w of warnRes.value.data) {
              warningsCountMap[w.user_id] = (warningsCountMap[w.user_id] || 0) + 1;
            }
          }
          if (presRes.status === 'fulfilled' && Array.isArray(presRes.value?.data)) {
            for (const p of presRes.value.data) {
              presenceMap[p.user_id] = p.last_seen_at;
            }
          }
        }

        const users = (profs || []).map((p: any) => ({
          ...p,
          id: p.user_id,
          full_name: p.display_name || p.username || 'Membro Konecta',
          roles: rolesMap[p.user_id] || ['member'],
          warnings_count: warningsCountMap[p.user_id] || 0,
          last_seen_at: presenceMap[p.user_id] || null,
          account_status: p.account_status || 'active'
        }));

        return { users };
      } catch (err: any) {
        return { users: [], error: err?.message || 'Não foi possível carregar a lista de utilizadores.' };
      }
    },

    async getUserDetail(userId: string): Promise<{ user: any | null; error?: string }> {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) return { user: null, error: 'Sessão expirada.' };

      const apiRes = await tryApiJson(`/api/admin/users/${encodeURIComponent(userId)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (apiRes.available) {
        if (!apiRes.ok) return { user: null, error: apiRes.json?.error || 'Erro ao carregar utilizador.' };
        return { user: apiRes.json?.user || null };
      }

      try {
        const [profRes, rolesRes, postsRes, reelsRes, warningsRes, verifRes, reportsAgainstRes] = await Promise.allSettled([
          supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
          supabase.from('user_roles').select('*').eq('user_id', userId),
          supabase.from('posts').select('id, body, status, visibility, shared_from_type, shared_from_id, created_at').eq('author_id', userId).order('created_at', { ascending: false }).limit(20),
          supabase.from('reels').select('id, caption, video_url, thumbnail_url, duration_seconds, status, created_at').eq('author_id', userId).order('created_at', { ascending: false }).limit(12),
          supabase.from('user_warnings').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
          supabase.from('profile_verification_requests').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(5),
          supabase.from('reports').select('*').eq('target_id', userId).order('created_at', { ascending: false }).limit(20)
        ]);

        const profile = profRes.status === 'fulfilled' ? profRes.value?.data : null;
        if (!profile) return { user: null, error: 'Perfil não encontrado.' };

        const rawUserPosts = postsRes.status === 'fulfilled' ? (postsRes.value?.data || []) : [];
        const rawUserReels = reelsRes.status === 'fulfilled' ? (reelsRes.value?.data || []) : [];

        const mediaMap = await hydrateClientContentTargets([
          ...rawUserPosts.map((p: any) => ({ content_type: 'post', content_id: p.id })),
          ...rawUserReels.map((r: any) => ({ content_type: 'reel', content_id: r.id }))
        ]);

        const hydratedPosts = rawUserPosts.map((p: any) => {
          const media = mediaMap[`post:${p.id}`];
          return {
            ...p,
            image_url: media?.image_url || null,
            thumbnail_url: media?.thumbnail_url || null,
            video_url: media?.video_url || null,
            media_type: media?.media_type || 'none',
            media_items: media?.media_items || []
          };
        });

        const hydratedReels = rawUserReels.map((r: any) => {
          const media = mediaMap[`reel:${r.id}`];
          return {
            ...r,
            video_url: r.video_url || media?.video_url || null,
            thumbnail_url: r.thumbnail_url || media?.thumbnail_url || cldVideoPoster(r.video_url)
          };
        });

        return {
          user: {
            ...profile,
            id: profile.user_id,
            roles: rolesRes.status === 'fulfilled' ? (rolesRes.value?.data || []).map((r: any) => r.role) : [],
            posts: hydratedPosts,
            reels: hydratedReels,
            warnings: warningsRes.status === 'fulfilled' ? (warningsRes.value?.data || []) : [],
            verificationRequests: verifRes.status === 'fulfilled' ? (verifRes.value?.data || []) : [],
            reports: reportsAgainstRes.status === 'fulfilled' ? (reportsAgainstRes.value?.data || []) : []
          }
        };
      } catch (err: any) {
        return { user: null, error: err?.message || 'Erro ao carregar utilizador.' };
      }
    },

    async updateUserStatus(userId: string, payload: { status: 'active' | 'suspended'; reason?: string; durationDays?: number }) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const apiRes = await tryApiJson(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(payload)
      });
      if (apiRes.available) {
        if (!apiRes.ok) throw new Error(apiRes.json?.error || 'Erro ao atualizar estado da conta.');
        return apiRes.json;
      }

      const { data: { user: adminUser } } = await supabase.auth.getUser();
      if (!adminUser || !(await d1Client.isAdmin())) {
        throw new Error('Acesso restrito a administradores.');
      }
      if (userId === adminUser.id && payload.status === 'suspended') {
        throw new Error('Não pode suspender a sua própria conta.');
      }
      const cleanReason = String(payload.reason || '').trim();
      if (payload.status === 'suspended' && cleanReason.length < 3) {
        throw new Error('Justificação obrigatória para suspensão (mín. 3 caracteres).');
      }

      const nowIso = new Date().toISOString();
      const suspendedUntil =
        payload.status === 'suspended' && Number(payload.durationDays) > 0
          ? new Date(Date.now() + Number(payload.durationDays) * 86400000).toISOString()
          : null;

      const { error } = await supabase
        .from('profiles')
        .update({
          account_status: payload.status,
          suspended_until: payload.status === 'suspended' ? suspendedUntil : null,
          suspension_reason: payload.status === 'suspended' ? cleanReason : null,
          updated_at: nowIso
        })
        .eq('user_id', userId);
      if (error) throw new Error(error.message);

      try {
        await supabase.from('moderation_actions').insert({
          moderator_id: adminUser.id,
          target_type: 'user',
          target_id: userId,
          target_author_id: userId,
          action: payload.status === 'suspended' ? 'suspend_user' : 'reactivate_user',
          reason: cleanReason || 'Conta reativada pela administração.',
          created_at: nowIso
        });
      } catch {}

      try {
        await supabase.from('notifications').insert({
          user_id: userId,
          actor_id: adminUser.id,
          title: payload.status === 'suspended' ? 'Conta Suspensa Temporariamente' : 'Conta Reativada',
          body:
            payload.status === 'suspended'
              ? `A sua conta foi suspensa pela moderação. Motivo: ${cleanReason}`
              : 'A sua conta foi reativada pela administração da KONECTA.',
          notification_type: 'moderation_decision',
          target_type: 'profile',
          target_id: userId,
          created_at: nowIso
        });
      } catch {}

      return { success: true, status: payload.status, suspended_until: suspendedUntil };
    },

    async warnUser(userId: string, payload: { reason: string; severity?: 'notice' | 'warning' | 'severe'; relatedReportId?: string }) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const apiRes = await tryApiJson(`/api/admin/users/${encodeURIComponent(userId)}/warn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(payload)
      });
      if (apiRes.available) {
        if (!apiRes.ok) throw new Error(apiRes.json?.error || 'Erro ao aplicar advertência.');
        return apiRes.json;
      }

      const { data: { user: adminUser } } = await supabase.auth.getUser();
      if (!adminUser || !(await d1Client.isAdmin())) {
        throw new Error('Acesso restrito a administradores.');
      }
      const cleanReason = String(payload.reason || '').trim();
      if (cleanReason.length < 3) {
        throw new Error('Motivo da advertência obrigatório (mín. 3 caracteres).');
      }
      const validSeverity = ['notice', 'warning', 'severe'].includes(String(payload.severity))
        ? String(payload.severity)
        : 'warning';
      const nowIso = new Date().toISOString();

      const { data: warning, error } = await supabase
        .from('user_warnings')
        .insert({
          user_id: userId,
          issued_by: adminUser.id,
          reason: cleanReason,
          severity: validSeverity,
          related_report_id: payload.relatedReportId || null,
          created_at: nowIso
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);

      try {
        await supabase.from('moderation_actions').insert({
          moderator_id: adminUser.id,
          target_type: 'user',
          target_id: userId,
          target_author_id: userId,
          action: 'warn_user',
          reason: cleanReason,
          created_at: nowIso
        });
      } catch {}

      try {
        await supabase.from('notifications').insert({
          user_id: userId,
          actor_id: adminUser.id,
          title: 'Advertência da Administração KONECTA',
          body: cleanReason,
          notification_type: 'moderation_decision',
          target_type: 'profile',
          target_id: userId,
          created_at: nowIso
        });
      } catch {}

      return { success: true, warning };
    },

    async updateUserRoles(userId: string, roles: string[]) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const apiRes = await tryApiJson(`/api/admin/users/${encodeURIComponent(userId)}/roles`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ roles })
      });
      if (apiRes.available) {
        if (!apiRes.ok) throw new Error(apiRes.json?.error || 'Erro ao atualizar permissões.');
        return apiRes.json;
      }

      const { data: { user: adminUser } } = await supabase.auth.getUser();
      if (!adminUser || !(await d1Client.isAdmin())) {
        throw new Error('Acesso restrito a administradores.');
      }

      const allowed = new Set(['admin', 'moderator', 'member']);
      const normalizedRoles = Array.from(
        new Set(
          (Array.isArray(roles) ? roles : [])
            .map((r: unknown) => String(r || '').trim().toLowerCase())
            .filter((r) => allowed.has(r))
        )
      );
      if (userId === adminUser.id && !normalizedRoles.includes('admin')) {
        throw new Error('Não pode remover o seu próprio cargo de administrador.');
      }

      await supabase.from('user_roles').delete().eq('user_id', userId);
      const toInsert = normalizedRoles.filter((r) => r !== 'member');
      if (toInsert.length > 0) {
        const { error } = await supabase.from('user_roles').insert(
          toInsert.map((role) => ({
            user_id: userId,
            role,
            created_at: new Date().toISOString()
          }))
        );
        if (error) throw new Error(error.message);
      }

      return { success: true, roles: normalizedRoles.length ? normalizedRoles : ['member'] };
    },

    async getModerationOverview(): Promise<any> {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (token) {
        const apiRes = await tryApiJson('/api/admin/moderation/overview', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (apiRes.available && apiRes.ok && apiRes.json?.success) {
          return apiRes.json;
        }
      }

      try {
        const [reportsRes, commentReportsRes, queueRes, appealsRes, actionsRes, postsRes, reelsRes, videosRes, orgPostsRes] = await Promise.allSettled([
          supabase.from('reports').select('*').order('created_at', { ascending: false }).limit(150),
          supabase.from('comment_reports').select('*').order('created_at', { ascending: false }).limit(150),
          supabase.from('content_moderation_queue').select('*').order('created_at', { ascending: false }).limit(350),
          supabase.from('moderation_appeals').select('*, moderation_actions(*)').order('created_at', { ascending: false }).limit(80),
          supabase.from('moderation_actions').select('*').order('created_at', { ascending: false }).limit(80),
          supabase.from('posts').select('id, author_id, body, status, created_at, visibility').order('created_at', { ascending: false }).limit(250),
          supabase.from('reels').select('id, author_id, caption, status, created_at, video_url, thumbnail_url').order('created_at', { ascending: false }).limit(250),
          supabase.from('videos').select('id, post_id, author_id, video_url, thumbnail_url, created_at, posts!videos_post_id_fkey(body, status)').order('created_at', { ascending: false }).limit(150),
          supabase.from('organization_posts').select('id, organization_id, author_id, title, content, media, status, created_at').order('created_at', { ascending: false }).limit(150)
        ]);

        const rawReports = reportsRes.status === 'fulfilled' && Array.isArray(reportsRes.value?.data) ? reportsRes.value.data : [];
        const rawCommentReports = commentReportsRes.status === 'fulfilled' && Array.isArray(commentReportsRes.value?.data) ? commentReportsRes.value.data : [];
        const unsortQueue = queueRes.status === 'fulfilled' && Array.isArray(queueRes.value?.data) ? [...queueRes.value.data] : [];
        const dbPosts = postsRes.status === 'fulfilled' && Array.isArray(postsRes.value?.data) ? postsRes.value.data : [];
        const dbReels = reelsRes.status === 'fulfilled' && Array.isArray(reelsRes.value?.data) ? reelsRes.value.data : [];
        const dbVideos = videosRes.status === 'fulfilled' && Array.isArray(videosRes.value?.data) ? videosRes.value.data : [];
        const dbOrgPosts = orgPostsRes.status === 'fulfilled' && Array.isArray(orgPostsRes.value?.data) ? orgPostsRes.value.data : [];

        const existingQueueKeys = new Set(
          unsortQueue.map((q: any) => `${q.content_type || 'post'}:${q.content_id}`)
        );
        const itemsToPersist: any[] = [];

        const videoPostIds = new Set(dbVideos.map((v: any) => v.post_id).filter(Boolean));

        for (const p of dbPosts) {
          if (videoPostIds.has(p.id)) continue;
          const key = `post:${p.id}`;
          if (!existingQueueKeys.has(key) && !existingQueueKeys.has(`posts:${p.id}`)) {
            existingQueueKeys.add(key);
            const pStat = String(p.status || '').toLowerCase();
            const initialQueueStatus =
              pStat === 'published' || pStat === 'approved'
                ? 'approved'
                : pStat === 'removed' || pStat === 'rejected' || pStat === 'blocked'
                  ? 'rejected'
                  : 'pending';
            const queueItem = {
              id: crypto.randomUUID(),
              content_type: 'post',
              content_id: p.id,
              submitted_by: p.author_id,
              status: initialQueueStatus,
              source: 'post_submission',
              priority: 2,
              content_excerpt: (p.body || '').slice(0, 500) || null,
              media_urls: [],
              created_at: p.created_at || new Date().toISOString()
            };
            unsortQueue.unshift(queueItem);
            itemsToPersist.push(queueItem);
          }
        }

        for (const r of dbReels) {
          const key = `reel:${r.id}`;
          if (!existingQueueKeys.has(key) && !existingQueueKeys.has(`reels:${r.id}`)) {
            existingQueueKeys.add(key);
            const rStat = String(r.status || 'published').toLowerCase();
            const initialQueueStatus =
              rStat === 'removed' || rStat === 'rejected' || rStat === 'blocked'
                ? 'rejected'
                : 'approved';
            const queueItem = {
              id: crypto.randomUUID(),
              content_type: 'reel',
              content_id: r.id,
              submitted_by: r.author_id,
              status: initialQueueStatus,
              source: 'reel_submission',
              priority: 2,
              content_excerpt: (r.caption || '').slice(0, 500) || null,
              media_urls: [r.thumbnail_url || r.video_url].filter(Boolean),
              created_at: r.created_at || new Date().toISOString()
            };
            unsortQueue.unshift(queueItem);
            itemsToPersist.push(queueItem);
          }
        }

        for (const v of dbVideos) {
          const key = `video:${v.id}`;
          if (!existingQueueKeys.has(key) && !existingQueueKeys.has(`videos:${v.id}`)) {
            existingQueueKeys.add(key);
            const vPost = Array.isArray(v.posts) ? v.posts[0] : v.posts;
            const vStat = String(vPost?.status || 'published').toLowerCase();
            const initialQueueStatus =
              vStat === 'removed' || vStat === 'rejected' || vStat === 'blocked'
                ? 'rejected'
                : 'approved';
            const queueItem = {
              id: crypto.randomUUID(),
              content_type: 'video',
              content_id: v.id,
              submitted_by: v.author_id,
              status: initialQueueStatus,
              source: 'video_submission',
              priority: 2,
              content_excerpt: (vPost?.body || '').slice(0, 500) || null,
              media_urls: [v.thumbnail_url || v.video_url].filter(Boolean),
              created_at: v.created_at || new Date().toISOString()
            };
            unsortQueue.unshift(queueItem);
            itemsToPersist.push(queueItem);
          }
        }

        for (const op of dbOrgPosts) {
          const key = `organization_post:${op.id}`;
          if (!existingQueueKeys.has(key) && !existingQueueKeys.has(`organization_posts:${op.id}`)) {
            existingQueueKeys.add(key);
            const opStat = String(op.status || '').toLowerCase();
            const initialQueueStatus =
              opStat === 'published' || opStat === 'approved'
                ? 'approved'
                : opStat === 'removed' || opStat === 'rejected' || opStat === 'blocked'
                  ? 'rejected'
                  : 'pending';
            const firstMedia = Array.isArray(op.media) && op.media.length > 0 ? op.media[0]?.url : null;
            const excerpt = [op.title, op.content].filter(Boolean).join(' — ').slice(0, 500) || null;
            const queueItem = {
              id: crypto.randomUUID(),
              content_type: 'organization_post',
              content_id: op.id,
              submitted_by: op.author_id,
              status: initialQueueStatus,
              source: 'org_post_submission',
              priority: 2,
              content_excerpt: excerpt,
              media_urls: firstMedia ? [firstMedia] : [],
              created_at: op.created_at || new Date().toISOString()
            };
            unsortQueue.unshift(queueItem);
            itemsToPersist.push(queueItem);
          }
        }

        if (itemsToPersist.length > 0) {
          void Promise.resolve(supabase.from('content_moderation_queue').insert(itemsToPersist)).catch(() => {});
        }

        const isPendingQ = (st: unknown) =>
          !st || ['pending', 'review', 'assigned', 'escalated', 'open'].includes(String(st).toLowerCase());
        const rawQueue = [...unsortQueue].sort((a: any, b: any) => {
          const aPend = isPendingQ(a?.status) ? 1 : 0;
          const bPend = isPendingQ(b?.status) ? 1 : 0;
          if (aPend !== bPend) return bPend - aPend;
          const prioDiff = (Number(b?.priority) || 0) - (Number(a?.priority) || 0);
          if (prioDiff !== 0) return prioDiff;
          return (Date.parse(b?.created_at || '') || 0) - (Date.parse(a?.created_at || '') || 0);
        });
        const rawAppeals = appealsRes.status === 'fulfilled' && Array.isArray(appealsRes.value?.data) ? appealsRes.value.data : [];
        const rawActions = actionsRes.status === 'fulfilled' && Array.isArray(actionsRes.value?.data) ? actionsRes.value.data : [];

        const allTargetRefs: Array<{ content_type: string; content_id: string }> = [];
        for (const r of rawReports) {
          if (r?.target_type && r?.target_id) allTargetRefs.push({ content_type: r.target_type, content_id: r.target_id });
        }
        for (const q of rawQueue) {
          if (q?.content_type && q?.content_id) allTargetRefs.push({ content_type: q.content_type, content_id: q.content_id });
        }
        for (const ap of rawAppeals) {
          const act = ap?.moderation_actions;
          if (act?.target_type && act?.target_id) allTargetRefs.push({ content_type: act.target_type, content_id: act.target_id });
        }
        for (const act of rawActions) {
          if (act?.target_type && act?.target_id) allTargetRefs.push({ content_type: act.target_type, content_id: act.target_id });
        }
        for (const cr of rawCommentReports) {
          if (cr?.comment_id) allTargetRefs.push({ content_type: 'comment', content_id: cr.comment_id });
        }

        const targetsMap = await hydrateClientContentTargets(allTargetRefs);

        const userIds = new Set<string>();
        for (const r of rawReports) {
          if (r.reporter_id) userIds.add(r.reporter_id);
          if (r.target_type === 'user' || r.target_type === 'profile') userIds.add(r.target_id);
        }
        for (const cr of rawCommentReports) {
          if (cr.reporter_id) userIds.add(cr.reporter_id);
        }
        Object.values(targetsMap).forEach((t: any) => {
          if (t?.author_id) userIds.add(t.author_id);
        });
        rawActions.forEach((a: any) => a?.moderator_id && userIds.add(a.moderator_id));
        rawAppeals.forEach((ap: any) => ap?.appellant_id && userIds.add(ap.appellant_id));

        const profilesMap: Record<string, any> = {};
        const uidList = Array.from(userIds).filter(Boolean);
        if (uidList.length > 0) {
          const { data: profs } = await supabase
            .from('profiles')
            .select('user_id, display_name, username, avatar_url, account_status')
            .in('user_id', uidList);
          for (const p of profs || []) profilesMap[p.user_id] = p;
        }

        const resolveTargetFor = (rawType?: string | null, rawId?: string | null) => {
          if (!rawType || !rawId) return null;
          return targetsMap[`${normalizeClientContentType(rawType)}:${rawId}`] || null;
        };

        const hydratedReports = rawReports.map((r: any) => {
          const target = resolveTargetFor(r.target_type, r.target_id);
          const authorId =
            target?.author_id || (r.target_type === 'user' || r.target_type === 'profile' ? r.target_id : null);
          return {
            ...r,
            reporter: profilesMap[r.reporter_id] || null,
            target_author: authorId ? profilesMap[authorId] || { user_id: authorId } : null,
            target_content: target
          };
        });

        const hydratedCommentReports = rawCommentReports.map((cr: any) => {
          const commentTarget = resolveTargetFor('comment', cr.comment_id);
          const comment = commentTarget
            ? {
                id: commentTarget.id,
                body: commentTarget.body,
                author_id: commentTarget.author_id,
                status: commentTarget.status,
                created_at: commentTarget.created_at,
                image_url: commentTarget.image_url,
                thumbnail_url: commentTarget.thumbnail_url,
                video_url: commentTarget.video_url,
                media_type: commentTarget.media_type
              }
            : null;
          return {
            ...cr,
            reporter: profilesMap[cr.reporter_id] || null,
            comment,
            target_content: commentTarget,
            target_author: comment?.author_id ? profilesMap[comment.author_id] || { user_id: comment.author_id } : null
          };
        });

        const hydratedQueue = rawQueue.map((q: any) => {
          const target = resolveTargetFor(q.content_type, q.content_id);
          return {
            ...q,
            target_content: target,
            target_author: target?.author_id ? profilesMap[target.author_id] || { user_id: target.author_id } : null
          };
        });

        const hydratedAppeals = rawAppeals.map((ap: any) => {
          const act = ap?.moderation_actions;
          const target = act ? resolveTargetFor(act.target_type, act.target_id) : null;
          return {
            ...ap,
            appellant: profilesMap[ap.appellant_id] || null,
            target_content: target
          };
        });

        const hydratedActions = rawActions.map((act: any) => ({
          ...act,
          moderator: profilesMap[act.moderator_id] || null,
          target_content: resolveTargetFor(act.target_type, act.target_id)
        }));

        return {
          success: true,
          reports: hydratedReports,
          commentReports: hydratedCommentReports,
          queue: hydratedQueue,
          appeals: hydratedAppeals,
          actions: hydratedActions
        };
      } catch {
        return { success: false, reports: [], commentReports: [], queue: [], appeals: [], actions: [] };
      }
    },

    async resolveReport(
      reportId: string,
      payload: {
        decision: 'approve_content' | 'remove_content' | 'dismiss_report' | 'suspend_user' | 'warn_user';
        justification: string;
      }
    ) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const apiRes = await tryApiJson(`/api/admin/reports/${encodeURIComponent(reportId)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(payload)
      });
      if (apiRes.available) {
        if (!apiRes.ok) throw new Error(apiRes.json?.error || 'Erro ao resolver denúncia.');
        return apiRes.json;
      }

      const { data: { user: adminUser } } = await supabase.auth.getUser();
      if (!adminUser || !(await d1Client.isAdmin())) {
        throw new Error('Acesso restrito a administradores.');
      }

      const cleanReason = String(payload.justification || '').trim();
      if (cleanReason.length < 3) {
        throw new Error('Justificação administrativa obrigatória (mín. 3 caracteres).');
      }

      const { data: reportRow, error: repErr } = await supabase
        .from('reports')
        .select('*')
        .eq('id', reportId)
        .maybeSingle();
      if (repErr || !reportRow) throw new Error('Denúncia não encontrada.');

      const nowIso = new Date().toISOString();
      const reportStatus = payload.decision === 'dismiss_report' ? 'dismissed' : 'resolved';
      const { error: updErr } = await supabase
        .from('reports')
        .update({
          status: reportStatus,
          resolution_note: cleanReason,
          resolved_by: adminUser.id,
          resolved_at: nowIso
        })
        .eq('id', reportId);
      if (updErr) throw new Error(updErr.message);

      const { data: queueRow } = await supabase
        .from('content_moderation_queue')
        .select('id')
        .eq('report_id', reportId)
        .maybeSingle();

      if (queueRow?.id) {
        const queueDecision =
          payload.decision === 'remove_content'
            ? 'reject'
            : payload.decision === 'approve_content' || payload.decision === 'dismiss_report'
              ? 'approve'
              : 'escalate';
        try {
          await supabase.rpc('moderation_decide', {
            p_queue_id: queueRow.id,
            p_decision: queueDecision,
            p_reason: cleanReason
          });
        } catch {
          await supabase
            .from('content_moderation_queue')
            .update({
              status: queueDecision === 'reject' ? 'rejected' : queueDecision === 'escalate' ? 'escalated' : 'approved',
              decision_reason: cleanReason,
              assigned_to: adminUser.id,
              reviewed_at: nowIso
            })
            .eq('id', queueRow.id);
        }
      }

      let targetAuthorId: string | null =
        reportRow.target_type === 'user' || reportRow.target_type === 'profile' ? reportRow.target_id : null;

      const contentTable =
        reportRow.target_type === 'post'
          ? 'posts'
          : reportRow.target_type === 'reel'
            ? 'reels'
            : reportRow.target_type === 'idea'
              ? 'ideas'
              : reportRow.target_type === 'organization_post'
                ? 'organization_posts'
                : null;

      if (contentTable && reportRow.target_id) {
        const { data: targetItem } = await supabase
          .from(contentTable)
          .select('id, author_id')
          .eq('id', reportRow.target_id)
          .maybeSingle();
        if (targetItem?.author_id) targetAuthorId = targetItem.author_id;

        if (payload.decision === 'remove_content') {
          await supabase.from(contentTable).update({ status: 'removed', updated_at: nowIso }).eq('id', reportRow.target_id);
        } else if (payload.decision === 'approve_content') {
          await supabase.from(contentTable).update({ status: 'published', updated_at: nowIso }).eq('id', reportRow.target_id);
        }
      }

      if (payload.decision === 'suspend_user' && targetAuthorId && targetAuthorId !== adminUser.id) {
        await supabase
          .from('profiles')
          .update({
            account_status: 'suspended',
            suspension_reason: cleanReason,
            updated_at: nowIso
          })
          .eq('user_id', targetAuthorId);
      }

      if (payload.decision === 'warn_user' && targetAuthorId) {
        await supabase.from('user_warnings').insert({
          user_id: targetAuthorId,
          issued_by: adminUser.id,
          reason: cleanReason,
          severity: 'warning',
          related_report_id: reportId,
          created_at: nowIso
        });
      }

      try {
        await supabase.from('moderation_actions').insert({
          moderator_id: adminUser.id,
          target_type: reportRow.target_type || 'report',
          target_id: reportRow.target_id || reportId,
          target_author_id: targetAuthorId,
          action: payload.decision,
          reason: cleanReason,
          created_at: nowIso
        });
      } catch {}

      if (targetAuthorId && ['approve_content', 'remove_content', 'warn_user', 'suspend_user'].includes(payload.decision)) {
        try {
          await supabase.from('notifications').insert({
            user_id: targetAuthorId,
            actor_id: adminUser.id,
            title:
              payload.decision === 'approve_content'
                ? 'Conteúdo Aprovado'
                : payload.decision === 'remove_content'
                  ? 'Conteúdo Removido pela Moderação'
                  : payload.decision === 'suspend_user'
                    ? 'Conta Suspensa pela Moderação'
                    : 'Advertência da Moderação',
            body: cleanReason,
            notification_type: 'moderation_decision',
            target_type: reportRow.target_type || 'moderation_action',
            target_id: reportRow.target_id || reportId,
            created_at: nowIso
          });
        } catch {}
      }

      if (typeof window !== 'undefined') {
        if (contentTable === 'posts') window.dispatchEvent(new CustomEvent('konecta-posts-updated'));
        if (contentTable === 'reels') window.dispatchEvent(new CustomEvent('konecta-reels-updated'));
        window.dispatchEvent(new CustomEvent('konecta-notifications-updated'));
      }

      return { success: true, reportStatus, decision: payload.decision };
    },

    async resolveCommentReport(
      reportId: string,
      payload: {
        decision: 'approve_content' | 'remove_content' | 'dismiss_report' | 'warn_user';
        justification: string;
      }
    ) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const apiRes = await tryApiJson(`/api/admin/comment-reports/${encodeURIComponent(reportId)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(payload)
      });
      if (apiRes.available) {
        if (!apiRes.ok) throw new Error(apiRes.json?.error || 'Erro ao resolver denúncia de comentário.');
        return apiRes.json;
      }

      const { data: { user: adminUser } } = await supabase.auth.getUser();
      if (!adminUser || !(await d1Client.isAdmin())) {
        throw new Error('Acesso restrito a administradores.');
      }

      const cleanReason = String(payload.justification || '').trim();
      if (cleanReason.length < 3) {
        throw new Error('Justificação administrativa obrigatória (mín. 3 caracteres).');
      }

      const { data: crRow, error: crErr } = await supabase
        .from('comment_reports')
        .select('*')
        .eq('id', reportId)
        .maybeSingle();
      if (crErr || !crRow) throw new Error('Denúncia de comentário não encontrada.');

      const nowIso = new Date().toISOString();
      const nextStatus = payload.decision === 'dismiss_report' ? 'dismissed' : 'resolved';
      const { error: updErr } = await supabase
        .from('comment_reports')
        .update({ status: nextStatus, updated_at: nowIso })
        .eq('id', reportId);
      if (updErr) throw new Error(updErr.message);

      let commentAuthorId: string | null = null;
      if (crRow.comment_id) {
        const { data: cRow } = await supabase
          .from('post_comments')
          .select('id, author_id')
          .eq('id', crRow.comment_id)
          .maybeSingle();
        commentAuthorId = cRow?.author_id || null;

        if (payload.decision === 'remove_content') {
          await supabase.from('post_comments').update({ status: 'removed', updated_at: nowIso }).eq('id', crRow.comment_id);
        } else if (payload.decision === 'approve_content') {
          await supabase.from('post_comments').update({ status: 'published', updated_at: nowIso }).eq('id', crRow.comment_id);
        }
      }

      if (payload.decision === 'warn_user' && commentAuthorId) {
        await supabase.from('user_warnings').insert({
          user_id: commentAuthorId,
          issued_by: adminUser.id,
          reason: cleanReason,
          severity: 'warning',
          created_at: nowIso
        });
      }

      try {
        await supabase.from('moderation_actions').insert({
          moderator_id: adminUser.id,
          target_type: 'comment',
          target_id: crRow.comment_id || reportId,
          target_author_id: commentAuthorId,
          action: payload.decision,
          reason: cleanReason,
          created_at: nowIso
        });
      } catch {}

      if (commentAuthorId && ['remove_content', 'warn_user'].includes(payload.decision)) {
        try {
          await supabase.from('notifications').insert({
            user_id: commentAuthorId,
            actor_id: adminUser.id,
            title: payload.decision === 'remove_content' ? 'Comentário Removido pela Moderação' : 'Advertência sobre Comentário',
            body: cleanReason,
            notification_type: 'moderation_decision',
            target_type: 'comment',
            target_id: crRow.comment_id || reportId,
            created_at: nowIso
          });
        } catch {}
      }

      return { success: true, status: nextStatus, decision: payload.decision };
    },

    async listAdminMessages(): Promise<any[]> {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) return [];

      const apiRes = await tryApiJson('/api/admin/messages', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (apiRes.available && apiRes.ok) {
        return Array.isArray(apiRes.json?.messages) ? apiRes.json.messages : [];
      }

      try {
        const { data: messages, error } = await supabase
          .from('admin_messages')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(60);
        if (error || !messages) return [];

        const msgIds = messages.map((m: any) => m.id).filter(Boolean);
        const statsMap: Record<string, { total: number; read: number }> = {};
        if (msgIds.length > 0) {
          const { data: recRows } = await supabase
            .from('admin_message_recipients')
            .select('message_id, read_at')
            .in('message_id', msgIds);
          for (const r of recRows || []) {
            if (!statsMap[r.message_id]) statsMap[r.message_id] = { total: 0, read: 0 };
            statsMap[r.message_id].total += 1;
            if (r.read_at) statsMap[r.message_id].read += 1;
          }
        }

        return messages.map((m: any) => ({
          ...m,
          delivered_count: statsMap[m.id]?.total ?? m.recipient_count ?? 0,
          read_count: statsMap[m.id]?.read ?? 0
        }));
      } catch {
        return [];
      }
    },

    async getAdminMessageRecipients(messageId: string): Promise<any[]> {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) return [];

      const apiRes = await tryApiJson(`/api/admin/messages/${encodeURIComponent(messageId)}/recipients`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (apiRes.available && apiRes.ok) {
        return Array.isArray(apiRes.json?.recipients) ? apiRes.json.recipients : [];
      }

      try {
        const { data: recipients, error } = await supabase
          .from('admin_message_recipients')
          .select('*')
          .eq('message_id', messageId)
          .order('read_at', { ascending: false, nullsFirst: false })
          .limit(300);
        if (error || !recipients) return [];

        const userIds = Array.from(new Set(recipients.map((r: any) => r.recipient_id).filter(Boolean)));
        const profMap: Record<string, any> = {};
        if (userIds.length > 0) {
          const { data: profs } = await supabase
            .from('profiles')
            .select('user_id, display_name, username, avatar_url')
            .in('user_id', userIds);
          for (const p of profs || []) profMap[p.user_id] = p;
        }

        return recipients.map((r: any) => ({
          ...r,
          profile: profMap[r.recipient_id] || null
        }));
      } catch {
        return [];
      }
    },

    async sendAdminMessage(payload: {
      title: string;
      body: string;
      messageType: 'individual' | 'broadcast' | 'group' | 'official_notice' | 'platform_update';
      targetScope: 'individual' | 'group' | 'all';
      recipientIds?: string[];
      groupFilter?: { segment?: string; province?: string };
      actionUrl?: string | null;
      sendPush?: boolean;
    }) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const { data: { user: adminUser } } = await supabase.auth.getUser();
      if (!token || !adminUser) throw new Error('Autenticação obrigatória.');

      // 1. Try local Express API when running with backend server
      const apiRes = await tryApiJson('/api/admin/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      if (apiRes.available) {
        if (!apiRes.ok) throw new Error(apiRes.json?.error || 'Erro ao enviar mensagem administrativa.');
        return apiRes.json;
      }

      // 2. Primary production path on static Netlify: Supabase Edge Function `admin-send-message`
      try {
        const { data: edgeData, error: edgeError } = await supabase.functions.invoke('admin-send-message', {
          body: payload
        });
        if (!edgeError && edgeData?.success) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('konecta-notifications-updated'));
          }
          return edgeData;
        }
        if (edgeData?.error && /reservado|obrigatóri|inválido|encontrado/i.test(String(edgeData.error))) {
          throw new Error(edgeData.error);
        }
      } catch (edgeEx: any) {
        if (edgeEx?.message && /reservado|obrigatóri|inválido|encontrado/i.test(edgeEx.message)) {
          throw edgeEx;
        }
      }

      // 3. Direct Supabase authenticated admin fallback
      if (!(await d1Client.isAdmin())) {
        throw new Error('Acesso reservado a administradores autorizados.');
      }

      const cleanTitle = String(payload.title || '').trim().slice(0, 140);
      const cleanBody = String(payload.body || '').trim().slice(0, 2000);
      if (!cleanTitle || !cleanBody) {
        throw new Error('Título e mensagem são obrigatórios.');
      }

      let targetUserIds: string[] = [];
      if (payload.targetScope === 'individual') {
        targetUserIds = Array.from(
          new Set((payload.recipientIds || []).map((id) => String(id || '').trim()).filter(Boolean))
        );
      } else if (payload.targetScope === 'group') {
        const segment = String(payload.groupFilter?.segment || 'all');
        if (segment === 'organizations') {
          const { data: orgs } = await supabase.from('organizations').select('owner_id');
          targetUserIds = Array.from(new Set((orgs || []).map((o: any) => o.owner_id).filter(Boolean)));
        } else {
          let q = supabase.from('profiles').select('user_id');
          if (segment === 'verified') q = q.eq('is_verified', true);
          if (segment === 'unverified') q = q.eq('is_verified', false);
          if (payload.groupFilter?.province) q = q.eq('province', String(payload.groupFilter.province));
          const { data: profs } = await q;
          targetUserIds = Array.from(new Set((profs || []).map((p: any) => p.user_id).filter(Boolean)));
        }
      } else {
        const { data: profs } = await supabase.from('profiles').select('user_id');
        targetUserIds = Array.from(new Set((profs || []).map((p: any) => p.user_id).filter(Boolean)));
      }

      if (targetUserIds.length === 0) {
        throw new Error('Nenhum destinatário encontrado para o grupo selecionado.');
      }

      const nowIso = new Date().toISOString();
      const { data: insertedMsg, error: msgErr } = await supabase
        .from('admin_messages')
        .insert({
          id: crypto.randomUUID(),
          sender_id: adminUser.id,
          title: cleanTitle,
          body: cleanBody,
          message_type: payload.messageType,
          target_scope: payload.targetScope,
          target_filter: payload.targetScope === 'group' ? payload.groupFilter || {} : {},
          action_url: payload.actionUrl || null,
          send_push: Boolean(payload.sendPush),
          recipient_count: targetUserIds.length,
          created_at: nowIso
        })
        .select('*')
        .single();

      if (msgErr || !insertedMsg) {
        throw new Error(msgErr?.message || 'Erro ao gravar mensagem administrativa.');
      }

      const notifType =
        payload.messageType === 'platform_update'
          ? 'platform_update'
          : payload.messageType === 'official_notice'
            ? 'official_notice'
            : 'admin_message';

      const notificationIdMap = new Map<string, string>();
      for (let i = 0; i < targetUserIds.length; i += 100) {
        const chunk = targetUserIds.slice(i, i + 100);
        try {
          const { data: createdNotifs } = await supabase
            .from('notifications')
            .insert(
              chunk.map((uid) => ({
                user_id: uid,
                actor_id: adminUser.id,
                title: cleanTitle,
                body: cleanBody,
                notification_type: notifType,
                target_type: 'admin_message',
                target_id: insertedMsg.id,
                created_at: nowIso
              }))
            )
            .select('id, user_id');
          for (const n of createdNotifs || []) {
            if (n?.user_id && n?.id) notificationIdMap.set(n.user_id, n.id);
          }
        } catch {}

        try {
          await supabase.from('admin_message_recipients').insert(
            chunk.map((uid) => ({
              message_id: insertedMsg.id,
              recipient_id: uid,
              notification_id: notificationIdMap.get(uid) || null,
              delivered_at: nowIso,
              created_at: nowIso
            }))
          );
        } catch {}
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('konecta-notifications-updated'));
      }

      return { success: true, message: insertedMsg, recipientCount: targetUserIds.length };
    },

    async getDailyEngagement(
      days: EngagementWindowDays = 14
    ): Promise<{ data: DailyEngagementSummary | null; error: string | null }> {
      const safeDays = normalizeEngagementWindowDays(days);
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (token) {
          const resp = await fetch(`/api/admin/engagement-daily?days=${safeDays}`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
          if (resp.ok) {
            const payload = await resp.json();
            if (payload?.summary) {
              return { data: payload.summary as DailyEngagementSummary, error: null };
            }
          }
        }
      } catch {
        // Fallback to direct Supabase queries below if backend endpoint is unavailable
      }

      try {
        const startIso = getWindowStartIso(safeDays);
        const [ideasRes, votesRes, ideaCommentsRes, postCommentsRes, postsRes] = await Promise.allSettled([
          supabase.from('ideas').select('created_at, status').gte('created_at', startIso).limit(10000),
          supabase.from('idea_votes').select('created_at').gte('created_at', startIso).limit(10000),
          supabase.from('idea_comments').select('created_at').gte('created_at', startIso).limit(10000),
          supabase.from('post_comments').select('created_at, status').gte('created_at', startIso).limit(10000),
          supabase.from('posts').select('created_at, status').gte('created_at', startIso).limit(10000),
        ]);

        const extractRows = (result: PromiseSettledResult<any>) => {
          if (result.status !== 'fulfilled') return [];
          if (result.value?.error || !Array.isArray(result.value?.data)) return [];
          return result.value.data;
        };

        const summary = aggregateDailyEngagement({
          days: safeDays,
          ideas: extractRows(ideasRes),
          ideaVotes: extractRows(votesRes),
          ideaComments: extractRows(ideaCommentsRes),
          postComments: extractRows(postCommentsRes),
          posts: extractRows(postsRes),
        });

        return { data: summary, error: null };
      } catch (err: any) {
        return {
          data: null,
          error: err?.message || 'Erro ao carregar métricas diárias de engajamento.',
        };
      }
    },

    async getModerationQueue(): Promise<any> {
      try {
        const { data, error } = await supabase
          .from('content_moderation_queue')
          .select('*')
          .in('status', ['pending', 'assigned', 'escalated', 'open', 'review'])
          .order('priority', { ascending: false })
          .order('created_at', { ascending: true });
        return { data: wrapArray(data || []), error };
      } catch (err) {
        console.warn('Erro ao carregar fila de moderação:', err);
        return { data: wrapArray([]), error: err };
      }
    },

    async takeModerationAction(queueId: string, action: 'approve' | 'reject' | 'escalate', reason: string): Promise<any> {
      if (!reason || reason.trim().length < 3) {
        return { data: null, error: { message: 'O motivo é obrigatório (mínimo 3 caracteres).' } };
      }
      const cleanReason = reason.trim();
      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const token = sessionData?.session?.access_token;
          if (token) {
            const resp = await fetch(`/api/admin/moderation/queue/${encodeURIComponent(queueId)}/decide`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
              },
              body: JSON.stringify({ action, reason: cleanReason })
            });
            const contentType = (resp.headers.get('content-type') || '').toLowerCase();
            const isJsonResponse = contentType.includes('application/json');
            const jsonPayload = isJsonResponse ? await resp.json().catch(() => null) : null;

            if (resp.ok && jsonPayload?.success === true) {
              return { data: jsonPayload, error: null };
            }

            if (resp.ok && isJsonResponse && jsonPayload && jsonPayload.success === false) {
              return {
                data: null,
                error: { message: jsonPayload.error || 'A decisão de moderação foi recusada pelo servidor.' }
              };
            }

            // Explicit client/auth/conflict error from API JSON or 401/403/409
            if (resp.status === 400 || resp.status === 401 || resp.status === 403 || resp.status === 409) {
              return {
                data: null,
                error: {
                  message:
                    jsonPayload?.error ||
                    (resp.status === 401 || resp.status === 403
                      ? 'Sem autorização administrativa para executar esta decisão.'
                      : resp.status === 409
                        ? 'Este item já foi decidido anteriormente.'
                        : `Dados inválidos para decisão (${resp.status}).`)
                }
              };
            }
            // Non-JSON 200 (e.g. SPA HTML rewrite), 404, or 5xx falls through to direct Supabase RPC
          }
        } catch {
          // Network/API unavailable: fall back to direct Supabase RPC below
        }
      }
      try {
        const { data, error } = await supabase.rpc('moderation_decide', {
          p_queue_id: queueId,
          p_decision: action,
          p_reason: cleanReason
        });
        if (error) {
          console.error('Erro na RPC moderation_decide:', error);
          return { data: null, error };
        }
        if (data && typeof data === 'object' && (data as any).success === false) {
          return {
            data: null,
            error: { message: (data as any).error || 'A RPC moderation_decide recusou a operação.' }
          };
        }
        return { data, error: null };
      } catch (err: any) {
        console.error('Falha ao executar moderation_decide:', err);
        return { data: null, error: err };
      }
    },

    async decideAppeal(appealId: string, accept: boolean, note: string): Promise<any> {
      try {
        const { data, error } = await supabase.rpc('moderation_appeal_decide', {
          p_appeal_id: appealId,
          p_accept: accept,
          p_note: (note || '').trim()
        });
        if (error) {
          return { data: null, error };
        }
        return { data, error: null };
      } catch (err: any) {
        return { data: null, error: err };
      }
    },

    async listAppeals(): Promise<any> {
      const { data, error } = await supabase
        .from('moderation_appeals')
        .select('*, moderation_actions(*)')
        .order('created_at', { ascending: false });
      return { data: wrapArray(data || []), error };
    },

    async listActions(): Promise<any> {
      const { data, error } = await supabase
        .from('moderation_actions')
        .select('*')
        .order('created_at', { ascending: false });
      return { data: wrapArray(data || []), error };
    }
  },

  async isAdmin(): Promise<boolean> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    // Strictly validate against Supabase is_konecta_admin() RPC and user_roles table
    try {
      const { data, error } = await supabase.rpc('is_konecta_admin');
      if (!error && data === true) {
        return true;
      }
    } catch (err) {
      console.warn('RPC is_konecta_admin notice:', err);
    }

    try {
      const { data: roles } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .in('role', ['admin', 'super_admin'])
        .limit(1);
      if (Array.isArray(roles) && roles.length > 0) return true;
    } catch {
      // ignore
    }

    return false;
  },

  favorites: {
    _readLocal(userId: string): { books: string[]; ideas: string[] } {
      try {
        const raw = localStorage.getItem(`konecta_favorites_${userId}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            books: Array.isArray(parsed.books) ? parsed.books : [],
            ideas: Array.isArray(parsed.ideas) ? parsed.ideas : []
          };
        }
      } catch {}
      return { books: [], ideas: [] };
    },

    _writeLocal(userId: string, data: { books: string[]; ideas: string[] }) {
      try {
        localStorage.setItem(`konecta_favorites_${userId}`, JSON.stringify(data));
      } catch {}
    },

    async listIds(): Promise<{ posts: string[]; books: string[]; reels: string[]; ideas: string[] }> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { posts: [], books: [], reels: [], ideas: [] };

      const [savedPostsRes, savedReelsRes] = await Promise.all([
        supabase.from('saved_posts').select('post_id').eq('user_id', user.id),
        supabase.from('reel_saves').select('reel_id').eq('user_id', user.id)
      ]);

      let books: string[] = this._readLocal(user.id).books;
      let ideas: string[] = this._readLocal(user.id).ideas;

      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (token) {
          const resp = await fetch('/api/favorites', {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (resp.ok) {
            const json = await resp.json();
            if (json?.success) {
              const mergedBooks = Array.from(new Set([...(json.books || []), ...books]));
              const mergedIdeas = Array.from(new Set([...(json.ideas || []), ...ideas]));
              books = mergedBooks;
              ideas = mergedIdeas;
              this._writeLocal(user.id, { books, ideas });
            }
          }
        }
      } catch {}

      return {
        posts: (savedPostsRes.data || []).map((r: any) => r.post_id).filter(Boolean),
        reels: (savedReelsRes.data || []).map((r: any) => r.reel_id).filter(Boolean),
        books,
        ideas
      };
    },

    async toggle(
      type: 'post' | 'book' | 'reel' | 'idea',
      itemId: string,
      currentlyBookmarked?: boolean
    ): Promise<{ success: boolean; bookmarked: boolean }> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !itemId) return { success: false, bookmarked: false };

      if (type === 'post') {
        const active = typeof currentlyBookmarked === 'boolean'
          ? currentlyBookmarked
          : (await this.listIds()).posts.includes(itemId);
        await d1Client.posts.toggleBookmark(itemId, active);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('konecta-favorites-updated'));
        }
        return { success: true, bookmarked: !active };
      }

      if (type === 'reel') {
        const active = typeof currentlyBookmarked === 'boolean'
          ? currentlyBookmarked
          : (await this.listIds()).reels.includes(itemId);
        await d1Client.reels.toggleSave(itemId, active);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('konecta-favorites-updated'));
        }
        return { success: true, bookmarked: !active };
      }

      const local = this._readLocal(user.id);
      const key = type === 'book' ? 'books' : 'ideas';
      const exists = local[key].includes(itemId);
      const shouldRemove = typeof currentlyBookmarked === 'boolean' ? currentlyBookmarked : exists;
      const nextList = shouldRemove
        ? local[key].filter((id) => id !== itemId)
        : exists ? local[key] : [itemId, ...local[key]];
      const nextLocal = { ...local, [key]: nextList };
      this._writeLocal(user.id, nextLocal);

      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (token) {
          await fetch('/api/favorites/toggle', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ type, itemId, currentlyBookmarked: shouldRemove })
          });
        }
      } catch {}

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('konecta-favorites-updated'));
      }
      return { success: true, bookmarked: !shouldRemove };
    },

    async listDetailed(): Promise<{ posts: any[]; books: any[]; reels: any[]; ideas: any[] }> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { posts: [], books: [], reels: [], ideas: [] };

      const ids = await this.listIds();

      const [postsRes, booksRes, ideasRes, allReelsRes] = await Promise.all([
        d1Client.posts.getBookmarks(),
        ids.books.length > 0
          ? supabase.from('author_books').select('*').in('id', ids.books)
          : Promise.resolve({ data: [] }),
        ids.ideas.length > 0
          ? supabase.from('ideas').select('*, idea_votes(*), idea_comments(*)').in('id', ids.ideas)
          : Promise.resolve({ data: [] }),
        ids.reels.length > 0 ? d1Client.reels.list(80) : Promise.resolve({ data: { data: [] } })
      ]);

      const rawBooks = booksRes?.data || [];
      const bookAuthorIds = Array.from(new Set(rawBooks.map((b: any) => b.author_id).filter(Boolean)));
      const rawIdeas = ideasRes?.data || [];
      const ideaAuthorIds = Array.from(new Set(rawIdeas.map((i: any) => i.author_id).filter(Boolean)));
      const allAuthorIds = Array.from(new Set([...bookAuthorIds, ...ideaAuthorIds]));

      const profMap: Record<string, any> = {};
      if (allAuthorIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('user_id', allAuthorIds);
        (profs || []).forEach((p: any) => {
          profMap[p.user_id] = { ...p, id: p.user_id, full_name: p.display_name || p.username || 'Membro Konecta' };
        });
      }

      const books = rawBooks.map((b: any) => ({
        ...b,
        profiles: profMap[b.author_id] || { id: b.author_id, full_name: 'Autor Konecta' }
      }));

      const ideas = rawIdeas.map((i: any) => ({
        ...i,
        votes_count: i.idea_votes?.length || 0,
        comments_count: i.idea_comments?.length || 0,
        profiles: profMap[i.author_id] || { id: i.author_id, full_name: 'Inovador Konecta' }
      }));

      const allReels = allReelsRes?.data?.data || allReelsRes?.data || [];
      const reelSet = new Set(ids.reels);
      const reels = allReels.filter((r: any) => reelSet.has(r.id));

      return {
        posts: postsRes?.data?.data || postsRes?.data || [],
        books,
        reels,
        ideas
      };
    }
  },

  platformNews: {
    async list(activeOnly = false): Promise<{ items: any[]; platformLink: string }> {
      const sanitizePins = (rawItems: any[]) =>
        rawItems
          .filter((item: any) => {
            const ct = normalizeClientContentType(item?.content_type);
            const route = String(item?.route || item?.link_url || '').trim();
            return ct !== 'reel' && !route.startsWith('/r/');
          })
          .map((item: any) => ({
            ...item,
            image_url: resolvePublicMediaUrl(item.image_url) || item.image_url || null,
            thumbnail_url: resolvePublicMediaUrl(item.thumbnail_url) || item.thumbnail_url || null,
            video_url: resolvePublicMediaUrl(item.video_url) || item.video_url || null,
            media_items: Array.isArray(item.media_items)
              ? item.media_items.map((m: any) => ({
                  ...m,
                  url: resolvePublicMediaUrl(m?.url) || m?.url,
                }))
              : item.media_items,
          }));

      const apiRes = await tryApiJson(`/api/platform-pins${activeOnly ? '?activeOnly=1' : ''}`);
      if (apiRes.available && apiRes.ok && Array.isArray(apiRes.json?.items)) {
        const resolvedLink = apiRes.json.platformLink || DEFAULT_PUBLIC_APP_URL;
        setResolvedPublicAppUrl(resolvedLink);
        const apiItems = apiRes.json.items.filter((item: any) => {
          const ct = normalizeClientContentType(item?.content_type);
          const route = String(item?.route || item?.link_url || '').trim();
          return ct !== 'reel' && !route.startsWith('/r/');
        });
        // A rota da API pode devolver apenas os dados do destaque. Completa-os com
        // a imagem, miniatura e vídeo da publicação original para o rodapé.
        const refs = apiItems.map((pin: any) => {
          const parsed = parseClientContentRefFromRoute(pin.route || pin.link_url);
          return {
            content_type: pin.content_id ? normalizeClientContentType(pin.content_type) : parsed.content_type,
            content_id: pin.content_id || parsed.content_id,
          };
        });
        const pinKeys = apiItems.map((pin: any) => `pin_media:${pin.id}`).filter((key: string) => !key.endsWith(':undefined'));
        const [targetsMap, pinMediaRes] = await Promise.all([
          refs.length ? hydrateClientContentTargets(refs) : Promise.resolve({}),
          pinKeys.length
            ? supabase.from('app_announcements').select('announcement_key, body, action_url').in('announcement_key', pinKeys)
            : Promise.resolve({ data: [] }),
        ]);
        const pinMediaMap: Record<string, any> = {};
        for (const row of pinMediaRes?.data || []) {
          const key = String(row?.announcement_key || '');
          if (!key.startsWith('pin_media:')) continue;
          const pinId = key.slice('pin_media:'.length);
          let stored: any = {};
          if (typeof row?.body === 'string' && row.body.trim().startsWith('{')) {
            try { stored = JSON.parse(row.body); } catch {}
          }
          if (!stored.image_url && typeof row?.action_url === 'string' && row.action_url.trim()) {
            stored.image_url = row.action_url.trim();
          }
          pinMediaMap[pinId] = stored;
        }
        const hydrated = apiItems.map((pin: any, index: number) => {
          const ref = refs[index];
          const key = ref?.content_id ? `${ref.content_type}:${ref.content_id}` : '';
          const target = key ? (targetsMap as Record<string, any>)[key] || null : null;
          const stored = pinMediaMap[String(pin.id)] || null;
          const image = resolvePublicMediaUrl(pin.image_url || pin.thumbnail_url || stored?.image_url || target?.image_url) || null;
          const thumb = resolvePublicMediaUrl(pin.thumbnail_url || image || target?.thumbnail_url) || null;
          const video = resolvePublicMediaUrl(pin.video_url || target?.video_url) || null;
          const firstMedia = Array.isArray(pin.media_items) && pin.media_items.length
            ? pin.media_items
            : (target?.media_items || (image ? [{ url: image, media_type: 'image' }] : []));
          return {
            ...pin,
            content_type: pin.content_type || ref?.content_type,
            content_id: pin.content_id || ref?.content_id,
            image_url: image,
            thumbnail_url: thumb,
            video_url: video,
            media_type: pin.media_type || target?.media_type || (video ? 'video' : image ? 'image' : 'none'),
            media_items: firstMedia,
            target_content: target,
          };
        });
        return { items: sanitizePins(hydrated), platformLink: resolvedLink };
      }

      try {
        const { data } = await supabase
          .from('platform_pins')
          .select('*')
          .order('priority', { ascending: false })
          .order('updated_at', { ascending: false });
        if (Array.isArray(data)) {
          const nowMs = Date.now();
          const filtered = (activeOnly
            ? data.filter((item: any) => {
                if (!item.is_active) return false;
                if (item.starts_at && Date.parse(item.starts_at) > nowMs) return false;
                if (item.expires_at && Date.parse(item.expires_at) <= nowMs) return false;
                return true;
              })
            : data
          ).filter((item: any) => {
            const ct = normalizeClientContentType(item?.content_type);
            const route = String(item?.route || item?.link_url || '').trim();
            return ct !== 'reel' && !route.startsWith('/r/');
          });

          const refs = filtered.map((pin: any) => {
            const parsed = parseClientContentRefFromRoute(pin.route || pin.link_url);
            return {
              content_type: pin.content_id ? normalizeClientContentType(pin.content_type) : parsed.content_type,
              content_id: pin.content_id || parsed.content_id,
            };
          });
          const pinKeys = filtered.map((p: any) => `pin_media:${p.id}`).filter((k: string) => !k.endsWith(':undefined'));
          const [targetsMap, pinMediaRes] = await Promise.all([
            refs.length ? hydrateClientContentTargets(refs) : Promise.resolve({}),
            pinKeys.length
              ? supabase.from('app_announcements').select('announcement_key, body, action_url').in('announcement_key', pinKeys)
              : Promise.resolve({ data: [] }),
          ]);
          const pinMediaMap: Record<string, any> = {};
          for (const row of pinMediaRes?.data || []) {
            const k = String(row?.announcement_key || '');
            if (!k.startsWith('pin_media:')) continue;
            const pid = k.slice('pin_media:'.length);
            let parsed: any = {};
            if (typeof row?.body === 'string' && row.body.trim().startsWith('{')) {
              try {
                parsed = JSON.parse(row.body);
              } catch {}
            }
            if (!parsed.image_url && typeof row?.action_url === 'string' && row.action_url.trim()) {
              parsed.image_url = row.action_url.trim();
            }
            pinMediaMap[pid] = parsed;
          }

          const hydrated = filtered.map((pin: any, idx: number) => {
            const ref = refs[idx];
            const key = ref?.content_id ? `${ref.content_type}:${ref.content_id}` : '';
            const target = key ? (targetsMap as Record<string, any>)[key] || null : null;
            const storedMedia = pin.id ? pinMediaMap[pin.id] || null : null;
            const mergedImg = resolvePublicMediaUrl(pin.image_url || storedMedia?.image_url || target?.image_url) || null;
            const mergedThumb = resolvePublicMediaUrl(pin.thumbnail_url || mergedImg || target?.thumbnail_url) || null;
            const mergedVid = resolvePublicMediaUrl(pin.video_url || target?.video_url) || null;
            const mergedTrack = pin.music_track || storedMedia?.music_track || target?.music_track || null;
            const mergedAudio = pin.audio_url || storedMedia?.audio_url || mergedTrack?.audio_url || target?.audio_url || null;
            return {
              ...pin,
              content_type: pin.content_type || ref.content_type,
              content_id: pin.content_id || ref.content_id,
              image_url: mergedImg,
              thumbnail_url: mergedThumb,
              video_url: mergedVid,
              media_type: pin.media_type || target?.media_type || (mergedVid ? 'video' : mergedImg ? 'image' : 'none'),
              media_items: Array.isArray(pin.media_items) && pin.media_items.length > 0 ? pin.media_items : (target?.media_items || (mergedImg ? [{ url: mergedImg, media_type: 'image' }] : [])),
              music_track_id: pin.music_track_id || storedMedia?.music_track_id || mergedTrack?.id || target?.music_track_id || null,
              music_track: mergedTrack,
              audio_url: mergedAudio,
              music_start_ms: pin.music_start_ms ?? storedMedia?.music_start_ms ?? target?.music_start_ms ?? null,
              music_end_ms: pin.music_end_ms ?? storedMedia?.music_end_ms ?? target?.music_end_ms ?? null,
              music_volume: pin.music_volume ?? storedMedia?.music_volume ?? target?.music_volume ?? null,
              target_content: target,
            };
          });

          return {
            items: sanitizePins(hydrated),
            platformLink: DEFAULT_PUBLIC_APP_URL,
          };
        }
      } catch {}

      return {
        items: [],
        platformLink: DEFAULT_PUBLIC_APP_URL
      };
    },

    async create(payload: {
      title: string;
      summary?: string;
      tag?: string;
      link_url?: string | null;
      route?: string | null;
      content_type?: string;
      content_id?: string | null;
      priority?: number;
      starts_at?: string | null;
      is_active?: boolean;
      expires_at?: string | null;
      image_url?: string | null;
      music_track_id?: string | null;
      music_track?: any;
      audio_url?: string | null;
      music_start_ms?: number | null;
      music_end_ms?: number | null;
      music_volume?: number | null;
    }) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const apiRes = await tryApiJson('/api/platform-pins', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      if (apiRes.available) {
        if (!apiRes.ok) throw new Error(apiRes.json?.error || 'Erro ao publicar ou afixar destaque.');
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('konecta-news-updated'));
        return apiRes.json;
      }

      const { data: { user: adminUser } } = await supabase.auth.getUser();
      if (!adminUser || !(await d1Client.isAdmin())) {
        throw new Error('Apenas administradores podem afixar destaques.');
      }

      const nowIso = new Date().toISOString();
      const rawRoute = payload.route ?? payload.link_url ?? null;
      const newPinId = crypto.randomUUID();
      const { data: saved, error } = await supabase
        .from('platform_pins')
        .insert({
          id: newPinId,
          content_type: payload.content_type || 'announcement',
          content_id: payload.content_id || null,
          title: payload.title.trim().slice(0, 140),
          summary: (payload.summary || '').trim().slice(0, 320),
          tag: (payload.tag || 'Novidade').trim().slice(0, 40),
          route: rawRoute,
          link_url: rawRoute,
          pinned_by: adminUser.id,
          is_active: payload.is_active !== false,
          priority: Number.isFinite(Number(payload.priority)) ? Math.round(Number(payload.priority)) : 5,
          starts_at: payload.starts_at || nowIso,
          expires_at: payload.expires_at || null,
          created_at: nowIso,
          updated_at: nowIso
        })
        .select('*')
        .single();

      if (error) throw new Error(error.message);

      if (saved?.id && (payload.image_url || payload.music_track_id || payload.music_track || payload.audio_url)) {
        try {
          await supabase.from('app_announcements').insert({
            announcement_key: `pin_media:${saved.id}`,
            title: `Média de Destaque (${saved.id})`,
            body: JSON.stringify({
              image_url: payload.image_url || null,
              music_track_id: payload.music_track_id || payload.music_track?.id || null,
              music_track: payload.music_track || null,
              audio_url: payload.audio_url || payload.music_track?.audio_url || null,
              music_start_ms: payload.music_start_ms ?? null,
              music_end_ms: payload.music_end_ms ?? null,
              music_volume: payload.music_volume ?? null,
            }),
            action_url: payload.image_url || null,
            is_active: false,
            created_by: adminUser.id,
            created_at: nowIso,
            updated_at: nowIso,
          });
        } catch {}
      }

      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('konecta-news-updated'));
      return { success: true, item: { ...saved, image_url: payload.image_url || null, music_track: payload.music_track || null, audio_url: payload.audio_url || null } };
    },

    async update(
      id: string,
      payload: {
        title?: string;
        summary?: string;
        tag?: string;
        link_url?: string | null;
        route?: string | null;
        priority?: number;
        starts_at?: string | null;
        is_active?: boolean;
        expires_at?: string | null;
        image_url?: string | null;
        music_track_id?: string | null;
        music_track?: any;
        audio_url?: string | null;
        music_start_ms?: number | null;
        music_end_ms?: number | null;
        music_volume?: number | null;
      }
    ) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const apiRes = await tryApiJson(`/api/platform-pins/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      if (apiRes.available) {
        if (!apiRes.ok) throw new Error(apiRes.json?.error || 'Erro ao atualizar destaque.');
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('konecta-news-updated'));
        return apiRes.json;
      }

      const { data: { user: adminUser } } = await supabase.auth.getUser();
      if (!adminUser || !(await d1Client.isAdmin())) {
        throw new Error('Apenas administradores podem atualizar destaques.');
      }

      const nowIso = new Date().toISOString();
      const patch: Record<string, any> = { updated_at: nowIso };
      if (typeof payload.title === 'string' && payload.title.trim()) patch.title = payload.title.trim().slice(0, 140);
      if (typeof payload.summary === 'string') patch.summary = payload.summary.trim().slice(0, 320);
      if (typeof payload.tag === 'string') patch.tag = payload.tag.trim().slice(0, 40) || 'Novidade';
      if (payload.route !== undefined || payload.link_url !== undefined) {
        const raw = payload.route !== undefined ? payload.route : payload.link_url;
        const clean = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
        patch.route = clean;
        patch.link_url = clean;
      }
      if (typeof payload.is_active === 'boolean') patch.is_active = payload.is_active;
      if (payload.priority !== undefined && Number.isFinite(Number(payload.priority))) {
        patch.priority = Math.round(Number(payload.priority));
      }
      if (payload.starts_at !== undefined) patch.starts_at = payload.starts_at;
      if (payload.expires_at !== undefined) patch.expires_at = payload.expires_at;

      const { data: updated, error } = await supabase
        .from('platform_pins')
        .update(patch)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error) throw new Error(error.message);

      if (
        payload.image_url !== undefined ||
        payload.music_track_id !== undefined ||
        payload.music_track !== undefined ||
        payload.audio_url !== undefined
      ) {
        try {
          const mediaKey = `pin_media:${id}`;
          const hasMedia = Boolean(payload.image_url || payload.music_track_id || payload.music_track || payload.audio_url);
          if (!hasMedia) {
            await supabase.from('app_announcements').delete().eq('announcement_key', mediaKey);
          } else {
            const mediaBody = JSON.stringify({
              image_url: payload.image_url || null,
              music_track_id: payload.music_track_id || payload.music_track?.id || null,
              music_track: payload.music_track || null,
              audio_url: payload.audio_url || payload.music_track?.audio_url || null,
              music_start_ms: payload.music_start_ms ?? null,
              music_end_ms: payload.music_end_ms ?? null,
              music_volume: payload.music_volume ?? null,
            });
            const { data: ex } = await supabase.from('app_announcements').select('id').eq('announcement_key', mediaKey).limit(1).maybeSingle();
            if (ex?.id) {
              await supabase.from('app_announcements').update({ body: mediaBody, action_url: payload.image_url || null, updated_at: nowIso }).eq('id', ex.id);
            } else {
              await supabase.from('app_announcements').insert({
                announcement_key: mediaKey,
                title: `Média de Destaque (${id})`,
                body: mediaBody,
                action_url: payload.image_url || null,
                is_active: false,
                created_by: adminUser.id,
                created_at: nowIso,
                updated_at: nowIso,
              });
            }
          }
        } catch {}
      }

      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('konecta-news-updated'));
      return { success: true, item: updated };
    },

    async remove(id: string) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const apiRes = await tryApiJson(`/api/platform-pins/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (apiRes.available) {
        if (!apiRes.ok) throw new Error(apiRes.json?.error || 'Erro ao remover destaque.');
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('konecta-news-updated'));
        return apiRes.json;
      }

      if (!(await d1Client.isAdmin())) {
        throw new Error('Apenas administradores podem remover destaques.');
      }

      const { error } = await supabase.from('platform_pins').delete().eq('id', id);
      if (error) throw new Error(error.message);
      try {
        await supabase.from('app_announcements').delete().eq('announcement_key', `pin_media:${id}`);
      } catch {}
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('konecta-news-updated'));
      return { success: true };
    },

    async unpinByUrl(linkUrl: string) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const apiRes = await tryApiJson(`/api/platform-pins?linkUrl=${encodeURIComponent(linkUrl)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (apiRes.available) {
        if (!apiRes.ok) throw new Error(apiRes.json?.error || 'Erro ao desafixar conteúdo.');
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('konecta-news-updated'));
        return apiRes.json;
      }

      if (!(await d1Client.isAdmin())) {
        throw new Error('Apenas administradores podem desafixar conteúdos.');
      }

      const cleanUrl = linkUrl.trim();
      const { data: rows } = await supabase
        .from('platform_pins')
        .select('id, route, link_url')
        .or(`route.eq.${cleanUrl},link_url.eq.${cleanUrl}`);
      const ids = (rows || []).map((r: any) => r.id).filter(Boolean);
      if (ids.length > 0) {
        await supabase.from('platform_pins').delete().in('id', ids);
        try {
          await supabase.from('app_announcements').delete().in('announcement_key', ids.map((pid: string) => `pin_media:${pid}`));
        } catch {}
      }
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('konecta-news-updated'));
      return { success: true, removedCount: ids.length };
    },

    async updatePlatformLink(platformLink: string) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const apiRes = await tryApiJson('/api/platform-link', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ platformLink })
      });
      if (apiRes.available) {
        if (!apiRes.ok) throw new Error(apiRes.json?.error || 'Erro ao atualizar link');
        if (apiRes.json?.platformLink) setResolvedPublicAppUrl(apiRes.json.platformLink);
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('konecta-news-updated'));
        return apiRes.json;
      }

      const { data: { user: adminUser } } = await supabase.auth.getUser();
      if (!adminUser || !(await d1Client.isAdmin())) {
        throw new Error('Apenas administradores podem atualizar o link oficial.');
      }
      const cleanLink = platformLink.trim();
      if (!/^https?:\/\//i.test(cleanLink)) {
        throw new Error('Informe um URL válido começando por https:// ou http://');
      }
      const nowIso = new Date().toISOString();
      try {
        await supabase
          .from('app_announcements')
          .upsert(
            {
              id: 'official-platform-link',
              title: 'official_platform_link',
              body: cleanLink,
              created_by: adminUser.id,
              updated_at: nowIso
            },
            { onConflict: 'id' }
          );
      } catch {}

      setResolvedPublicAppUrl(cleanLink);
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('konecta-news-updated'));
      return { success: true, platformLink: cleanLink };
    }
  },

  shares: {
    async getCounts(targetType: string, targetIds: string[]): Promise<Record<string, number>> {
      const uniqueIds = Array.from(new Set((targetIds || []).filter(Boolean)));
      if (!targetType || uniqueIds.length === 0) return {};

      if (typeof window !== 'undefined' && typeof fetch === 'function') {
        try {
          const params = new URLSearchParams({
            targetType,
            ids: uniqueIds.slice(0, 100).join(',')
          });
          const resp = await fetch(`/api/shares/counts?${params.toString()}`);
          if (resp.ok) {
            const json = await resp.json();
            if (json?.success && json.counts && typeof json.counts === 'object') {
              return json.counts as Record<string, number>;
            }
          }
        } catch {
          // Fall back to direct Supabase query below
        }
      }

      try {
        const { data } = await supabase
          .from('content_shares')
          .select('target_id')
          .eq('target_type', targetType)
          .in('target_id', uniqueIds);
        return aggregateShareCounts(data);
      } catch {
        return {};
      }
    },

    async getCount(targetType: string, targetId: string): Promise<number> {
      if (!targetType || !targetId) return 0;
      const counts = await d1Client.shares.getCounts(targetType, [targetId]);
      return counts[targetId] || 0;
    }
  },

  videoStudio: videoStudioRepository
};
