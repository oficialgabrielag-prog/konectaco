import React, { useEffect, useState, useCallback } from 'react';
import KonectaHighlights, { HighlightPost } from '../components/KonectaHighlights';
import {
  usePinnedFooterItems,
  isPinnedItemActive,
  PinnedFooterItem,
  refreshPinnedItems
} from '../lib/pinnedContent';
import { d1Client } from '../lib/d1Client';
import { supabase } from '../lib/supabaseClient';
import { resolvePublicMediaUrl } from '../lib/mediaStorage';
import { useUI } from '../context/UIContext';
import {
  subscribeCommentRecorded,
  subscribeShareRecorded
} from '../lib/engagement';
import { Idea } from '../types';

interface HighlightsProps {
  user: any;
  onOpenAuth: () => void;
  onOpenFullscreenPost?: (post: any) => void;
  onSelectPost?: (idea: Idea) => void;
  onSelectCommunity?: (communityId: string, slug?: string) => void;
  onNavigateTab?: (tab: string) => void;
  onOpenLikes?: (post: HighlightPost) => void;
}

function parseRouteTarget(item: PinnedFooterItem): { targetType: string; targetId: string | null } {
  const rawType = String(item.content_type || '').trim().toLowerCase();
  const route = String(item.route || item.link_url || '').trim();

  if (item.content_id) {
    return {
      targetType: rawType || 'post',
      targetId: String(item.content_id)
    };
  }

  const match = route.match(/^\/(p|i|c|l|u|op|v|organizations)\/([^/?#]+)/i);
  if (match) {
    const prefix = match[1].toLowerCase();
    const id = decodeURIComponent(match[2]);
    const prefixMap: Record<string, string> = {
      p: 'post',
      i: 'idea',
      c: 'community',
      l: 'book',
      u: 'user',
      op: 'organization_post',
      v: 'video',
      organizations: 'organization'
    };
    return {
      targetType: rawType || prefixMap[prefix] || 'post',
      targetId: id
    };
  }

  return {
    targetType: rawType || 'platform',
    targetId: null
  };
}

function resolveHighlightCategory(params: {
  rawType: string;
  hasCommunity?: boolean;
  videoUrl?: string | null;
  imageUrl?: string | null;
}): string {
  const { rawType, hasCommunity, videoUrl, imageUrl } = params;
  const normalized = rawType.toLowerCase();

  if (normalized === 'event' || normalized === 'eventos') return 'Eventos';
  if (normalized === 'video' || normalized === 'vídeos' || videoUrl) {
    return 'Vídeos';
  }
  if (normalized === 'community' || normalized === 'comunidades' || hasCommunity) {
    return 'Comunidades';
  }
  if (normalized === 'photo' || normalized === 'image' || normalized === 'fotos' || imageUrl) {
    return 'Fotos';
  }
  return rawType || 'Todos';
}

export const Highlights: React.FC<HighlightsProps> = ({
  user,
  onOpenAuth,
  onOpenFullscreenPost,
  onSelectPost,
  onSelectCommunity,
  onNavigateTab,
  onOpenLikes
}) => {
  const pinnedItems = usePinnedFooterItems();
  const { openShareSheet, showToast } = useUI();

  const [highlightPosts, setHighlightPosts] = useState<HighlightPost[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [adoredOverrides, setAdoredOverrides] = useState<Record<string, { isAdored: boolean; count: number }>>({});

  useEffect(() => {
    void refreshPinnedItems(true);
  }, []);

  const hydratePinnedHighlights = useCallback(async () => {
    const activePins = pinnedItems.filter(
      (item) =>
        isPinnedItemActive(item) &&
        item.content_type !== 'reel' &&
        !String(item.route || item.link_url || '').startsWith('/r/')
    );

    if (activePins.length === 0) {
      setHighlightPosts([]);
      setLoading(false);
      return;
    }

    setLoading((prev) => (highlightPosts.length === 0 ? true : prev));

    try {
      const [postsRes, communitiesRes, eventsRes] = await Promise.all([
        d1Client.posts.list(60).catch(() => ({ data: [] })),
        d1Client.communities.list().catch(() => ({ data: [] })),
        d1Client.events?.list ? d1Client.events.list().catch(() => ({ data: [] })) : Promise.resolve({ data: [] })
      ]);

      const postsList: any[] = Array.isArray(postsRes?.data)
        ? postsRes.data
        : Array.isArray(postsRes?.data?.data)
          ? postsRes.data.data
          : [];
      const communitiesList: any[] = Array.isArray(communitiesRes?.data)
        ? communitiesRes.data
        : Array.isArray(communitiesRes?.data?.data)
          ? communitiesRes.data.data
          : [];
      const eventsList: any[] = Array.isArray(eventsRes?.data)
        ? eventsRes.data
        : Array.isArray(eventsRes?.data?.data)
          ? eventsRes.data.data
          : [];

      const postsById = new Map<string, any>();
      postsList.forEach((p) => {
        if (p?.id) postsById.set(String(p.id), p);
      });

      const communitiesById = new Map<string, any>();
      communitiesList.forEach((c) => {
        if (c?.id) communitiesById.set(String(c.id), c);
        if (c?.slug) communitiesById.set(String(c.slug), c);
      });

      const eventsById = new Map<string, any>();
      eventsList.forEach((ev) => {
        if (ev?.id) eventsById.set(String(ev.id), ev);
      });

      const hydrated = await Promise.all(
        activePins.map(async (pin): Promise<HighlightPost> => {
          const { targetType, targetId } = parseRouteTarget(pin);
          let matchedPost = targetId ? postsById.get(targetId) : null;
          let matchedIdea: any = null;
          let matchedOrgPost: any = null;
          let matchedVideo: any = null;
          let matchedOrg: any = null;
          let matchedBook: any = null;
          let matchedCommunity = targetId && targetType === 'community' ? communitiesById.get(targetId) : null;
          let matchedEvent = targetId && targetType === 'event' ? eventsById.get(targetId) : null;

          if (!matchedPost && targetId && (targetType === 'post' || !targetType)) {
            try {
              const singlePostRes = await d1Client.posts.getById(targetId);
              if (singlePostRes?.data) matchedPost = singlePostRes.data;
            } catch {
              // ignore fetch failure
            }
          }

          if (!matchedPost && targetId && targetType === 'idea') {
            try {
              const singleIdeaRes = await d1Client.ideas.getById(targetId);
              if (singleIdeaRes?.data) matchedIdea = singleIdeaRes.data;
            } catch {
              // ignore fetch failure
            }
          }

          if (targetId && targetType === 'organization_post') {
            try {
              const orgPostRes = await d1Client.organizations.getPostById(targetId);
              if (orgPostRes?.data) matchedOrgPost = orgPostRes.data;
            } catch {
              // ignore fetch failure
            }
          }

          if (targetId && targetType === 'video') {
            try {
              const { data: vRow } = await supabase
                .from('videos')
                .select(`
                  id, post_id, author_id, video_url, thumbnail_url, duration_ms, music_track_id, music_volume, view_count, created_at,
                  posts!videos_post_id_fkey(id, body, post_reactions(user_id), post_comments(id, status)),
                  music_tracks!videos_music_track_id_fkey(id, title, artist, audio_url, duration_ms)
                `)
                .eq('id', targetId)
                .maybeSingle();

              if (vRow) {
                let authorProfile: any = null;
                if (vRow.author_id) {
                  const { data: prof } = await supabase
                    .from('profiles')
                    .select('*')
                    .or(`user_id.eq.${vRow.author_id},id.eq.${vRow.author_id}`)
                    .limit(1)
                    .maybeSingle();
                  authorProfile = prof || null;
                }
                const vPost = Array.isArray(vRow.posts) ? vRow.posts[0] : vRow.posts;
                const vTrack = Array.isArray(vRow.music_tracks) ? vRow.music_tracks[0] : vRow.music_tracks;
                const vShareMap = vRow.post_id
                  ? await d1Client.shares.getCounts('post', [vRow.post_id]).catch(() => ({}))
                  : {};
                const vReactions: any[] = Array.isArray(vPost?.post_reactions) ? vPost.post_reactions : [];
                const vComments: any[] = Array.isArray(vPost?.post_comments)
                  ? vPost.post_comments.filter((c: any) => c.status !== 'removed')
                  : [];

                matchedVideo = {
                  ...vRow,
                  video_url: resolvePublicMediaUrl(vRow.video_url) || vRow.video_url,
                  thumbnail_url: resolvePublicMediaUrl(vRow.thumbnail_url) || null,
                  body: vPost?.body || '',
                  caption: vPost?.body || '',
                  music_track: vTrack || null,
                  profiles: authorProfile,
                  likes_count: vReactions.length,
                  comments_count: vComments.length,
                  shares_count: vRow.post_id ? Number((vShareMap as any)[vRow.post_id] || 0) : 0,
                  is_liked: Boolean(user?.id && vReactions.some((r) => r?.user_id === user.id)),
                  post_reactions: vReactions,
                };
              }
            } catch {
              // ignore fetch failure
            }
          }

          if (targetId && targetType === 'organization') {
            try {
              const orgRes = await d1Client.organizations.getBySlug(targetId);
              if (orgRes?.data) matchedOrg = orgRes.data;
            } catch {}
          }

          if (targetId && targetType === 'book') {
            try {
              const bookRes = await d1Client.digitalLibrary.getBookById(targetId);
              if (bookRes?.data) matchedBook = bookRes.data;
            } catch {}
          }

          const rawRecord =
            matchedVideo ||
            matchedPost ||
            matchedIdea ||
            matchedOrgPost ||
            matchedOrg ||
            matchedBook ||
            matchedEvent ||
            matchedCommunity ||
            null;
          const postReactions: any[] = Array.isArray(matchedVideo?.post_reactions)
            ? matchedVideo.post_reactions
            : Array.isArray(matchedPost?.post_reactions)
              ? matchedPost.post_reactions
              : [];
          const userReactionPresent = Boolean(
            matchedVideo?.is_liked ||
              matchedPost?.is_liked ||
              (user?.id && postReactions.some((r) => r?.user_id === user.id))
          );

          const imageUrl =
            resolvePublicMediaUrl(pin.image_url || pin.thumbnail_url) ||
            matchedVideo?.thumbnail_url ||
            matchedPost?.image_url ||
            matchedIdea?.image_url ||
            matchedOrgPost?.image_url ||
            matchedOrg?.cover_url ||
            matchedOrg?.logo_url ||
            matchedBook?.cover_url ||
            matchedEvent?.banner_url ||
            matchedEvent?.image_url ||
            matchedCommunity?.cover_url ||
            matchedCommunity?.avatar_url ||
            null;

          const videoUrl =
            resolvePublicMediaUrl(pin.video_url) ||
            matchedVideo?.video_url ||
            matchedPost?.video_url ||
            matchedIdea?.video_url ||
            matchedOrgPost?.video_url ||
            null;

          const musicTrack = pin.music_track || matchedVideo?.music_track || matchedPost?.music_track || null;
          const audioUrl = pin.audio_url || musicTrack?.audio_url || matchedPost?.audio_url || null;
          const musicTrackId = pin.music_track_id || musicTrack?.id || matchedVideo?.music_track_id || matchedPost?.music_track_id || null;
          const musicStartMs = pin.music_start_ms ?? matchedPost?.music_start_ms ?? 0;
          const musicEndMs = pin.music_end_ms ?? matchedPost?.music_end_ms ?? null;
          const musicVolume = pin.music_volume ?? matchedVideo?.music_volume ?? matchedPost?.music_volume ?? 1;

          const authorProfile = matchedVideo?.profiles || matchedPost?.profiles || matchedIdea?.profiles || matchedBook?.profiles || null;
          const authorName =
            authorProfile?.full_name ||
            authorProfile?.display_name ||
            pin.author_name ||
            matchedOrgPost?.organization?.name ||
            matchedOrg?.name ||
            matchedCommunity?.name ||
            'Konecta';
          const authorAvatar =
            matchedOrgPost?.organization?.logo_url ||
            matchedOrg?.logo_url ||
            authorProfile?.avatar_url ||
            matchedCommunity?.avatar_url ||
            null;

          const text =
            matchedVideo?.caption ||
            matchedPost?.content ||
            matchedPost?.body ||
            matchedIdea?.description ||
            matchedOrgPost?.body ||
            matchedOrgPost?.content ||
            matchedOrg?.mission ||
            matchedOrg?.description ||
            matchedBook?.synopsis ||
            matchedBook?.description ||
            matchedEvent?.description ||
            matchedCommunity?.description ||
            pin.summary ||
            '';

          const title =
            matchedIdea?.title ||
            matchedOrgPost?.title ||
            matchedOrg?.name ||
            matchedBook?.title ||
            matchedEvent?.title ||
            matchedCommunity?.name ||
            pin.title ||
            '';

          const baseAdoroCount = Number(
            matchedVideo?.likes_count ??
              matchedPost?.likes_count ??
              matchedIdea?.votes_count ??
              postReactions.length ??
              0
          );

          const baseCommentCount = Number(
            matchedVideo?.comments_count ??
              matchedPost?.comments_count ??
              matchedIdea?.comments_count ??
              0
          );

          const baseShareCount = Number(
            matchedVideo?.shares_count ??
              matchedPost?.shares_count ??
              matchedIdea?.shares_count ??
              0
          );

          const category = resolveHighlightCategory({
            rawType: targetType,
            hasCommunity: Boolean(matchedPost?.community_id || targetType === 'community'),
            videoUrl,
            imageUrl
          });

          const cardId = String(targetId || pin.id);
          const override = adoredOverrides[cardId];

          return {
            id: cardId,
            pin_id: pin.id,
            is_pinned: true,
            content_type: category,
            raw_content_type: targetType,
            target_id: targetId,
            route: pin.route || pin.link_url || null,
            tag: pin.tag || 'Fixado pela moderação',
            title,
            text,
            author_name: authorName,
            author_avatar: authorAvatar,
            created_at: matchedPost?.created_at || matchedIdea?.created_at || matchedOrgPost?.created_at || pin.created_at || pin.updated_at,
            image_url: imageUrl,
            video_url: videoUrl,
            music_track_id: musicTrackId,
            music_track: musicTrack,
            audio_url: audioUrl,
            music_start_ms: musicStartMs,
            music_end_ms: musicEndMs,
            music_volume: musicVolume,
            community_id: matchedPost?.community_id || matchedCommunity?.id || null,
            adoro_count: override ? override.count : baseAdoroCount,
            comment_count: baseCommentCount,
            share_count: baseShareCount,
            is_adored: override ? override.isAdored : userReactionPresent,
            _rawRecord: rawRecord,
            _rawPin: pin
          };
        })
      );

      setHighlightPosts(hydrated);
    } finally {
      setLoading(false);
    }
  }, [pinnedItems, user?.id]);

  useEffect(() => {
    void hydratePinnedHighlights();
  }, [hydratePinnedHighlights]);

  useEffect(() => {
    const unsubShare = subscribeShareRecorded(({ targetId, delta }) => {
      setHighlightPosts((prev) =>
        prev.map((item) =>
          item.id === targetId || item.target_id === targetId
            ? { ...item, share_count: Math.max(0, Number(item.share_count || 0) + delta) }
            : item
        )
      );
    });

    const unsubComment = subscribeCommentRecorded(({ targetId, totalCount, delta }) => {
      setHighlightPosts((prev) =>
        prev.map((item) => {
          if (item.id !== targetId && item.target_id !== targetId) return item;
          const nextCount =
            typeof totalCount === 'number'
              ? totalCount
              : Math.max(0, Number(item.comment_count || 0) + delta);
          return { ...item, comment_count: nextCount };
        })
      );
    });

    return () => {
      unsubShare();
      unsubComment();
    };
  }, []);

  const handleOpenPost = async (post: HighlightPost) => {
    const targetType = String(post.raw_content_type || '').toLowerCase();
    const targetId = post.target_id ? String(post.target_id) : null;

    if (post._rawRecord && (targetType === 'post' || targetType === 'idea' || !targetType)) {
      if (onOpenFullscreenPost) {
        onOpenFullscreenPost(post._rawRecord);
        return;
      }
      if (targetType === 'idea' && onSelectPost) {
        onSelectPost(post._rawRecord);
        return;
      }
    }

    if (targetId && targetType === 'community' && onSelectCommunity) {
      onSelectCommunity(targetId, post._rawRecord?.slug);
      return;
    }

    if (targetId && (targetType === 'post' || targetType === 'idea')) {
      try {
        const res =
          targetType === 'idea'
            ? await d1Client.ideas.getById(targetId)
            : await d1Client.posts.getById(targetId);
        if (res?.data) {
          if (onOpenFullscreenPost) {
            onOpenFullscreenPost(res.data);
            return;
          }
          if (onSelectPost) {
            onSelectPost(res.data);
            return;
          }
        }
      } catch {
        // Fallback to route navigation below
      }
    }

    if (targetId && targetType === 'video') {
      window.history.pushState({}, '', `/v/${encodeURIComponent(targetId)}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (targetType === 'event' && onNavigateTab) {
      onNavigateTab('events');
      return;
    }

    if (targetType === 'book' && onNavigateTab) {
      onNavigateTab('library');
      return;
    }

    if (targetId && targetType === 'organization') {
      const orgSlug = post._rawRecord?.slug || targetId;
      window.history.pushState({}, '', `/organizations/${encodeURIComponent(orgSlug)}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (post.route) {
      if (String(post.route).startsWith('/')) {
        window.history.pushState({}, '', post.route);
        window.dispatchEvent(new PopStateEvent('popstate'));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        window.open(post.route, '_blank', 'noopener,noreferrer');
      }
      return;
    }

    if (targetType === 'organization_post') {
      if (post._rawRecord?.organization?.slug) {
        window.history.pushState({}, '', `/organizations/${encodeURIComponent(post._rawRecord.organization.slug)}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (onOpenFullscreenPost) {
        onOpenFullscreenPost({
          id: post.id,
          body: post.text || post.title || '',
          content: post.text || post.title || '',
          image_url: post.image_url,
          video_url: post.video_url,
          audio_url: post.audio_url,
          music_track: post.music_track,
          music_track_id: post.music_track_id,
          music_start_ms: post.music_start_ms,
          music_end_ms: post.music_end_ms,
          music_volume: post.music_volume,
          created_at: post.created_at || new Date().toISOString(),
          profiles: {
            id: post._rawRecord?.organization_id || 'org-highlight',
            full_name: post.author_name || 'Organização',
            avatar_url: post.author_avatar || null
          }
        });
        return;
      }
    }

    if (onOpenFullscreenPost) {
      onOpenFullscreenPost({
        id: post.id,
        body: post.text || post.title || '',
        content: post.text || post.title || '',
        image_url: post.image_url,
        video_url: post.video_url,
        audio_url: post.audio_url,
        music_track: post.music_track,
        music_track_id: post.music_track_id,
        music_start_ms: post.music_start_ms,
        music_end_ms: post.music_end_ms,
        music_volume: post.music_volume,
        likes_count: post.adoro_count || 0,
        comments_count: post.comment_count || 0,
        shares_count: post.share_count || 0,
        is_liked: Boolean(post.is_adored),
        created_at: post.created_at || new Date().toISOString(),
        profiles: {
          id: 'konecta-highlights',
          full_name: post.author_name || 'Konecta',
          avatar_url: post.author_avatar || null
        }
      });
    }
  };

  const handleAdore = async (post: HighlightPost) => {
    if (!user) {
      onOpenAuth();
      return;
    }

    const currentlyAdored = Boolean(post.is_adored);
    const nextAdored = !currentlyAdored;
    const nextCount = Math.max(0, Number(post.adoro_count || 0) + (nextAdored ? 1 : -1));

    setAdoredOverrides((prev) => ({
      ...prev,
      [post.id]: { isAdored: nextAdored, count: nextCount }
    }));

    setHighlightPosts((prev) =>
      prev.map((item) =>
        item.id === post.id
          ? { ...item, is_adored: nextAdored, adoro_count: nextCount }
          : item
      )
    );

    const targetType = String(post.raw_content_type || '').toLowerCase();
    const targetId = post.target_id ? String(post.target_id) : null;

    if (!targetId) return;

    try {
      if (targetType === 'idea') {
        await d1Client.ideas.toggleVote(targetId, currentlyAdored);
      } else if (targetType === 'video') {
        const backingPostId = post._rawRecord?.post_id ? String(post._rawRecord.post_id) : targetId;
        await d1Client.posts.toggleLike(backingPostId, currentlyAdored);
      } else if (targetType === 'post' || targetType === 'photo' || targetType === 'image') {
        await d1Client.posts.toggleLike(targetId, currentlyAdored);
      }
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível registar o adoro.', 'error');
    }
  };

  const handleShare = (post: HighlightPost) => {
    const targetType = String(post.raw_content_type || 'post');
    const targetId = String(post.target_id || post.id);

    openShareSheet({
      targetId,
      targetType,
      title: post.title || post.text || 'Destaque KONECTA',
      authorName: post.author_name || 'Konecta',
      thumbnail: post.image_url || undefined,
      videoUrl: post.video_url || undefined,
      allowShares: true
    });
  };

  return (
    <KonectaHighlights
      posts={highlightPosts}
      loading={loading}
      currentUserId={user?.id}
      onAdore={handleAdore}
      onComment={handleOpenPost}
      onShare={handleShare}
      onOpenPost={handleOpenPost}
      onOpenLikes={onOpenLikes}
    />
  );
};
