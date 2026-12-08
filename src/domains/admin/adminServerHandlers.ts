import type express from 'express';
import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface PlatformPinRecord {
  id: string;
  content_type: string;
  content_id: string | null;
  title: string;
  summary: string;
  tag: string;
  route: string | null;
  link_url: string | null;
  pinned_by: string | null;
  author_name: string | null;
  is_active: boolean;
  priority: number;
  starts_at: string;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export function normalizePinRoute(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  let val = raw.trim();
  if (!val) return '';
  try {
    if (/^https?:\/\//i.test(val)) {
      const parsed = new URL(val);
      val = parsed.pathname || '/';
    }
  } catch {
    // keep raw trimmed value
  }
  return val.replace(/\/+$/, '') || '/';
}

export function parseContentRefFromRoute(route?: string | null): {
  content_type: string;
  content_id: string | null;
} {
  const norm = normalizePinRoute(route);
  const match = /^\/(p|r|i|c|l|u|op|v|organizations)\/([^/?#]+)/.exec(norm);
  if (!match) {
    return { content_type: 'announcement', content_id: null };
  }
  const map: Record<string, string> = {
    p: 'post',
    r: 'reel',
    i: 'idea',
    c: 'community',
    l: 'book',
    u: 'profile',
    op: 'organization_post',
    v: 'video',
    organizations: 'organization',
  };
  return {
    content_type: map[match[1]] || 'post',
    content_id: decodeURIComponent(match[2]),
  };
}

export function isPinCurrentlyActive(pin: Partial<PlatformPinRecord>, nowMs = Date.now()): boolean {
  if (!pin || pin.is_active === false) return false;
  if (pin.starts_at) {
    const startTs = Date.parse(pin.starts_at);
    if (!Number.isNaN(startTs) && startTs > nowMs) return false;
  }
  if (pin.expires_at) {
    const expTs = Date.parse(pin.expires_at);
    if (!Number.isNaN(expTs) && expTs <= nowMs) return false;
  }
  return true;
}

export function sortAndDeduplicatePins<T extends Partial<PlatformPinRecord>>(
  items: T[],
  activeOnly: boolean,
  nowMs = Date.now()
): T[] {
  const filtered = activeOnly ? items.filter((item) => isPinCurrentlyActive(item, nowMs)) : [...items];
  filtered.sort((a, b) => {
    const prioDiff = (Number(b.priority) || 0) - (Number(a.priority) || 0);
    if (prioDiff !== 0) return prioDiff;
    const tA = Date.parse(a.updated_at || a.created_at || '') || 0;
    const tB = Date.parse(b.updated_at || b.created_at || '') || 0;
    return tB - tA;
  });

  if (!activeOnly) return filtered;

  const seenContent = new Set<string>();
  return filtered.filter((item) => {
    const ref =
      item.content_type && item.content_id
        ? `${item.content_type}:${item.content_id}`
        : normalizePinRoute(item.route || item.link_url);
    if (!ref) return true;
    const isContent =
      Boolean(item.content_id) || /^\/(p|r|i|c|l|u|op|v|organizations)\//.test(ref);
    if (isContent) {
      if (seenContent.has(ref)) return false;
      seenContent.add(ref);
    }
    return true;
  });
}

export interface HydratedMediaTarget {
  id: string;
  content_type: string;
  title?: string | null;
  body?: string | null;
  caption?: string | null;
  description?: string | null;
  author_id?: string | null;
  status?: string | null;
  created_at?: string | null;
  image_url: string | null;
  thumbnail_url: string | null;
  video_url: string | null;
  media_type: 'reel' | 'video' | 'image' | 'none';
  media_items: Array<{ url: string; media_type: string }>;
  music_track_id?: string | null;
  music_track?: any;
  audio_url?: string | null;
  music_start_ms?: number | null;
  music_end_ms?: number | null;
  music_volume?: number | null;
  organization_id?: string | null;
  organization_name?: string | null;
  organization_slug?: string | null;
  storage_provider?: 'r2' | 'cloudinary' | string | null;
  storage_key?: string | null;
  format?: string | null;
  bytes?: number | null;
  upload_incomplete?: boolean;
}

export function normalizePinContentType(raw?: string | null): string {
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
    case 'writer':
    case 'writers':
      return 'profile';
    case 'video':
    case 'videos':
      return 'video';
    default:
      return clean || 'post';
  }
}

export function isVideoMediaUrl(url?: string | null, mediaType?: string | null): boolean {
  if (mediaType === 'video' || mediaType === 'reel') return true;
  if (!url || typeof url !== 'string') return false;
  return (
    url.includes('/video/upload/') ||
    /\/api\/storage\/r2\/media\/konecta\/(?:reels?|studio_clips?)\//i.test(url) ||
    /\.(mp4|webm|mov|m4v|mkv|3gp|3g2)(\?|$)/i.test(url)
  );
}

export function deriveCloudinaryVideoPoster(videoUrl?: string | null): string | null {
  if (!videoUrl || typeof videoUrl !== 'string') return null;
  const trimmed = videoUrl.trim();
  if (!trimmed.includes('res.cloudinary.com') || !trimmed.includes('/upload/')) return null;
  const normalized = trimmed.startsWith('http://res.cloudinary.com/')
    ? trimmed.replace('http://res.cloudinary.com/', 'https://res.cloudinary.com/')
    : trimmed;
  const idx = normalized.indexOf('/upload/');
  const head = normalized.slice(0, idx);
  const tail = normalized.slice(idx + '/upload/'.length);
  if (!tail) return null;

  const queryMatch = tail.match(/^([^?#]+)([?#].*)?$/);
  const tailPath = queryMatch ? queryMatch[1] : tail;
  const suffix = queryMatch && queryMatch[2] ? queryMatch[2] : '';
  const parts = tailPath.split('/').filter(Boolean);
  if (parts.length === 0) return null;

  const tokenRe = /^(?:c|w|h|g|f|q|t|e|l|u|o|x|y|z|r|a|b|p|ar|ac|af|bo|br|co|cs|dl|dn|du|ef|eo|fl|fn|if|ki|pg|ps|so|sp|vc|vs|dpr|fps)_[^/]+$/i;
  let i = 0;
  while (i < parts.length - 1) {
    if (/^v\d+$/.test(parts[i])) break;
    if (parts[i].split(',').every((tok) => tokenRe.test(tok))) {
      i++;
    } else {
      break;
    }
  }
  const assetPath = parts.slice(i).join('/');
  if (!assetPath) return null;
  const knownExt = /\.(mp4|mov|m4v|mkv|webm|3gp|3g2|avi|flv|wmv|ogv|ogg|m3u8|jpg|jpeg|png|webp|gif)$/i;
  const posterPath = knownExt.test(assetPath) ? assetPath.replace(knownExt, '.jpg') : `${assetPath}.jpg`;
  return `${head}/upload/so_0,c_limit,w_540/q_auto/${posterPath}${suffix}`;
}

async function hydrateContentTargets(
  db: SupabaseClient,
  refs: Array<{ content_type?: string | null; content_id?: string | null }>
): Promise<Record<string, HydratedMediaTarget>> {
  const postIds = new Set<string>();
  const reelIds = new Set<string>();
  const videoIds = new Set<string>();
  const ideaIds = new Set<string>();
  const communityIds = new Set<string>();
  const bookIds = new Set<string>();
  const orgIds = new Set<string>();
  const orgPostIds = new Set<string>();
  const profileIds = new Set<string>();
  const eventIds = new Set<string>();
  const commentIds = new Set<string>();

  for (const ref of refs) {
    const cid = typeof ref?.content_id === 'string' ? ref.content_id.trim() : '';
    if (!cid) continue;
    const ctype = normalizePinContentType(ref.content_type);
    if (ctype === 'post') postIds.add(cid);
    else if (ctype === 'reel') reelIds.add(cid);
    else if (ctype === 'video') videoIds.add(cid);
    else if (ctype === 'idea') ideaIds.add(cid);
    else if (ctype === 'community') communityIds.add(cid);
    else if (ctype === 'book') bookIds.add(cid);
    else if (ctype === 'organization') orgIds.add(cid);
    else if (ctype === 'organization_post') orgPostIds.add(cid);
    else if (ctype === 'profile') profileIds.add(cid);
    else if (ctype === 'event') eventIds.add(cid);
    else if (ctype === 'comment') commentIds.add(cid);
  }

  const [
    postsRes,
    postMediaRes,
    reelsRes,
    videosRes,
    ideasRes,
    commsRes,
    booksRes,
    orgsRes,
    orgPostsRes,
    profsRes,
    eventsRes,
    commentsRes,
  ] = await Promise.allSettled([
    postIds.size
      ? db.from('posts').select('id, body, image_url, video_url, author_id, status, shared_from_type, shared_from_id, music_track_id, audio_url, music_start_ms, music_end_ms, music_volume, created_at').in('id', Array.from(postIds))
      : Promise.resolve({ data: [] }),
    postIds.size
      ? db.from('post_media').select('post_id, media_url, media_type, position').in('post_id', Array.from(postIds)).order('position', { ascending: true })
      : Promise.resolve({ data: [] }),
    reelIds.size
      ? db.from('reels').select('id, caption, video_url, thumbnail_url, cloudinary_public_id, format, bytes, duration_seconds, author_id, status, created_at').in('id', Array.from(reelIds))
      : Promise.resolve({ data: [] }),
    videoIds.size
      ? db.from('videos').select('id, post_id, author_id, video_url, thumbnail_url, duration_ms, width, height, aspect_ratio, music_track_id, music_volume, original_audio_volume, view_count, created_at').in('id', Array.from(videoIds))
      : Promise.resolve({ data: [] }),
    ideaIds.size
      ? db.from('ideas').select('id, title, description, image_url, cover_url, author_id, status, created_at').in('id', Array.from(ideaIds))
      : Promise.resolve({ data: [] }),
    communityIds.size
      ? db.from('communities').select('id, name, description, avatar_url, cover_url, created_at').in('id', Array.from(communityIds))
      : Promise.resolve({ data: [] }),
    bookIds.size
      ? db.from('author_books').select('id, title, description, cover_url, author_id, created_at').in('id', Array.from(bookIds))
      : Promise.resolve({ data: [] }),
    orgIds.size
      ? db.from('organizations').select('id, name, description, logo_url, cover_url, owner_id').in('id', Array.from(orgIds))
      : Promise.resolve({ data: [] }),
    orgPostIds.size
      ? db.from('organization_posts').select('id, organization_id, author_id, title, content, media, status, post_type, created_at').in('id', Array.from(orgPostIds))
      : Promise.resolve({ data: [] }),
    profileIds.size
      ? db.from('profiles').select('user_id, display_name, username, avatar_url, cover_url').in('user_id', Array.from(profileIds))
      : Promise.resolve({ data: [] }),
    eventIds.size
      ? db.from('events').select('id, title, cover_photo_url, image_url, created_at').in('id', Array.from(eventIds))
      : Promise.resolve({ data: [] }),
    commentIds.size
      ? db.from('post_comments').select('id, post_id, body, author_id, status, created_at').in('id', Array.from(commentIds))
      : Promise.resolve({ data: [] }),
  ]);

  const result: Record<string, HydratedMediaTarget> = {};

  // Organize post_media by post_id
  const mediaByPost: Record<string, Array<{ url: string; media_type: string }>> = {};
  if (postMediaRes.status === 'fulfilled') {
    for (const m of postMediaRes.value?.data || []) {
      const pid = m?.post_id;
      const url = m?.media_url;
      if (!pid || !url) continue;
      if (!mediaByPost[pid]) mediaByPost[pid] = [];
      mediaByPost[pid].push({
        url,
        media_type: m.media_type || (isVideoMediaUrl(url) ? 'video' : 'image'),
      });
    }
  }

  // Hydrate shared posts if any post lacks direct media
  const postsData = postsRes.status === 'fulfilled' ? postsRes.value?.data || [] : [];
  const extraSharedIds = postsData
    .filter((p: any) => !mediaByPost[p.id]?.length && p.shared_from_type === 'post' && p.shared_from_id)
    .map((p: any) => p.shared_from_id);

  if (extraSharedIds.length > 0) {
    try {
      const { data: sharedMedia } = await db
        .from('post_media')
        .select('post_id, media_url, media_type, position')
        .in('post_id', extraSharedIds)
        .order('position', { ascending: true });
      for (const m of sharedMedia || []) {
        if (!m?.post_id || !m?.media_url) continue;
        if (!mediaByPost[m.post_id]) mediaByPost[m.post_id] = [];
        mediaByPost[m.post_id].push({
          url: m.media_url,
          media_type: m.media_type || (isVideoMediaUrl(m.media_url) ? 'video' : 'image'),
        });
      }
    } catch {}
  }

  const postTrackIds = Array.from(new Set(postsData.map((p: any) => p.music_track_id).filter(Boolean)));
  const tracksMap: Record<string, any> = {};
  if (postTrackIds.length > 0) {
    try {
      const { data: tracksData } = await db
        .from('music_tracks')
        .select('id, title, artist, album, audio_url, cover_url, duration_ms')
        .in('id', postTrackIds);
      for (const tr of tracksData || []) {
        if (tr?.id) tracksMap[tr.id] = tr;
      }
    } catch {}
  }

  for (const p of postsData) {
    const items =
      mediaByPost[p.id] ||
      (p.shared_from_type === 'post' && p.shared_from_id ? mediaByPost[p.shared_from_id] : []) ||
      [];
    const first = items[0] || null;
    const firstIsVideo = first ? isVideoMediaUrl(first.url, first.media_type) : false;
    const directImg = (p as any).image_url || null;
    const directVid = (p as any).video_url || null;
    const firstImg = items.find((it) => !isVideoMediaUrl(it.url, it.media_type))?.url || directImg || null;
    const firstVid = items.find((it) => isVideoMediaUrl(it.url, it.media_type))?.url || directVid || null;

    const primaryMediaUrl = firstVid || firstImg || '';
    const postIsR2 = Boolean(
      primaryMediaUrl &&
        !primaryMediaUrl.includes('res.cloudinary.com') &&
        (/\/api\/storage\/r2\/media\//i.test(primaryMediaUrl) ||
          /\.r2\.(dev|cloudflarestorage\.com)/i.test(primaryMediaUrl) ||
          primaryMediaUrl.includes('/konecta/'))
    );
    const resolvedTrack = p.music_track_id ? tracksMap[p.music_track_id] || null : null;

    result[`post:${p.id}`] = {
      id: p.id,
      content_type: 'post',
      body: p.body || null,
      author_id: p.author_id || null,
      status: p.status || null,
      created_at: p.created_at || null,
      image_url: firstImg,
      thumbnail_url: firstImg || (firstVid ? deriveCloudinaryVideoPoster(firstVid) : null),
      video_url: firstVid,
      media_type: firstIsVideo ? 'video' : firstImg ? 'image' : 'none',
      media_items: items,
      music_track_id: p.music_track_id || null,
      music_track: resolvedTrack,
      audio_url: p.audio_url || resolvedTrack?.audio_url || null,
      music_start_ms: p.music_start_ms ?? null,
      music_end_ms: p.music_end_ms ?? null,
      music_volume: p.music_volume ?? null,
      storage_provider: primaryMediaUrl ? (postIsR2 ? 'r2' : 'cloudinary') : null,
      upload_incomplete: false,
    };
  }

  if (reelsRes.status === 'fulfilled') {
    for (const r of (reelsRes.value?.data || []) as any[]) {
      const safeThumb =
        r.thumbnail_url && !isVideoMediaUrl(r.thumbnail_url) ? r.thumbnail_url : null;
      const poster = safeThumb || deriveCloudinaryVideoPoster(r.video_url);
      const videoUrl = typeof r.video_url === 'string' ? r.video_url.trim() : '';
      const isR2 = Boolean(
        videoUrl &&
          !videoUrl.includes('res.cloudinary.com') &&
          (/\/api\/storage\/r2\/media\//i.test(videoUrl) ||
            /\.r2\.(dev|cloudflarestorage\.com)/i.test(videoUrl) ||
            videoUrl.includes('/konecta/'))
      );
      const storageProvider =
        r.storage_provider || (videoUrl ? (isR2 ? 'r2' : 'cloudinary') : null);
      const storageKey = r.storage_key || r.cloudinary_public_id || null;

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
        storage_provider: storageProvider,
        storage_key: storageKey,
        format: r.format || null,
        bytes: typeof r.bytes === 'number' ? r.bytes : null,
        upload_incomplete: !videoUrl,
      };
    }
  }

  if (videosRes.status === 'fulfilled') {
    const videosList = (videosRes.value?.data || []) as any[];
    const vidPostIds = Array.from(new Set(videosList.map((v) => v.post_id).filter(Boolean)));
    const vidTrackIds = Array.from(new Set(videosList.map((v) => v.music_track_id).filter(Boolean)));
    const vidPostsMap: Record<string, any> = {};
    const vidTracksMap: Record<string, any> = {};

    if (vidPostIds.length > 0) {
      try {
        const { data: vPosts } = await db.from('posts').select('id, body, status').in('id', vidPostIds);
        for (const vp of vPosts || []) {
          if (vp?.id) vidPostsMap[vp.id] = vp;
        }
      } catch {}
    }

    if (vidTrackIds.length > 0) {
      try {
        const { data: vTracks } = await db
          .from('music_tracks')
          .select('id, title, artist, album, audio_url, cover_url, duration_ms')
          .in('id', vidTrackIds);
        for (const tr of vTracks || []) {
          if (tr?.id) vidTracksMap[tr.id] = tr;
        }
      } catch {}
    }

    for (const v of videosList) {
      const safeThumb =
        v.thumbnail_url && !isVideoMediaUrl(v.thumbnail_url) ? v.thumbnail_url : null;
      const poster = safeThumb || deriveCloudinaryVideoPoster(v.video_url);
      const videoUrl = typeof v.video_url === 'string' ? v.video_url.trim() : '';
      const backingPost = v.post_id ? vidPostsMap[v.post_id] || null : null;
      const resolvedTrack = v.music_track_id ? vidTracksMap[v.music_track_id] || null : null;
      const isR2 = Boolean(
        videoUrl &&
          !videoUrl.includes('res.cloudinary.com') &&
          (/\/api\/storage\/r2\/media\//i.test(videoUrl) ||
            /\.r2\.(dev|cloudflarestorage\.com)/i.test(videoUrl) ||
            videoUrl.includes('/konecta/'))
      );

      result[`video:${v.id}`] = {
        id: v.id,
        content_type: 'video',
        caption: backingPost?.body || null,
        body: backingPost?.body || null,
        author_id: v.author_id || null,
        status: backingPost?.status || 'published',
        created_at: v.created_at || null,
        image_url: poster,
        thumbnail_url: poster,
        video_url: videoUrl || null,
        media_type: videoUrl ? 'video' : poster ? 'image' : 'none',
        media_items: videoUrl ? [{ url: videoUrl, media_type: 'video' }] : [],
        music_track_id: v.music_track_id || null,
        music_track: resolvedTrack,
        audio_url: resolvedTrack?.audio_url || null,
        music_volume: v.music_volume ?? null,
        storage_provider: videoUrl ? (isR2 ? 'r2' : 'cloudinary') : null,
        upload_incomplete: !videoUrl,
      };
    }
  }

  if (ideasRes.status === 'fulfilled') {
    for (const i of ideasRes.value?.data || []) {
      const img = i.image_url || i.cover_url || null;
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

  if (commsRes.status === 'fulfilled') {
    for (const c of commsRes.value?.data || []) {
      const img = c.cover_url || c.avatar_url || null;
      result[`community:${c.id}`] = {
        id: c.id,
        content_type: 'community',
        title: c.name || null,
        description: c.description || null,
        created_at: c.created_at || null,
        image_url: img,
        thumbnail_url: c.avatar_url || img,
        video_url: null,
        media_type: img ? 'image' : 'none',
        media_items: img ? [{ url: img, media_type: 'image' }] : [],
      };
    }
  }

  if (booksRes.status === 'fulfilled') {
    for (const b of booksRes.value?.data || []) {
      const img = b.cover_url || null;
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
        const { data: pOrgs } = await db
          .from('organizations')
          .select('id, name, slug, logo_url, cover_url')
          .in('id', parentOrgIds);
        for (const o of pOrgs || []) {
          if (o?.id) parentOrgsMap[o.id] = o;
        }
      } catch {}
    }

    for (const op of orgPostsList as any[]) {
      const firstMedia = Array.isArray(op.media) && op.media.length > 0 ? op.media[0]?.url : op.media_url || null;
      const parentOrg = op.organization_id ? parentOrgsMap[op.organization_id] || null : null;
      const isVid = firstMedia ? isVideoMediaUrl(firstMedia) : false;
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
    const commentsData = commentsRes.value?.data || [];
    const parentPostIds = Array.from(new Set(commentsData.map((c: any) => c.post_id).filter(Boolean)));
    const parentMediaMap: Record<string, Array<{ url: string; media_type: string }>> = {};
    if (parentPostIds.length > 0) {
      try {
        const { data: pm } = await db
          .from('post_media')
          .select('post_id, media_url, media_type, position')
          .in('post_id', parentPostIds)
          .order('position', { ascending: true });
        for (const m of pm || []) {
          if (!m?.post_id || !m?.media_url) continue;
          if (!parentMediaMap[m.post_id]) parentMediaMap[m.post_id] = [];
          parentMediaMap[m.post_id].push({
            url: m.media_url,
            media_type: m.media_type || (isVideoMediaUrl(m.media_url) ? 'video' : 'image'),
          });
        }
      } catch {}
    }

    for (const c of commentsData) {
      const items = c.post_id ? parentMediaMap[c.post_id] || [] : [];
      const firstImg = items.find((it) => !isVideoMediaUrl(it.url, it.media_type))?.url || null;
      const firstVid = items.find((it) => isVideoMediaUrl(it.url, it.media_type))?.url || null;
      result[`comment:${c.id}`] = {
        id: c.id,
        content_type: 'comment',
        body: c.body || null,
        author_id: c.author_id || null,
        status: c.status || null,
        created_at: c.created_at || null,
        image_url: firstImg,
        thumbnail_url: firstImg || (firstVid ? deriveCloudinaryVideoPoster(firstVid) : null),
        video_url: firstVid,
        media_type: firstVid ? 'video' : firstImg ? 'image' : 'none',
        media_items: items,
      };
    }
  }

  return result;
}

const PIN_MEDIA_KEY_PREFIX = 'pin_media:';

interface PinMediaPayload {
  image_url?: string | null;
  music_track_id?: string | null;
  music_track?: any;
  audio_url?: string | null;
  music_start_ms?: number | null;
  music_end_ms?: number | null;
  music_volume?: number | null;
}

async function readPinMediaMap(
  db: SupabaseClient,
  pinIds: Array<string | undefined | null>
): Promise<Record<string, PinMediaPayload>> {
  const cleanIds = Array.from(new Set(pinIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)));
  if (cleanIds.length === 0) return {};
  try {
    const keys = cleanIds.map((id) => `${PIN_MEDIA_KEY_PREFIX}${id}`);
    const { data } = await db
      .from('app_announcements')
      .select('announcement_key, body, action_url')
      .in('announcement_key', keys);
    const out: Record<string, PinMediaPayload> = {};
    for (const row of data || []) {
      const key = String(row?.announcement_key || '');
      if (!key.startsWith(PIN_MEDIA_KEY_PREFIX)) continue;
      const pinId = key.slice(PIN_MEDIA_KEY_PREFIX.length);
      let parsed: PinMediaPayload = {};
      if (typeof row?.body === 'string' && row.body.trim().startsWith('{')) {
        try {
          parsed = JSON.parse(row.body);
        } catch {}
      }
      if (!parsed.image_url && typeof row?.action_url === 'string' && row.action_url.trim()) {
        parsed.image_url = row.action_url.trim();
      }
      out[pinId] = parsed;
    }
    return out;
  } catch {
    return {};
  }
}

async function writePinMedia(
  db: SupabaseClient,
  adminId: string,
  pinId: string,
  payload: PinMediaPayload
): Promise<void> {
  if (!pinId) return;
  const key = `${PIN_MEDIA_KEY_PREFIX}${pinId}`;
  const hasAnyMedia = Boolean(
    payload.image_url ||
      payload.music_track_id ||
      payload.music_track ||
      payload.audio_url
  );
  if (!hasAnyMedia) {
    try {
      await db.from('app_announcements').delete().eq('announcement_key', key);
    } catch {}
    return;
  }

  const nowIso = new Date().toISOString();
  const cleanJson = JSON.stringify({
    image_url: payload.image_url || null,
    music_track_id: payload.music_track_id || payload.music_track?.id || null,
    music_track: payload.music_track || null,
    audio_url: payload.audio_url || payload.music_track?.audio_url || null,
    music_start_ms: payload.music_start_ms ?? null,
    music_end_ms: payload.music_end_ms ?? null,
    music_volume: payload.music_volume ?? null,
  });

  try {
    const { data: existing } = await db
      .from('app_announcements')
      .select('id')
      .eq('announcement_key', key)
      .limit(1)
      .maybeSingle();

    if (existing?.id) {
      await db
        .from('app_announcements')
        .update({
          body: cleanJson,
          action_url: payload.image_url || null,
          updated_at: nowIso,
        })
        .eq('id', existing.id);
      return;
    }

    await db.from('app_announcements').insert({
      announcement_key: key,
      title: `Média de Destaque (${pinId})`,
      body: cleanJson,
      action_url: payload.image_url || null,
      is_active: false,
      created_by: adminId,
      created_at: nowIso,
      updated_at: nowIso,
    });
  } catch {}
}

async function deletePinMedia(db: SupabaseClient, pinId: string): Promise<void> {
  if (!pinId) return;
  try {
    await db.from('app_announcements').delete().eq('announcement_key', `${PIN_MEDIA_KEY_PREFIX}${pinId}`);
  } catch {}
}

async function attachMediaToPins<T extends Partial<PlatformPinRecord>>(
  db: SupabaseClient,
  pins: T[]
): Promise<Array<T & {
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
  target_content?: HydratedMediaTarget | null;
}>> {
  if (!Array.isArray(pins) || pins.length === 0) return [];
  const refs = pins.map((pin) => {
    const fallback = parseContentRefFromRoute(pin.route || pin.link_url);
    return {
      content_type: pin.content_id ? normalizePinContentType(pin.content_type) : fallback.content_type,
      content_id: pin.content_id || fallback.content_id,
    };
  });

  const [targetsMap, pinMediaMap] = await Promise.all([
    hydrateContentTargets(db, refs),
    readPinMediaMap(db, pins.map((p) => p.id)),
  ]);

  return pins.map((pin, idx) => {
    const ref = refs[idx];
    const key = ref.content_id ? `${ref.content_type}:${ref.content_id}` : '';
    const target = key ? targetsMap[key] || null : null;
    const storedMedia = pin.id ? pinMediaMap[pin.id] || null : null;
    const rawAny = pin as any;

    const mergedImageUrl =
      rawAny.image_url || storedMedia?.image_url || target?.image_url || null;
    const mergedThumbUrl =
      rawAny.thumbnail_url || mergedImageUrl || target?.thumbnail_url || null;
    const mergedVideoUrl = rawAny.video_url || target?.video_url || null;
    const mergedMediaType: 'reel' | 'video' | 'image' | 'none' =
      rawAny.media_type ||
      target?.media_type ||
      (mergedVideoUrl ? 'video' : mergedImageUrl ? 'image' : 'none');
    const mergedMediaItems =
      Array.isArray(rawAny.media_items) && rawAny.media_items.length > 0
        ? rawAny.media_items
        : target?.media_items?.length
          ? target.media_items
          : mergedImageUrl
            ? [{ url: mergedImageUrl, media_type: 'image' }]
            : [];

    const mergedMusicTrack =
      rawAny.music_track || storedMedia?.music_track || target?.music_track || null;
    const mergedMusicTrackId =
      rawAny.music_track_id ||
      storedMedia?.music_track_id ||
      mergedMusicTrack?.id ||
      target?.music_track_id ||
      null;
    const mergedAudioUrl =
      rawAny.audio_url ||
      storedMedia?.audio_url ||
      mergedMusicTrack?.audio_url ||
      target?.audio_url ||
      null;
    const mergedMusicStartMs =
      rawAny.music_start_ms ?? storedMedia?.music_start_ms ?? target?.music_start_ms ?? null;
    const mergedMusicEndMs =
      rawAny.music_end_ms ?? storedMedia?.music_end_ms ?? target?.music_end_ms ?? null;
    const mergedMusicVolume =
      rawAny.music_volume ?? storedMedia?.music_volume ?? target?.music_volume ?? null;

    return {
      ...pin,
      content_type: pin.content_type || ref.content_type,
      content_id: pin.content_id || ref.content_id,
      image_url: mergedImageUrl,
      thumbnail_url: mergedThumbUrl,
      video_url: mergedVideoUrl,
      media_type: mergedMediaType,
      media_items: mergedMediaItems,
      music_track_id: mergedMusicTrackId,
      music_track: mergedMusicTrack,
      audio_url: mergedAudioUrl,
      music_start_ms: mergedMusicStartMs,
      music_end_ms: mergedMusicEndMs,
      music_volume: mergedMusicVolume,
      target_content: target,
    };
  });
}

export interface AdminRouteDeps {
  supabase: SupabaseClient;
  getDbForReq: (req: express.Request) => SupabaseClient;
  verifyAdminCaller: (req: express.Request) => Promise<any | null>;
  officialPlatformLink: string;
  onReelsMutated?: () => void;
  onPostsMutated?: () => void;
}

const OFFICIAL_LINK_ANNOUNCEMENT_KEY = 'official_platform_link';

async function readOfficialPlatformLink(db: SupabaseClient, fallbackUrl: string): Promise<string> {
  try {
    const { data } = await db
      .from('app_announcements')
      .select('action_url, body')
      .eq('announcement_key', OFFICIAL_LINK_ANNOUNCEMENT_KEY)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const candidate = data?.action_url || data?.body;
    if (
      typeof candidate === 'string' &&
      /^https?:\/\//i.test(candidate.trim()) &&
      !candidate.includes('verify.didit.me') &&
      !candidate.includes('ais-dev-') &&
      !candidate.includes('localhost') &&
      !candidate.includes('127.0.0.1')
    ) {
      return candidate.trim().replace(/\/+$/, '');
    }
  } catch {
    // Graceful fallback if app_announcements lacks announcement_key column yet
  }
  return fallbackUrl;
}

async function writeOfficialPlatformLink(
  db: SupabaseClient,
  adminId: string,
  nextLink: string
): Promise<{ success: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  try {
    const { data: existing } = await db
      .from('app_announcements')
      .select('id')
      .eq('announcement_key', OFFICIAL_LINK_ANNOUNCEMENT_KEY)
      .limit(1)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await db
        .from('app_announcements')
        .update({
          body: nextLink,
          action_url: nextLink,
          updated_at: nowIso,
        })
        .eq('id', existing.id);
      if (!error) return { success: true };
    }

    const { error: insErr } = await db
      .from('app_announcements')
      .insert({
        announcement_key: OFFICIAL_LINK_ANNOUNCEMENT_KEY,
        title: 'Link Oficial da Plataforma',
        body: nextLink,
        action_url: nextLink,
        is_active: false,
        created_by: adminId,
        created_at: nowIso,
        updated_at: nowIso,
      });
    if (insErr) return { success: false, error: insErr.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Falha ao guardar link oficial' };
  }
}

export function registerPlatformPinsAndAdminRoutes(
  app: express.Express,
  deps: AdminRouteDeps
) {
  const { supabase, getDbForReq, verifyAdminCaller, officialPlatformLink } = deps;

  // ---------------------------------------------------------------------------
  // A. PERMANENT FOOTER PINS (platform_pins) & OFFICIAL PLATFORM LINK
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // A. PERMANENT FOOTER PINS (platform_pins) & OFFICIAL PLATFORM LINK
  // ---------------------------------------------------------------------------
  app.get(['/api/platform-news', '/api/platform-pins'], async (req, res) => {
    try {
      const db = getDbForReq(req);
      const activeOnly = req.query.activeOnly === '1' || req.query.activeOnly === 'true';

      const [{ data, error }, platformLink] = await Promise.all([
        db
          .from('platform_pins')
          .select('*')
          .order('priority', { ascending: false })
          .order('updated_at', { ascending: false })
          .limit(150),
        readOfficialPlatformLink(db, officialPlatformLink),
      ]);

      if (error) {
        if (error.code === 'PGRST205' || /platform_pins/i.test(error.message || '')) {
          if (!(globalThis as any).__konecta_fallback_pins__) {
            (globalThis as any).__konecta_fallback_pins__ = [
              {
                id: 'pin-default-1',
                content_type: 'platform',
                content_id: null,
                title: 'Konecta Angola - A Maior Rede Profissional e de Inovação',
                summary: 'Plataforma oficial de conexões, negócios, ideias, empresas e oportunidades em Angola.',
                tag: 'Destaque Oficial',
                link_url: 'https://ais-pre-6uqmefsdmczmfnw4nfbhmc-305525935745.europe-west2.run.app',
                route: '/',
                is_active: true,
                priority: 10,
                starts_at: new Date(Date.now() - 86400000).toISOString(),
                expires_at: null,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
              }
            ];
          }
          const fallbackRows = (globalThis as any).__konecta_fallback_pins__;
          const sortedItems = sortAndDeduplicatePins(fallbackRows, activeOnly);
          const items = await attachMediaToPins(db, sortedItems);
          return res.json({ success: true, platformLink, items });
        }
        return res.status(500).json({ error: error.message });
      }

      const sortedItems = sortAndDeduplicatePins(data || [], activeOnly);
      const items = await attachMediaToPins(db, sortedItems);
      return res.json({ success: true, platformLink, items });
    } catch (err: any) {
      if (!(globalThis as any).__konecta_fallback_pins__) {
        (globalThis as any).__konecta_fallback_pins__ = [];
      }
      const fallbackRows = (globalThis as any).__konecta_fallback_pins__;
      const sortedItems = sortAndDeduplicatePins(fallbackRows, req.query.activeOnly === '1');
      const items = await attachMediaToPins(getDbForReq(req), sortedItems);
      return res.json({ success: true, platformLink: 'https://ais-pre-6uqmefsdmczmfnw4nfbhmc-305525935745.europe-west2.run.app', items });
    }
  });

  app.post(['/api/platform-news', '/api/platform-pins'], async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) {
        return res.status(403).json({ error: 'Apenas administradores podem publicar ou afixar conteúdos.' });
      }

      const db = getDbForReq(req);
      const {
        title,
        summary,
        tag,
        link_url,
        route,
        content_type,
        content_id,
        priority,
        starts_at,
        is_active,
        expires_at,
        image_url,
        music_track_id,
        music_track,
        audio_url,
        music_start_ms,
        music_end_ms,
        music_volume,
      } = req.body || {};

      if (!title || typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ error: 'Título da novidade ou destaque é obrigatório.' });
      }

      const nowIso = new Date().toISOString();
      const rawRoute = typeof route === 'string' && route.trim()
        ? route.trim()
        : typeof link_url === 'string' && link_url.trim()
          ? link_url.trim()
          : null;

      const parsedRef = parseContentRefFromRoute(rawRoute);
      const resolvedType =
        typeof content_type === 'string' && content_type.trim()
          ? content_type.trim().slice(0, 40)
          : parsedRef.content_type;
      const resolvedId =
        typeof content_id === 'string' && content_id.trim()
          ? content_id.trim().slice(0, 128)
          : parsedRef.content_id;
      const resolvedPriority = Number.isFinite(Number(priority)) ? Math.round(Number(priority)) : 0;
      const resolvedStartsAt =
        typeof starts_at === 'string' && starts_at.trim() ? starts_at.trim() : nowIso;
      const resolvedExpiresAt =
        typeof expires_at === 'string' && expires_at.trim() ? expires_at.trim() : null;

      const cleanTitle = title.trim().slice(0, 140);
      const cleanSummary = typeof summary === 'string' ? summary.trim().slice(0, 320) : '';
      const cleanTag =
        typeof tag === 'string' && tag.trim()
          ? tag.trim().slice(0, 40)
          : resolvedId
            ? 'Destaque Oficial'
            : 'Novidade';

      const authorName =
        admin.user_metadata?.full_name ||
        admin.email?.split('@')[0] ||
        'Administração Konecta';

      // Try database operation first
      let savedItem: any = null;
      let dbError: any = null;

      try {
        let existingRow: any = null;
        if (resolvedId) {
          const { data: byContent, error: errC } = await db
            .from('platform_pins')
            .select('*')
            .eq('content_type', resolvedType)
            .eq('content_id', resolvedId)
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (errC) dbError = errC;
          existingRow = byContent;
        } else if (rawRoute) {
          const norm = normalizePinRoute(rawRoute);
          const { data: candidates, error: errR } = await db
            .from('platform_pins')
            .select('*')
            .or(`route.eq.${norm},link_url.eq.${rawRoute}`)
            .limit(1)
            .maybeSingle();
          if (errR) dbError = errR;
          existingRow = candidates;
        }

        if (!dbError) {
          if (existingRow?.id) {
            const { data: updated, error: updErr } = await db
              .from('platform_pins')
              .update({
                title: cleanTitle,
                summary: cleanSummary || existingRow.summary || '',
                tag: cleanTag,
                route: rawRoute,
                link_url: rawRoute,
                content_type: resolvedType,
                content_id: resolvedId,
                pinned_by: admin.id,
                author_name: existingRow.author_name || authorName,
                is_active: is_active !== false,
                priority: resolvedPriority,
                starts_at: resolvedStartsAt,
                expires_at: resolvedExpiresAt,
                updated_at: nowIso,
              })
              .eq('id', existingRow.id)
              .select('*')
              .single();

            if (updErr) dbError = updErr;
            else savedItem = updated;
          } else {
            const { data: inserted, error: insErr } = await db
              .from('platform_pins')
              .insert({
                content_type: resolvedType,
                content_id: resolvedId,
                title: cleanTitle,
                summary: cleanSummary,
                tag: cleanTag,
                route: rawRoute,
                link_url: rawRoute,
                pinned_by: admin.id,
                author_name: authorName,
                is_active: is_active !== false,
                priority: resolvedPriority,
                starts_at: resolvedStartsAt,
                expires_at: resolvedExpiresAt,
                created_at: nowIso,
                updated_at: nowIso,
              })
              .select('*')
              .single();

            if (insErr) dbError = insErr;
            else savedItem = inserted;
          }
        }
      } catch (e: any) {
        dbError = e;
      }

      const customMedia: PinMediaPayload = {
        image_url: typeof image_url === 'string' && image_url.trim() ? image_url.trim() : null,
        music_track_id: typeof music_track_id === 'string' && music_track_id.trim() ? music_track_id.trim() : music_track?.id || null,
        music_track: music_track || null,
        audio_url: typeof audio_url === 'string' && audio_url.trim() ? audio_url.trim() : music_track?.audio_url || null,
        music_start_ms: typeof music_start_ms === 'number' ? music_start_ms : null,
        music_end_ms: typeof music_end_ms === 'number' ? music_end_ms : null,
        music_volume: typeof music_volume === 'number' ? music_volume : null,
      };

      // If table missing or error, use fallback memory store
      if (dbError || !savedItem) {
        if (!(globalThis as any).__konecta_fallback_pins__) {
          (globalThis as any).__konecta_fallback_pins__ = [];
        }
        const pins = (globalThis as any).__konecta_fallback_pins__ as any[];
        let existing = pins.find(p => 
          (resolvedId && p.content_type === resolvedType && p.content_id === resolvedId) ||
          (rawRoute && (p.route === rawRoute || p.link_url === rawRoute))
        );

        if (existing) {
          existing.title = cleanTitle;
          existing.summary = cleanSummary || existing.summary;
          existing.tag = cleanTag;
          existing.route = rawRoute;
          existing.link_url = rawRoute;
          existing.is_active = is_active !== false;
          existing.priority = resolvedPriority;
          existing.starts_at = resolvedStartsAt;
          existing.expires_at = resolvedExpiresAt;
          existing.updated_at = nowIso;
          if (customMedia.image_url !== undefined) existing.image_url = customMedia.image_url;
          if (customMedia.music_track_id !== undefined) existing.music_track_id = customMedia.music_track_id;
          if (customMedia.music_track !== undefined) existing.music_track = customMedia.music_track;
          if (customMedia.audio_url !== undefined) existing.audio_url = customMedia.audio_url;
          if (customMedia.music_start_ms !== undefined) existing.music_start_ms = customMedia.music_start_ms;
          if (customMedia.music_end_ms !== undefined) existing.music_end_ms = customMedia.music_end_ms;
          if (customMedia.music_volume !== undefined) existing.music_volume = customMedia.music_volume;
          savedItem = existing;
        } else {
          savedItem = {
            id: 'pin-fb-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
            content_type: resolvedType,
            content_id: resolvedId,
            title: cleanTitle,
            summary: cleanSummary,
            tag: cleanTag,
            route: rawRoute,
            link_url: rawRoute,
            pinned_by: admin.id,
            author_name: authorName,
            is_active: is_active !== false,
            priority: resolvedPriority,
            starts_at: resolvedStartsAt,
            expires_at: resolvedExpiresAt,
            image_url: customMedia.image_url,
            music_track_id: customMedia.music_track_id,
            music_track: customMedia.music_track,
            audio_url: customMedia.audio_url,
            music_start_ms: customMedia.music_start_ms,
            music_end_ms: customMedia.music_end_ms,
            music_volume: customMedia.music_volume,
            created_at: nowIso,
            updated_at: nowIso
          };
          pins.unshift(savedItem);
        }
      } else if (savedItem?.id) {
        await writePinMedia(db, admin.id, savedItem.id, customMedia);
      }

      const [hydratedSaved] = await attachMediaToPins(db, [savedItem]);
      const platformLink = await readOfficialPlatformLink(db, officialPlatformLink);
      return res.json({ success: true, item: hydratedSaved || savedItem, platformLink });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao afixar conteúdo no rodapé.' });
    }
  });

  app.patch(['/api/platform-news/:id', '/api/platform-pins/:id'], async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) {
        return res.status(403).json({ error: 'Apenas administradores podem atualizar destaques.' });
      }
      const { id } = req.params;
      const db = getDbForReq(req);
      const {
        title,
        summary,
        tag,
        link_url,
        route,
        is_active,
        priority,
        starts_at,
        expires_at,
        image_url,
        music_track_id,
        music_track,
        audio_url,
        music_start_ms,
        music_end_ms,
        music_volume,
      } = req.body || {};

      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (typeof title === 'string' && title.trim()) patch.title = title.trim().slice(0, 140);
      if (typeof summary === 'string') patch.summary = summary.trim().slice(0, 320);
      if (typeof tag === 'string') patch.tag = tag.trim().slice(0, 40) || 'Novidade';
      if (route !== undefined || link_url !== undefined) {
        const raw = route !== undefined ? route : link_url;
        const clean = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
        patch.route = clean;
        patch.link_url = clean;
      }
      if (typeof is_active === 'boolean') patch.is_active = is_active;
      if (priority !== undefined && Number.isFinite(Number(priority))) {
        patch.priority = Math.round(Number(priority));
      }
      if (typeof starts_at === 'string' && starts_at.trim()) patch.starts_at = starts_at.trim();
      if (expires_at !== undefined) {
        patch.expires_at = typeof expires_at === 'string' && expires_at.trim() ? expires_at.trim() : null;
      }

      let updatedItem: any = null;
      let dbErr: any = null;

      try {
        const { data: updated, error } = await db
          .from('platform_pins')
          .update(patch)
          .eq('id', id)
          .select('*')
          .maybeSingle();
        if (error) dbErr = error;
        else updatedItem = updated;
      } catch (e: any) {
        dbErr = e;
      }

      const mediaPatchProvided =
        image_url !== undefined ||
        music_track_id !== undefined ||
        music_track !== undefined ||
        audio_url !== undefined;

      if (dbErr || !updatedItem) {
        const pins = (globalThis as any).__konecta_fallback_pins__ || [];
        const index = pins.findIndex((p: any) => p.id === id);
        if (index >= 0) {
          pins[index] = {
            ...pins[index],
            ...patch,
            ...(mediaPatchProvided
              ? {
                  image_url: image_url ?? null,
                  music_track_id: music_track_id ?? music_track?.id ?? null,
                  music_track: music_track ?? null,
                  audio_url: audio_url ?? music_track?.audio_url ?? null,
                  music_start_ms: music_start_ms ?? null,
                  music_end_ms: music_end_ms ?? null,
                  music_volume: music_volume ?? null,
                }
              : {}),
          };
          updatedItem = pins[index];
        }
      } else if (mediaPatchProvided && updatedItem?.id) {
        await writePinMedia(db, admin.id, updatedItem.id, {
          image_url: typeof image_url === 'string' && image_url.trim() ? image_url.trim() : null,
          music_track_id: typeof music_track_id === 'string' && music_track_id.trim() ? music_track_id.trim() : music_track?.id || null,
          music_track: music_track || null,
          audio_url: typeof audio_url === 'string' && audio_url.trim() ? audio_url.trim() : music_track?.audio_url || null,
          music_start_ms: typeof music_start_ms === 'number' ? music_start_ms : null,
          music_end_ms: typeof music_end_ms === 'number' ? music_end_ms : null,
          music_volume: typeof music_volume === 'number' ? music_volume : null,
        });
      }

      if (!updatedItem) return res.status(404).json({ error: 'Destaque não encontrado.' });

      const [hydratedUpdated] = await attachMediaToPins(db, [updatedItem]);
      const platformLink = await readOfficialPlatformLink(db, officialPlatformLink);
      return res.json({ success: true, item: hydratedUpdated || updatedItem, platformLink });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao atualizar destaque.' });
    }
  });

  app.delete(['/api/platform-news', '/api/platform-pins'], async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) {
        return res.status(403).json({ error: 'Apenas administradores podem desafixar conteúdos.' });
      }
      const db = getDbForReq(req);
      const rawLink = typeof req.query.linkUrl === 'string' ? req.query.linkUrl : req.body?.linkUrl;
      const contentType = typeof req.query.contentType === 'string' ? req.query.contentType : '';
      const contentId = typeof req.query.contentId === 'string' ? req.query.contentId : '';

      let deletedCount = 0;
      try {
        if (contentType && contentId) {
          const { data: removed } = await db
            .from('platform_pins')
            .delete()
            .eq('content_type', contentType)
            .eq('content_id', contentId)
            .select('id');
          deletedCount = removed?.length || 0;
        } else {
          const targetNorm = normalizePinRoute(rawLink);
          if (!targetNorm) {
            return res.status(400).json({ error: 'Informe o linkUrl ou contentType/contentId a desafixar.' });
          }
          const parsedRef = parseContentRefFromRoute(targetNorm);
          const { data: allRows } = await db.from('platform_pins').select('id, route, link_url, content_type, content_id');
          const idsToDelete = (allRows || [])
            .filter((row: any) => {
              if (
                parsedRef.content_id &&
                row.content_type === parsedRef.content_type &&
                row.content_id === parsedRef.content_id
              ) {
                return true;
              }
              return (
                normalizePinRoute(row.route || row.link_url) === targetNorm
              );
            })
            .map((row: any) => row.id);

          if (idsToDelete.length > 0) {
            await db.from('platform_pins').delete().in('id', idsToDelete);
            deletedCount = idsToDelete.length;
            await Promise.all(idsToDelete.map((pid: string) => deletePinMedia(db, pid)));
          }
        }
      } catch {}

      // Also clean up fallback pins
      if ((globalThis as any).__konecta_fallback_pins__) {
        const pins = (globalThis as any).__konecta_fallback_pins__ as any[];
        const targetNorm = normalizePinRoute(rawLink);
        const parsedRef = parseContentRefFromRoute(targetNorm);
        const nextPins = pins.filter((p: any) => {
          if (contentType && contentId && p.content_type === contentType && p.content_id === contentId) {
            deletedCount++;
            return false;
          }
          if (parsedRef.content_id && p.content_type === parsedRef.content_type && p.content_id === parsedRef.content_id) {
            deletedCount++;
            return false;
          }
          if (targetNorm && normalizePinRoute(p.route || p.link_url) === targetNorm) {
            deletedCount++;
            return false;
          }
          return true;
        });
        (globalThis as any).__konecta_fallback_pins__ = nextPins;
      }

      return res.json({ success: true, removedCount: deletedCount });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao desafixar conteúdo.' });
    }
  });

  app.delete(['/api/platform-news/:id', '/api/platform-pins/:id'], async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) {
        return res.status(403).json({ error: 'Apenas administradores podem remover destaques.' });
      }
      const db = getDbForReq(req);
      const { id } = req.params;
      try {
        await db.from('platform_pins').delete().eq('id', id);
        await deletePinMedia(db, id);
      } catch {}

      if ((globalThis as any).__konecta_fallback_pins__) {
        (globalThis as any).__konecta_fallback_pins__ = (
          (globalThis as any).__konecta_fallback_pins__ as any[]
        ).filter((p: any) => p.id !== id);
      }

      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao remover destaque.' });
    }
  });

  app.put('/api/platform-link', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) {
        return res.status(403).json({ error: 'Apenas administradores podem atualizar o link oficial.' });
      }
      const { platformLink } = req.body || {};
      if (!platformLink || typeof platformLink !== 'string' || !/^https?:\/\//i.test(platformLink.trim())) {
        return res.status(400).json({ error: 'Informe um URL válido começando por https:// ou http://' });
      }
      const db = getDbForReq(req);
      const cleanLink = platformLink.trim();
      const saveRes = await writeOfficialPlatformLink(db, admin.id, cleanLink);
      if (!saveRes.success) {
        return res.status(500).json({ error: saveRes.error || 'Erro ao guardar link oficial no Supabase.' });
      }
      return res.json({ success: true, platformLink: cleanLink });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao atualizar link oficial.' });
    }
  });

  // ---------------------------------------------------------------------------
  // B. ADMIN OVERVIEW & REAL-TIME METRICS
  // ---------------------------------------------------------------------------
  app.get('/api/admin/overview', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) {
        return res.status(403).json({ error: 'Acesso restrito a administradores.' });
      }
      const db = getDbForReq(req);
      const activeThresholdIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();

      const [
        usersRes,
        activePresenceRes,
        postsRes,
        reelsRes,
        orgsRes,
        communitiesRes,
        ideasRes,
        projectsRes,
        challengesRes,
        eventsRes,
        pendingReportsRes,
        pendingCommentReportsRes,
        pendingProfileVerifRes,
        pendingOrgVerifRes,
        pendingQueueRes,
        recentActionsRes,
      ] = await Promise.allSettled([
        db.from('profiles').select('*', { count: 'exact', head: true }),
        db.from('user_presence').select('user_id', { count: 'exact', head: true }).gte('last_seen_at', activeThresholdIso),
        db.from('posts').select('*', { count: 'exact', head: true }).neq('status', 'removed'),
        db.from('reels').select('*', { count: 'exact', head: true }).neq('status', 'removed'),
        db.from('organizations').select('*', { count: 'exact', head: true }),
        db.from('communities').select('*', { count: 'exact', head: true }),
        db.from('ideas').select('*', { count: 'exact', head: true }),
        db.from('projects').select('*', { count: 'exact', head: true }),
        db.from('challenges').select('*', { count: 'exact', head: true }),
        db.from('events').select('*', { count: 'exact', head: true }),
        db.from('reports').select('*', { count: 'exact', head: true }).in('status', ['open', 'pending']),
        db.from('comment_reports').select('*', { count: 'exact', head: true }).in('status', ['open', 'pending']),
        db.from('profile_verification_requests').select('*', { count: 'exact', head: true }).in('status', ['pending', 'in_review', 'verification_pending']),
        db.from('organization_verification_requests').select('*', { count: 'exact', head: true }).in('status', ['pending', 'in_review', 'verification_pending']),
        db.from('content_moderation_queue').select('*', { count: 'exact', head: true }).in('status', ['pending', 'assigned', 'escalated', 'open', 'review']),
        db.from('moderation_actions').select('*').order('created_at', { ascending: false }).limit(15),
      ]);

      const countOf = (r: PromiseSettledResult<any>) =>
        r.status === 'fulfilled' && typeof r.value?.count === 'number' ? r.value.count : 0;

      const recentActions =
        recentActionsRes.status === 'fulfilled' && Array.isArray(recentActionsRes.value?.data)
          ? recentActionsRes.value.data
          : [];

      const actorIds = Array.from(
        new Set(recentActions.map((a: any) => a.moderator_id || a.admin_id).filter(Boolean))
      );
      const actorMap: Record<string, string> = {};
      if (actorIds.length > 0) {
        const { data: profs } = await db
          .from('profiles')
          .select('user_id, display_name, username')
          .in('user_id', actorIds);
        for (const p of profs || []) {
          actorMap[p.user_id] = p.display_name || p.username || 'Administrador';
        }
      }

      return res.json({
        success: true,
        stats: {
          users: countOf(usersRes),
          activeUsers: countOf(activePresenceRes),
          posts: countOf(postsRes),
          reels: countOf(reelsRes),
          organizations: countOf(orgsRes),
          communities: countOf(communitiesRes),
          ideas: countOf(ideasRes),
          projects: countOf(projectsRes),
          challenges: countOf(challengesRes),
          events: countOf(eventsRes),
          pendingReports: countOf(pendingReportsRes) + countOf(pendingCommentReportsRes),
          pendingVerifications: countOf(pendingProfileVerifRes) + countOf(pendingOrgVerifRes),
          pendingModeration: countOf(pendingQueueRes),
        },
        recentActivity: recentActions.map((a: any) => ({
          ...a,
          moderator_name: actorMap[a.moderator_id || a.admin_id] || 'Administrador',
        })),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao carregar visão geral administrativa.' });
    }
  });

  // ---------------------------------------------------------------------------
  // C. ADMIN USER MANAGEMENT
  // ---------------------------------------------------------------------------
  app.get('/api/admin/users', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const search = String(req.query.q || '').trim().toLowerCase();
      const statusFilter = String(req.query.status || 'all').trim().toLowerCase();
      const limit = Math.min(100, Math.max(10, parseInt(String(req.query.limit || '50'), 10) || 50));

      let query = db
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
      if (error) return res.status(500).json({ error: error.message });

      const userIds = (profs || []).map((p: any) => p.user_id).filter(Boolean);
      const rolesMap: Record<string, string[]> = {};
      const warningsCountMap: Record<string, number> = {};
      const presenceMap: Record<string, string> = {};

      if (userIds.length > 0) {
        const [rolesRes, warnRes, presRes] = await Promise.allSettled([
          db.from('user_roles').select('user_id, role').in('user_id', userIds),
          db.from('user_warnings').select('user_id').in('user_id', userIds),
          db.from('user_presence').select('user_id, last_seen_at').in('user_id', userIds),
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
        account_status: p.account_status || 'active',
      }));

      return res.json({ success: true, users });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao pesquisar utilizadores.' });
    }
  });

  app.get('/api/admin/users/:userId', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const { userId } = req.params;

      const [profRes, rolesRes, postsRes, reelsRes, warningsRes, verifRes, reportsAgainstRes] = await Promise.allSettled([
        db.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
        db.from('user_roles').select('*').eq('user_id', userId),
        db.from('posts').select('id, body, status, visibility, shared_from_type, shared_from_id, created_at').eq('author_id', userId).order('created_at', { ascending: false }).limit(20),
        db.from('reels').select('id, caption, video_url, thumbnail_url, duration_seconds, status, created_at').eq('author_id', userId).order('created_at', { ascending: false }).limit(12),
        db.from('user_warnings').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        db.from('profile_verification_requests').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(5),
        db.from('reports').select('*').eq('target_id', userId).order('created_at', { ascending: false }).limit(20),
      ]);

      const profile = profRes.status === 'fulfilled' ? profRes.value?.data : null;
      if (!profile) return res.status(404).json({ error: 'Perfil não encontrado.' });

      const rawUserPosts = postsRes.status === 'fulfilled' ? (postsRes.value?.data || []) : [];
      const rawUserReels = reelsRes.status === 'fulfilled' ? (reelsRes.value?.data || []) : [];

      const mediaMap = await hydrateContentTargets(db, [
        ...rawUserPosts.map((p: any) => ({ content_type: 'post', content_id: p.id })),
        ...rawUserReels.map((r: any) => ({ content_type: 'reel', content_id: r.id })),
      ]);

      const hydratedPosts = rawUserPosts.map((p: any) => {
        const media = mediaMap[`post:${p.id}`];
        return {
          ...p,
          image_url: media?.image_url || null,
          thumbnail_url: media?.thumbnail_url || null,
          video_url: media?.video_url || null,
          media_type: media?.media_type || 'none',
          media_items: media?.media_items || [],
        };
      });

      const hydratedReels = rawUserReels.map((r: any) => {
        const media = mediaMap[`reel:${r.id}`];
        return {
          ...r,
          video_url: r.video_url || media?.video_url || null,
          thumbnail_url: r.thumbnail_url || media?.thumbnail_url || deriveCloudinaryVideoPoster(r.video_url),
        };
      });

      return res.json({
        success: true,
        user: {
          ...profile,
          id: profile.user_id,
          roles: rolesRes.status === 'fulfilled' ? (rolesRes.value?.data || []).map((r: any) => r.role) : [],
          posts: hydratedPosts,
          reels: hydratedReels,
          warnings: warningsRes.status === 'fulfilled' ? (warningsRes.value?.data || []) : [],
          verificationRequests: verifRes.status === 'fulfilled' ? (verifRes.value?.data || []) : [],
          reports: reportsAgainstRes.status === 'fulfilled' ? (reportsAgainstRes.value?.data || []) : [],
        },
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao carregar detalhes do utilizador.' });
    }
  });

  app.post('/api/admin/users/:userId/status', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const { userId } = req.params;
      const { status, reason, durationDays } = req.body || {};

      if (status !== 'active' && status !== 'suspended') {
        return res.status(400).json({ error: 'Estado inválido (use "active" ou "suspended").' });
      }
      if (userId === admin.id && status === 'suspended') {
        return res.status(400).json({ error: 'Não pode suspender a sua própria conta.' });
      }
      const cleanReason = String(reason || '').trim();
      if (status === 'suspended' && cleanReason.length < 3) {
        return res.status(400).json({ error: 'Justificação obrigatória para suspensão (mín. 3 caracteres).' });
      }

      const nowIso = new Date().toISOString();
      const suspendedUntil =
        status === 'suspended' && Number(durationDays) > 0
          ? new Date(Date.now() + Number(durationDays) * 86400000).toISOString()
          : null;

      const { error } = await db
        .from('profiles')
        .update({
          account_status: status,
          suspended_until: status === 'suspended' ? suspendedUntil : null,
          suspension_reason: status === 'suspended' ? cleanReason : null,
          updated_at: nowIso,
        })
        .eq('user_id', userId);

      if (error) return res.status(500).json({ error: error.message });

      try {
        await db.from('moderation_actions').insert({
          moderator_id: admin.id,
          target_type: 'user',
          target_id: userId,
          action: status === 'suspended' ? 'suspend_user' : 'reactivate_user',
          reason: cleanReason || 'Conta reativada pela administração.',
          created_at: nowIso,
        });
      } catch {}

      try {
        await db.from('notifications').insert({
          user_id: userId,
          actor_id: admin.id,
          title: status === 'suspended' ? 'Conta Suspensa Temporariamente' : 'Conta Reativada',
          body:
            status === 'suspended'
              ? `A sua conta foi suspensa pela moderação. Motivo: ${cleanReason}`
              : 'A sua conta foi reativada pela administração da KONECTA.',
          notification_type: 'moderation_decision',
          target_type: 'profile',
          target_id: userId,
          created_at: nowIso,
        });
      } catch {}

      return res.json({ success: true, status, suspended_until: suspendedUntil });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao atualizar estado da conta.' });
    }
  });

  app.post('/api/admin/users/:userId/warn', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const { userId } = req.params;
      const { reason, severity, relatedReportId } = req.body || {};
      const cleanReason = String(reason || '').trim();

      if (cleanReason.length < 3) {
        return res.status(400).json({ error: 'Motivo da advertência obrigatório (mín. 3 caracteres).' });
      }

      const validSeverity = ['notice', 'warning', 'severe'].includes(String(severity))
        ? String(severity)
        : 'warning';
      const nowIso = new Date().toISOString();

      const { data: warning, error } = await db
        .from('user_warnings')
        .insert({
          user_id: userId,
          issued_by: admin.id,
          reason: cleanReason,
          severity: validSeverity,
          related_report_id: relatedReportId || null,
          created_at: nowIso,
        })
        .select('*')
        .single();

      if (error) return res.status(500).json({ error: error.message });

      try {
        await db.from('moderation_actions').insert({
          moderator_id: admin.id,
          target_type: 'user',
          target_id: userId,
          action: 'warn_user',
          reason: cleanReason,
          created_at: nowIso,
        });
      } catch {}

      try {
        await db.from('notifications').insert({
          user_id: userId,
          actor_id: admin.id,
          title: 'Advertência da Administração KONECTA',
          body: cleanReason,
          notification_type: 'moderation_decision',
          target_type: 'profile',
          target_id: userId,
          created_at: nowIso,
        });
      } catch {}

      return res.json({ success: true, warning });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao registar advertência.' });
    }
  });

  app.put('/api/admin/users/:userId/roles', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const { userId } = req.params;
      const { roles } = req.body || {};
      const allowed = new Set(['admin', 'moderator', 'member']);
      const normalizedRoles = Array.from(
        new Set(
          (Array.isArray(roles) ? roles : [])
            .map((r: unknown) => String(r || '').trim().toLowerCase())
            .filter((r) => allowed.has(r))
        )
      );

      if (userId === admin.id && !normalizedRoles.includes('admin')) {
        return res.status(400).json({ error: 'Não pode remover o seu próprio cargo de administrador.' });
      }

      await db.from('user_roles').delete().eq('user_id', userId);
      const toInsert = normalizedRoles.filter((r) => r !== 'member');
      if (toInsert.length > 0) {
        const { error } = await db.from('user_roles').insert(
          toInsert.map((role) => ({
            user_id: userId,
            role,
            created_at: new Date().toISOString(),
          }))
        );
        if (error) return res.status(500).json({ error: error.message });
      }

      return res.json({ success: true, roles: normalizedRoles.length ? normalizedRoles : ['member'] });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao atualizar permissões.' });
    }
  });

  // ---------------------------------------------------------------------------
  // D. REPORTS, COMMENT REPORTS, MODERATION QUEUE & APPEALS
  // ---------------------------------------------------------------------------
  app.get('/api/admin/moderation/overview', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const [reportsRes, commentReportsRes, queueRes, appealsRes, actionsRes, postsRes, reelsRes, videosRes, orgPostsRes] = await Promise.allSettled([
        db.from('reports').select('*').order('created_at', { ascending: false }).limit(150),
        db.from('comment_reports').select('*').order('created_at', { ascending: false }).limit(150),
        db.from('content_moderation_queue').select('*').order('created_at', { ascending: false }).limit(350),
        db.from('moderation_appeals').select('*, moderation_actions(*)').order('created_at', { ascending: false }).limit(80),
        db.from('moderation_actions').select('*').order('created_at', { ascending: false }).limit(80),
        db.from('posts').select('id, author_id, body, status, created_at, visibility').order('created_at', { ascending: false }).limit(250),
        db.from('reels').select('id, author_id, caption, status, created_at, video_url, thumbnail_url').order('created_at', { ascending: false }).limit(250),
        db.from('videos').select('id, post_id, author_id, video_url, thumbnail_url, created_at, posts!videos_post_id_fkey(body, status)').order('created_at', { ascending: false }).limit(150),
        db.from('organization_posts').select('id, organization_id, author_id, title, content, media, status, created_at').order('created_at', { ascending: false }).limit(150),
      ]);

      const rawReports = reportsRes.status === 'fulfilled' && Array.isArray(reportsRes.value?.data) ? reportsRes.value.data : [];
      const rawCommentReports = commentReportsRes.status === 'fulfilled' && Array.isArray(commentReportsRes.value?.data) ? commentReportsRes.value.data : [];
      let unsortQueue = queueRes.status === 'fulfilled' && Array.isArray(queueRes.value?.data) ? [...queueRes.value.data] : [];
      const dbPosts = postsRes.status === 'fulfilled' && Array.isArray(postsRes.value?.data) ? postsRes.value.data : [];
      const dbReels = reelsRes.status === 'fulfilled' && Array.isArray(reelsRes.value?.data) ? reelsRes.value.data : [];
      const dbVideos = videosRes.status === 'fulfilled' && Array.isArray(videosRes.value?.data) ? videosRes.value.data : [];
      const dbOrgPosts = orgPostsRes.status === 'fulfilled' && Array.isArray(orgPostsRes.value?.data) ? orgPostsRes.value.data : [];

      // Guarantee every post, reel, video, and organization post is enqueued for admin review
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
            created_at: p.created_at || new Date().toISOString(),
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
            created_at: r.created_at || new Date().toISOString(),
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
            created_at: v.created_at || new Date().toISOString(),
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
            created_at: op.created_at || new Date().toISOString(),
          };
          unsortQueue.unshift(queueItem);
          itemsToPersist.push(queueItem);
        }
      }

      if (itemsToPersist.length > 0) {
        // Never return synthetic queue IDs before the database confirms persistence.
        // The previous fire-and-forget insert let the admin click a row that did not exist yet.
        const syntheticIds = new Set(itemsToPersist.map((item: any) => String(item.id)));
        try {
          const { data: persistedItems, error: persistError } = await db
            .from('content_moderation_queue')
            .insert(itemsToPersist)
            .select('*');
          if (persistError || !Array.isArray(persistedItems) || persistedItems.length !== itemsToPersist.length) {
            unsortQueue = unsortQueue.filter((item: any) => !syntheticIds.has(String(item.id)));
            console.error('[ModerationQueue] Não foi possível persistir todos os itens gerados:', persistError?.message || 'resposta incompleta');
          }
        } catch (persistError: any) {
          unsortQueue = unsortQueue.filter((item: any) => !syntheticIds.has(String(item.id)));
          console.error('[ModerationQueue] Falha ao persistir itens gerados:', persistError?.message || persistError);
        }
      }

      const isPendingQueueStatus = (st: unknown) =>
        !st || ['pending', 'review', 'assigned', 'escalated', 'open'].includes(String(st).toLowerCase());
      const rawQueue = [...unsortQueue].sort((a: any, b: any) => {
        const aPend = isPendingQueueStatus(a?.status) ? 1 : 0;
        const bPend = isPendingQueueStatus(b?.status) ? 1 : 0;
        if (aPend !== bPend) return bPend - aPend;
        const prioDiff = (Number(b?.priority) || 0) - (Number(a?.priority) || 0);
        if (prioDiff !== 0) return prioDiff;
        return (Date.parse(b?.created_at || '') || 0) - (Date.parse(a?.created_at || '') || 0);
      });
      const rawAppeals = appealsRes.status === 'fulfilled' && Array.isArray(appealsRes.value?.data) ? appealsRes.value.data : [];
      const rawActions = actionsRes.status === 'fulfilled' && Array.isArray(actionsRes.value?.data) ? actionsRes.value.data : [];

      // Collect all target refs across reports, commentReports, queue, appeals, and actions
      const allTargetRefs: Array<{ content_type: string; content_id: string }> = [];
      for (const r of rawReports) {
        if (r?.target_type && r?.target_id) {
          allTargetRefs.push({ content_type: r.target_type, content_id: r.target_id });
        }
      }
      for (const q of rawQueue) {
        if (q?.content_type && q?.content_id) {
          allTargetRefs.push({ content_type: q.content_type, content_id: q.content_id });
        }
      }
      for (const ap of rawAppeals) {
        const act = ap?.moderation_actions;
        if (act?.target_type && act?.target_id) {
          allTargetRefs.push({ content_type: act.target_type, content_id: act.target_id });
        }
      }
      for (const act of rawActions) {
        if (act?.target_type && act?.target_id) {
          allTargetRefs.push({ content_type: act.target_type, content_id: act.target_id });
        }
      }
      for (const cr of rawCommentReports) {
        if (cr?.comment_id) {
          allTargetRefs.push({ content_type: 'comment', content_id: cr.comment_id });
        }
      }

      const targetsMap = await hydrateContentTargets(db, allTargetRefs);

      const userIds = new Set<string>();
      for (const r of rawReports) {
        if (r.reporter_id) userIds.add(r.reporter_id);
        if (r.target_type === 'user' || r.target_type === 'profile') userIds.add(r.target_id);
      }
      for (const cr of rawCommentReports) {
        if (cr.reporter_id) userIds.add(cr.reporter_id);
      }
      Object.values(targetsMap).forEach((t) => {
        if (t?.author_id) userIds.add(t.author_id);
      });
      rawActions.forEach((a: any) => a?.moderator_id && userIds.add(a.moderator_id));
      rawAppeals.forEach((ap: any) => ap?.appellant_id && userIds.add(ap.appellant_id));

      const profilesMap: Record<string, any> = {};
      const uidList = Array.from(userIds).filter(Boolean);
      if (uidList.length > 0) {
        const { data: profs } = await db
          .from('profiles')
          .select('user_id, display_name, username, avatar_url, account_status')
          .in('user_id', uidList);
        for (const p of profs || []) {
          profilesMap[p.user_id] = p;
        }
      }

      const resolveTargetFor = (rawType?: string | null, rawId?: string | null): HydratedMediaTarget | null => {
        if (!rawType || !rawId) return null;
        return targetsMap[`${normalizePinContentType(rawType)}:${rawId}`] || null;
      };

      const hydratedReports = rawReports.map((r: any) => {
        const target = resolveTargetFor(r.target_type, r.target_id);
        const authorId =
          target?.author_id ||
          (r.target_type === 'user' || r.target_type === 'profile' ? r.target_id : null);
        return {
          ...r,
          reporter: profilesMap[r.reporter_id] || null,
          target_author: authorId ? profilesMap[authorId] || { user_id: authorId } : null,
          target_content: target,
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
              media_type: commentTarget.media_type,
            }
          : null;
        return {
          ...cr,
          reporter: profilesMap[cr.reporter_id] || null,
          comment,
          target_content: commentTarget,
          target_author: comment?.author_id ? profilesMap[comment.author_id] || { user_id: comment.author_id } : null,
        };
      });

      const hydratedQueue = rawQueue.map((q: any) => {
        const target = resolveTargetFor(q.content_type, q.content_id);
        return {
          ...q,
          target_content: target,
          target_author: target?.author_id ? profilesMap[target.author_id] || { user_id: target.author_id } : null,
        };
      });

      const hydratedAppeals = rawAppeals.map((ap: any) => {
        const act = ap?.moderation_actions;
        const target = act ? resolveTargetFor(act.target_type, act.target_id) : null;
        return {
          ...ap,
          appellant: profilesMap[ap.appellant_id] || null,
          target_content: target,
        };
      });

      const hydratedActions = rawActions.map((act: any) => ({
        ...act,
        moderator: profilesMap[act.moderator_id] || null,
        target_content: resolveTargetFor(act.target_type, act.target_id),
      }));

      return res.json({
        success: true,
        reports: hydratedReports,
        commentReports: hydratedCommentReports,
        queue: hydratedQueue,
        appeals: hydratedAppeals,
        actions: hydratedActions,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao carregar central de moderação.' });
    }
  });

  app.post('/api/admin/moderation/queue/:queueId/decide', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const { queueId } = req.params;
      const { action, reason } = req.body || {};
      const cleanAction = String(action || '').trim().toLowerCase();
      const cleanReason = String(reason || '').trim();

      if (!queueId) {
        return res.status(400).json({ error: 'Identificador do item na fila é obrigatório.' });
      }
      if (!['approve', 'reject', 'escalate'].includes(cleanAction)) {
        return res.status(400).json({ error: 'Ação inválida. Use approve, reject ou escalate.' });
      }
      if (cleanReason.length < 3) {
        return res.status(400).json({ error: 'O motivo é obrigatório (mínimo 3 caracteres).' });
      }

      let { data: queueRow, error: qErr } = await db
        .from('content_moderation_queue')
        .select('*')
        .eq('id', queueId)
        .maybeSingle();

      if (qErr) {
        return res.status(500).json({ error: qErr.message });
      }

      // Compatibility with older clients that sent content_id instead of queue.id.
      if (!queueRow) {
        const fallback = await db
          .from('content_moderation_queue')
          .select('*')
          .eq('content_id', queueId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (fallback.error) return res.status(500).json({ error: fallback.error.message });
        queueRow = fallback.data;
      }
      if (!queueRow) {
        return res.status(404).json({ error: 'Item da fila de moderação não encontrado. Atualiza a central e tenta novamente.' });
      }
      const effectiveQueueId = String(queueRow.id);

      const currentQueueStatus = String(queueRow.status || '').toLowerCase();
      const nextQueueStatus =
        cleanAction === 'approve'
          ? 'approved'
          : cleanAction === 'reject'
            ? 'rejected'
            : 'escalated';

      const normalizedType = normalizePinContentType(queueRow.content_type);
      const targetTableMap: Record<string, string> = {
        reel: 'reels',
        post: 'posts',
        idea: 'ideas',
        comment: 'post_comments',
        reel_comment: 'reel_comments',
        organization_post: 'organization_posts',
        video: 'videos',
      };
      const targetTable = targetTableMap[normalizedType] || null;

      let existingTargetRow: any = null;
      if (targetTable && queueRow.content_id) {
        const selectCols =
          targetTable === 'posts' || targetTable === 'reels'
            ? 'id, author_id, status, visibility'
            : targetTable === 'videos'
              ? 'id, author_id, status, post_id'
              : 'id, author_id, status';
        const { data: fetchedTarget } = await db
          .from(targetTable)
          .select(selectCols)
          .eq('id', queueRow.content_id)
          .maybeSingle();
        existingTargetRow = fetchedTarget || null;
      }

      const targetAlreadyPublished = String(existingTargetRow?.status || '').toLowerCase() === 'published';
      const allowOutOfSyncApprove =
        currentQueueStatus === 'approved' && cleanAction === 'approve' && Boolean(existingTargetRow) && !targetAlreadyPublished;

      if ((currentQueueStatus === 'approved' || currentQueueStatus === 'rejected') && !allowOutOfSyncApprove) {
        return res.status(409).json({
          error: `Este item já foi decidido anteriormente como "${currentQueueStatus}".`,
        });
      }

      const nowIso = new Date().toISOString();
      let rpcSucceeded = false;
      let rpcActionId: string | null = null;
      let rpcWarning: string | null = null;

      if (!allowOutOfSyncApprove) {
        try {
          const { data: rpcData, error: rpcErr } = await db.rpc('moderation_decide', {
            p_queue_id: effectiveQueueId,
            p_decision: cleanAction,
            p_reason: cleanReason,
          });
          if (rpcErr) {
            rpcWarning = rpcErr.message;
          } else if (typeof rpcData === 'string' && rpcData.trim()) {
            rpcActionId = rpcData.trim();
            rpcSucceeded = true;
          } else if (rpcData && typeof rpcData === 'object') {
            if ((rpcData as any).success === true) {
              rpcSucceeded = true;
              if ((rpcData as any).action_id) {
                rpcActionId = String((rpcData as any).action_id);
              }
            } else if ((rpcData as any).success === false) {
              rpcWarning = String((rpcData as any).error || 'RPC moderation_decide recusou a operação.');
            }
          }
        } catch (rpcEx: any) {
          rpcWarning = rpcEx?.message || 'RPC unavailable';
        }
      }

      const queueUpdatePayload: Record<string, any> = {
        status: nextQueueStatus,
        decision_reason: cleanReason,
        assigned_to: admin.id,
        reviewed_at: nowIso,
      };
      if (cleanAction === 'escalate') {
        queueUpdatePayload.priority = Math.max(Number(queueRow.priority) || 1, 3);
      }

      const { data: updatedQueueRow, error: queueUpdErr } = await db
        .from('content_moderation_queue')
        .update(queueUpdatePayload)
        .eq('id', effectiveQueueId)
        .select('id, status, decision_reason, reviewed_at, action_id')
        .maybeSingle();

      if (queueUpdErr || !updatedQueueRow || updatedQueueRow.status !== nextQueueStatus) {
        return res.status(500).json({
          error: queueUpdErr?.message || 'Falha ao confirmar atualização da fila de moderação.',
        });
      }

      let nextContentStatus: string | null = null;
      let targetAuthorId: string | null = queueRow.content_author_id || queueRow.submitted_by || null;

      if (targetTable && queueRow.content_id) {
        const targetRow = existingTargetRow;
        if (targetRow?.author_id) {
          targetAuthorId = targetRow.author_id;
        }

        if (cleanAction === 'approve' || cleanAction === 'reject') {
          nextContentStatus = cleanAction === 'approve' ? 'published' : 'removed';
          const targetPayload: Record<string, any> = {
            status: nextContentStatus,
            updated_at: nowIso,
          };
          if (
            cleanAction === 'approve' &&
            (targetTable === 'posts' || targetTable === 'reels') &&
            (!targetRow?.visibility || String(targetRow.visibility).trim() === '')
          ) {
            targetPayload.visibility = 'public';
          }

          let { error: targetUpdErr } = await db
            .from(targetTable)
            .update(targetPayload)
            .eq('id', queueRow.content_id);

          if (targetUpdErr && /updated_at/i.test(targetUpdErr.message || '')) {
            const { updated_at: _omit, ...withoutUpdatedAt } = targetPayload;
            const retryRes = await db
              .from(targetTable)
              .update(withoutUpdatedAt)
              .eq('id', queueRow.content_id);
            targetUpdErr = retryRes.error;
          }

          if (targetUpdErr) {
            return res.status(500).json({
              error: `Fila atualizada, mas falhou ao atualizar ${targetTable}: ${targetUpdErr.message}`,
            });
          }

          const { data: confirmedTarget } = await db
            .from(targetTable)
            .select('id, status')
            .eq('id', queueRow.content_id)
            .maybeSingle();
          if (targetRow && (!confirmedTarget || confirmedTarget.status !== nextContentStatus)) {
            return res.status(500).json({
              error: `Não foi possível confirmar o novo estado "${nextContentStatus}" em ${targetTable}.`,
            });
          }

          if (targetTable === 'posts') {
            const { error: linkedVideoError } = await db
              .from('videos')
              .update({ status: nextContentStatus, updated_at: nowIso })
              .eq('post_id', queueRow.content_id);
            if (linkedVideoError) {
              return res.status(500).json({ error: `Publicação atualizada, mas não foi possível sincronizar o vídeo: ${linkedVideoError.message}` });
            }
          } else if (targetTable === 'videos' && targetRow?.post_id) {
            const { error: parentPostError } = await db
              .from('posts')
              .update({ status: nextContentStatus, updated_at: nowIso })
              .eq('id', targetRow.post_id);
            if (parentPostError) {
              return res.status(500).json({ error: `Vídeo atualizado, mas não foi possível sincronizar a publicação: ${parentPostError.message}` });
            }
          }
        }
      }

      let finalActionId: string | null = rpcActionId || (updatedQueueRow.action_id ? String(updatedQueueRow.action_id) : null);
      if (!rpcSucceeded || !finalActionId) {
        try {
          const { data: insertedAction } = await db
            .from('moderation_actions')
            .insert({
              moderator_id: admin.id,
              target_type: normalizedType || queueRow.content_type || 'post',
              target_id: queueRow.content_id || queueId,
              target_author_id: targetAuthorId,
              action: cleanAction === 'approve' ? 'approve_content' : cleanAction === 'reject' ? 'remove_content' : 'escalate',
              reason: cleanReason,
              created_at: nowIso,
            })
            .select('id')
            .maybeSingle();
          if (insertedAction?.id) {
            finalActionId = String(insertedAction.id);
            await db
              .from('content_moderation_queue')
              .update({ action_id: finalActionId })
              .eq('id', effectiveQueueId);
          }
        } catch {}
      }

      if (targetAuthorId && (cleanAction === 'approve' || cleanAction === 'reject')) {
        try {
          const isReel = normalizedType === 'reel';
          await db.from('notifications').insert({
            user_id: targetAuthorId,
            actor_id: admin.id,
            title:
              cleanAction === 'approve'
                ? isReel
                  ? 'Reel Aprovado na Moderação'
                  : 'Conteúdo Aprovado'
                : isReel
                  ? 'Reel Rejeitado pela Moderação'
                  : 'Conteúdo Removido pela Moderação',
            body:
              cleanAction === 'approve'
                ? isReel
                  ? 'O teu Reel foi aprovado e já está visível para toda a comunidade KONECTA.'
                  : 'O teu conteúdo foi aprovado pela equipa de moderação.'
                : `Decisão da moderação: ${cleanReason}`,
            notification_type: 'moderation_decision',
            target_type: normalizedType || 'reel',
            target_id: queueRow.content_id || queueId,
            created_at: nowIso,
          });
        } catch {}
      }

      if (normalizedType === 'reel') {
        deps.onReelsMutated?.();
      } else if (normalizedType === 'post' || normalizedType === 'video') {
        deps.onPostsMutated?.();
      }

      return res.json({
        success: true,
        queueId: effectiveQueueId,
        action: cleanAction,
        queueStatus: updatedQueueRow.status,
        contentStatus: nextContentStatus,
        actionId: finalActionId,
        rpcWarning,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao aplicar decisão de moderação.' });
    }
  });

  app.post('/api/admin/reports/:id/resolve', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const { id } = req.params;
      const { decision, justification } = req.body || {};
      const cleanReason = String(justification || '').trim();
      if (cleanReason.length < 3) {
        return res.status(400).json({ error: 'Justificação administrativa obrigatória (mín. 3 caracteres).' });
      }

      const validDecisions = new Set(['approve_content', 'remove_content', 'dismiss_report', 'suspend_user', 'warn_user']);
      if (!validDecisions.has(decision)) {
        return res.status(400).json({ error: 'Decisão inválida.' });
      }

      const { data: reportRow, error: repErr } = await db
        .from('reports')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (repErr || !reportRow) return res.status(404).json({ error: 'Denúncia não encontrada.' });

      const nowIso = new Date().toISOString();
      const reportStatus = decision === 'dismiss_report' ? 'dismissed' : 'resolved';
      await db
        .from('reports')
        .update({
          status: reportStatus,
          resolution_note: cleanReason,
          resolved_by: admin.id,
          resolved_at: nowIso,
        })
        .eq('id', id);

      // Find linked moderation queue item if exists and apply moderation_decide when applicable
      const { data: queueRow } = await db
        .from('content_moderation_queue')
        .select('id')
        .eq('report_id', id)
        .maybeSingle();

      if (queueRow?.id) {
        const queueDecision =
          decision === 'remove_content'
            ? 'reject'
            : decision === 'approve_content' || decision === 'dismiss_report'
              ? 'approve'
              : 'escalate';
        try {
          await db.rpc('moderation_decide', {
            p_queue_id: queueRow.id,
            p_decision: queueDecision,
            p_reason: cleanReason,
          });
        } catch {
          await db
            .from('content_moderation_queue')
            .update({
              status: queueDecision === 'reject' ? 'rejected' : queueDecision === 'escalate' ? 'escalated' : 'approved',
              decision_reason: cleanReason,
              assigned_to: admin.id,
              reviewed_at: nowIso,
            })
            .eq('id', queueRow.id);
        }
      }

      // Resolve target author if we need to remove content, warn, or suspend
      let targetAuthorId: string | null =
        reportRow.target_type === 'user' || reportRow.target_type === 'profile'
          ? reportRow.target_id
          : null;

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
        const { data: targetItem } = await db
          .from(contentTable)
          .select('id, author_id')
          .eq('id', reportRow.target_id)
          .maybeSingle();
        if (targetItem?.author_id) targetAuthorId = targetItem.author_id;

        if (decision === 'remove_content') {
          await db
            .from(contentTable)
            .update({ status: 'removed', updated_at: nowIso })
            .eq('id', reportRow.target_id);
        } else if (decision === 'approve_content') {
          await db
            .from(contentTable)
            .update({ status: 'published', updated_at: nowIso })
            .eq('id', reportRow.target_id);
        }
        if (contentTable === 'reels') {
          deps.onReelsMutated?.();
        } else if (contentTable === 'posts') {
          deps.onPostsMutated?.();
        }
      }

      if (decision === 'suspend_user' && targetAuthorId && targetAuthorId !== admin.id) {
        await db
          .from('profiles')
          .update({
            account_status: 'suspended',
            suspension_reason: cleanReason,
            updated_at: nowIso,
          })
          .eq('user_id', targetAuthorId);
      }

      if (decision === 'warn_user' && targetAuthorId) {
        await db.from('user_warnings').insert({
          user_id: targetAuthorId,
          issued_by: admin.id,
          reason: cleanReason,
          severity: 'warning',
          related_report_id: id,
          created_at: nowIso,
        });
      }

      // Always persist audit log in moderation_actions
      await db.from('moderation_actions').insert({
        moderator_id: admin.id,
        target_type: reportRow.target_type || 'report',
        target_id: reportRow.target_id || id,
        action: decision,
        reason: cleanReason,
        created_at: nowIso,
      });

      if (targetAuthorId && (decision === 'remove_content' || decision === 'warn_user' || decision === 'suspend_user')) {
        try {
          await db.from('notifications').insert({
            user_id: targetAuthorId,
            actor_id: admin.id,
            title:
              decision === 'remove_content'
                ? 'Conteúdo Removido pela Moderação'
                : decision === 'suspend_user'
                  ? 'Conta Suspensa pela Moderação'
                  : 'Advertência da Moderação',
            body: cleanReason,
            notification_type: 'moderation_decision',
            target_type: 'moderation_action',
            target_id: reportRow.target_id,
            created_at: nowIso,
          });
        } catch {}
      }

      return res.json({ success: true, reportStatus, decision });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao resolver denúncia.' });
    }
  });

  app.post('/api/admin/comment-reports/:id/resolve', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const { id } = req.params;
      const { decision, justification } = req.body || {};
      const cleanReason = String(justification || '').trim();
      if (cleanReason.length < 3) {
        return res.status(400).json({ error: 'Justificação administrativa obrigatória (mín. 3 caracteres).' });
      }

      const { data: crRow, error: crErr } = await db
        .from('comment_reports')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (crErr || !crRow) return res.status(404).json({ error: 'Denúncia de comentário não encontrada.' });

      const nowIso = new Date().toISOString();
      const nextStatus = decision === 'dismiss_report' ? 'dismissed' : 'resolved';
      await db
        .from('comment_reports')
        .update({ status: nextStatus, updated_at: nowIso })
        .eq('id', id);

      let commentAuthorId: string | null = null;
      if (crRow.comment_id) {
        const { data: cRow } = await db
          .from('post_comments')
          .select('id, author_id')
          .eq('id', crRow.comment_id)
          .maybeSingle();
        commentAuthorId = cRow?.author_id || null;

        if (decision === 'remove_content') {
          await db
            .from('post_comments')
            .update({ status: 'removed', updated_at: nowIso })
            .eq('id', crRow.comment_id);
        } else if (decision === 'approve_content') {
          await db
            .from('post_comments')
            .update({ status: 'published', updated_at: nowIso })
            .eq('id', crRow.comment_id);
        }
      }

      if (decision === 'warn_user' && commentAuthorId) {
        await db.from('user_warnings').insert({
          user_id: commentAuthorId,
          issued_by: admin.id,
          reason: cleanReason,
          severity: 'warning',
          created_at: nowIso,
        });
      }

      await db.from('moderation_actions').insert({
        moderator_id: admin.id,
        target_type: 'comment',
        target_id: crRow.comment_id || id,
        action: decision,
        reason: cleanReason,
        created_at: nowIso,
      });

      return res.json({ success: true, status: nextStatus, decision });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao resolver denúncia de comentário.' });
    }
  });

  // ---------------------------------------------------------------------------
  // E. ADMIN MESSAGING & READ RECEIPTS
  // ---------------------------------------------------------------------------
  app.get('/api/admin/messages', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const { data: messages, error } = await db
        .from('admin_messages')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(60);

      if (error) {
        if (error.code === 'PGRST205') return res.json({ success: true, messages: [] });
        return res.status(500).json({ error: error.message });
      }

      const msgIds = (messages || []).map((m: any) => m.id).filter(Boolean);
      const statsMap: Record<string, { total: number; read: number }> = {};
      if (msgIds.length > 0) {
        const { data: recRows } = await db
          .from('admin_message_recipients')
          .select('message_id, read_at')
          .in('message_id', msgIds);
        for (const r of recRows || []) {
          if (!statsMap[r.message_id]) statsMap[r.message_id] = { total: 0, read: 0 };
          statsMap[r.message_id].total += 1;
          if (r.read_at) statsMap[r.message_id].read += 1;
        }
      }

      return res.json({
        success: true,
        messages: (messages || []).map((m: any) => ({
          ...m,
          delivered_count: statsMap[m.id]?.total ?? m.recipient_count ?? 0,
          read_count: statsMap[m.id]?.read ?? 0,
        })),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao carregar mensagens administrativas.' });
    }
  });

  app.get('/api/admin/messages/:id/recipients', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const { id } = req.params;
      const { data: recipients, error } = await db
        .from('admin_message_recipients')
        .select('*')
        .eq('message_id', id)
        .order('read_at', { ascending: false, nullsFirst: false })
        .limit(300);

      if (error) return res.status(500).json({ error: error.message });

      const userIds = Array.from(new Set((recipients || []).map((r: any) => r.recipient_id).filter(Boolean)));
      const profMap: Record<string, any> = {};
      if (userIds.length > 0) {
        const { data: profs } = await db
          .from('profiles')
          .select('user_id, display_name, username, avatar_url')
          .in('user_id', userIds);
        for (const p of profs || []) profMap[p.user_id] = p;
      }

      return res.json({
        success: true,
        recipients: (recipients || []).map((r: any) => ({
          ...r,
          profile: profMap[r.recipient_id] || null,
        })),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao carregar destinatários.' });
    }
  });

  app.post('/api/admin/messages', async (req, res) => {
    try {
      const admin = await verifyAdminCaller(req);
      if (!admin) return res.status(403).json({ error: 'Acesso restrito a administradores.' });

      const db = getDbForReq(req);
      const {
        title,
        body,
        messageType = 'official_notice',
        targetScope = 'all',
        recipientIds = [],
        groupFilter = {},
        actionUrl = null,
        sendPush = false,
      } = req.body || {};

      const cleanTitle = String(title || '').trim().slice(0, 140);
      const cleanBody = String(body || '').trim().slice(0, 2000);
      if (!cleanTitle || !cleanBody) {
        return res.status(400).json({ error: 'Título e mensagem são obrigatórios.' });
      }

      // First try the dedicated Edge Function `admin-send-message` when called with user token
      const authHeader = req.headers.authorization || '';
      const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://rrczdshxyuamtomuswmv.supabase.co';
      if (authHeader && !process.env.VITEST && process.env.NODE_ENV !== 'test') {
        try {
          const edgeResp = await fetch(`${supabaseUrl}/functions/v1/admin-send-message`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: authHeader,
            },
            body: JSON.stringify({
              title: cleanTitle,
              body: cleanBody,
              messageType,
              targetScope,
              recipientIds,
              groupFilter,
              actionUrl,
              sendPush,
            }),
          });
          if (edgeResp.ok) {
            const edgeJson = await edgeResp.json();
            if (edgeJson?.success) return res.json(edgeJson);
          }
        } catch {
          // Fall back to direct server-side persistence below
        }
      }

      // Direct Supabase fallback
      let targetUserIds: string[] = [];
      if (targetScope === 'individual') {
        targetUserIds = Array.from(
          new Set((Array.isArray(recipientIds) ? recipientIds : []).map((id: any) => String(id || '').trim()).filter(Boolean))
        );
      } else if (targetScope === 'group') {
        const segment = String(groupFilter?.segment || 'all');
        if (segment === 'organizations') {
          const { data: orgs } = await db.from('organizations').select('owner_id');
          targetUserIds = Array.from(new Set((orgs || []).map((o: any) => o.owner_id).filter(Boolean)));
        } else {
          let q = db.from('profiles').select('user_id');
          if (segment === 'verified') q = q.eq('is_verified', true);
          if (segment === 'unverified') q = q.eq('is_verified', false);
          if (groupFilter?.province) q = q.eq('province', String(groupFilter.province));
          const { data: profs } = await q;
          targetUserIds = Array.from(new Set((profs || []).map((p: any) => p.user_id).filter(Boolean)));
        }
      } else {
        const { data: profs } = await db.from('profiles').select('user_id');
        targetUserIds = Array.from(new Set((profs || []).map((p: any) => p.user_id).filter(Boolean)));
      }

      if (targetUserIds.length === 0) {
        return res.status(400).json({ error: 'Nenhum destinatário encontrado.' });
      }

      const nowIso = new Date().toISOString();
      const { data: insertedMsg, error: msgErr } = await db
        .from('admin_messages')
        .insert({
          id: crypto.randomUUID(),
          sender_id: admin.id,
          title: cleanTitle,
          body: cleanBody,
          message_type: messageType,
          target_scope: targetScope,
          target_filter: targetScope === 'group' ? groupFilter : {},
          action_url: actionUrl || null,
          send_push: Boolean(sendPush),
          recipient_count: targetUserIds.length,
          created_at: nowIso,
        })
        .select('*')
        .single();

      if (msgErr || !insertedMsg) {
        return res.status(500).json({ error: msgErr?.message || 'Erro ao gravar mensagem administrativa.' });
      }

      const notifType =
        messageType === 'platform_update'
          ? 'platform_update'
          : messageType === 'official_notice'
            ? 'official_notice'
            : 'admin_message';

      const notifMap = new Map<string, string>();
      const batchSize = 50;
      for (let i = 0; i < targetUserIds.length; i += batchSize) {
        const chunk = targetUserIds.slice(i, i + batchSize);
        try {
          const { data: chunkNotifs, error: chunkErr } = await db
            .from('notifications')
            .insert(
              chunk.map((uid) => ({
                user_id: uid,
                actor_id: admin.id,
                title: cleanTitle,
                body: cleanBody,
                notification_type: notifType,
                target_type: 'admin_message',
                target_id: insertedMsg.id,
                created_at: nowIso,
              }))
            )
            .select('id, user_id');

          if (!chunkErr && Array.isArray(chunkNotifs)) {
            for (const n of chunkNotifs) {
              if (n?.user_id && n?.id) notifMap.set(n.user_id, n.id);
            }
          }
        } catch (err) {
          console.warn('[AdminMessage] Erro ao inserir lote de notificações:', err);
        }
      }

      for (let i = 0; i < targetUserIds.length; i += batchSize) {
        const chunk = targetUserIds.slice(i, i + batchSize);
        try {
          await db.from('admin_message_recipients').insert(
            chunk.map((uid) => ({
              message_id: insertedMsg.id,
              recipient_id: uid,
              notification_id: notifMap.get(uid) || null,
              delivered_at: nowIso,
              created_at: nowIso,
            }))
          );
        } catch (err) {
          console.warn('[AdminMessage] Erro ao inserir lote de destinatários:', err);
        }
      }

      // Push dispatch via service role if configured
      let pushDispatched = 0;
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
      if (sendPush && serviceKey) {
        const { data: devices } = await supabase
          .from('push_devices')
          .select('user_id')
          .in('user_id', targetUserIds)
          .eq('enabled', true);

        const pushUsers = Array.from(new Set((devices || []).map((d: any) => d.user_id).filter(Boolean)));
        await Promise.allSettled(
          pushUsers.map(async (uid) => {
            const resp = await fetch(`${supabaseUrl}/functions/v1/send-push`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${serviceKey}`,
              },
              body: JSON.stringify({
                user_id: uid,
                title: cleanTitle,
                body: cleanBody,
                url: actionUrl || '/notifications',
              }),
            });
            if (resp.ok) pushDispatched += 1;
          })
        );
      }

      return res.json({
        success: true,
        message: insertedMsg,
        recipientCount: targetUserIds.length,
        pushDispatched,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao enviar mensagem administrativa.' });
    }
  });
}
