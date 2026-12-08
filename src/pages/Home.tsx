import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Idea, Challenge, Post, CommentItem, MusicTrack, Story } from '../types';
import { d1Client } from '../lib/d1Client';
import { cldAvatar, cldCover, cldImage, cldSrcSet, cldBlurPlaceholder, uploadToCloudinary } from '../lib/cloudinary';
import { KonectaRealtimeService } from '../lib/realtime';
import { PostCardSkeleton } from '../components/Skeletons';
import { useUI } from '../context/UIContext';
import { ContentMenu, PinnedFooterIndicator } from '../components/ContentMenu';
import { useT } from '../context/LanguageContext';
import {
  BookOpen,
  FolderKanban,
  ChevronRight,
  MessageCircle,
  ImagePlus,
  X,
  Lightbulb,
  Users,
  Calendar,
  Heart,
  Share2,
  Globe,
  Plus,
  Compass,
  Building2,
  Trophy,
  Settings,
  Home as HomeIcon,
  Newspaper,
  Music,
  Volume2,
  Star,
  Camera,
  Scissors,
  Send,
  Menu as MenuIcon,
  Video,
  Mail
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { PinchZoomImage } from '../components/PinchZoomImage';
import { KonectaCompanyPlatforms } from '../components/KonectaCompanyPlatforms';
import { FollowButton } from '../components/FollowButton';
import { UserBadge } from '../components/UserBadges';
import { RealBookmarkIcon, RealIdeaBulbIcon, RealHeartEmblemIcon } from '../components/RealisticIcons';
import { ModernPublishProgressModal } from '../components/ModernPublishProgressModal';
import { PostAudioPlayer } from '../components/PostAudioPlayer';
import { MusicTrackPickerModal } from '../components/MusicTrackPickerModal';
import { LinkifiedText, DetectedLinkCards } from '../components/LinkifiedText';
import { useStories } from '../context/StoriesContext';
import { StoryRingAvatar } from '../components/StoryRingAvatar';
import { PostMusicSoundOverlay } from '../components/PostMusicSoundOverlay';
import { ThreadedCommentsList } from '../components/ThreadedCommentsList';
import { usePinnedFooterItems } from '../lib/pinnedContent';
import { resolvePublicMediaUrl } from '../lib/mediaStorage';
import {
  applyCommentCountDelta,
  applyShareCountDelta,
  subscribeCommentRecorded,
  subscribeShareRecorded
} from '../lib/engagement';
import { supabase } from '../lib/supabaseClient';
import { PromotePostButton } from '../components/PromotePostButton';
import { EmailSubscribeForm } from '../components/EmailSubscribeForm';

interface HomeProps {
  setCurrentTab: (tab: string) => void;
  ideas: Idea[];
  challenges: Challenge[];
  user: any;
  onSelectPost: (idea: Idea) => void;
  onSelectUser: (userId: string) => void;
  onSelectCommunity: (communityId: string, slug?: string) => void;
  onSelectProject?: (projectId: string) => void;
  onSelectOrg?: (slug: string) => void;
  onOpenLikes?: (post: Post) => void;
  onVoteIdea: (id: string) => void;
  onRequireAuth: () => void;
  onImageClick: (url: string) => void;
  onOpenFullscreenPost?: (post: any) => void;
  onEditPost?: (post: any) => void;
}

interface FeedSuggestionItem {
  id: string;
  kind: 'book' | 'group' | 'highlight' | 'organization' | 'idea' | 'project' | 'event';
  title: string;
  subtitle: string;
  meta: string;
  badge: string;
  imageUrl: string | null;
  slug?: string;
  route?: string | null;
  audioUrl?: string | null;
  musicTrack?: MusicTrack | null;
  musicStartMs?: number | null;
  musicEndMs?: number | null;
  musicVolume?: number | null;
}

interface StoryItem {
  id: string;
  name: string;
  avatarUrl?: string | null;
  imageUrl?: string | null;
  caption?: string;
  userId?: string;
  province?: string;
  postRef?: Post;
  musicTrack?: MusicTrack | null;
  musicStartMs?: number | null;
  musicEndMs?: number | null;
  musicVolume?: number | null;
  isRealStory?: boolean;
}

export const Home: React.FC<HomeProps> = ({
  setCurrentTab,
  ideas,
  challenges,
  user,
  onSelectPost,
  onSelectUser,
  onSelectCommunity,
  onSelectProject,
  onSelectOrg,
  onOpenLikes,
  onVoteIdea,
  onRequireAuth,
  onImageClick,
  onOpenFullscreenPost,
  onEditPost,
}) => {
  const { t } = useT();
  const [feedType, setFeedType] = useState<'all' | 'ideas' | 'posts' | 'communities'>('all');
  const [posts, setPosts] = useState<Post[]>(() => {
    try {
      const cached = localStorage.getItem('konecta_cached_posts');
      if (!cached) return [];
      const parsed = JSON.parse(cached);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((p: any) => {
        const st = String(p?.status || '').toLowerCase();
        return st !== 'removed' && st !== 'rejected' && st !== 'blocked' && st !== 'review' && st !== 'pending' && st !== 'draft';
      });
    } catch {
      return [];
    }
  });
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [hasMorePosts, setHasMorePosts] = useState(true);
  const postsRef = useRef<Post[]>(posts);
  postsRef.current = posts;
  const [userLikes, setUserLikes] = useState<Record<string, boolean>>({});
  const [userBookmarks, setUserBookmarks] = useState<Record<string, boolean>>({});
  const [followingSet, setFollowingSet] = useState<Set<string>>(new Set());
  const [followBusyMap, setFollowBusyMap] = useState<Record<string, boolean>>({});
  const pinnedFooterItems = usePinnedFooterItems();
  const [rawSuggestedBooks, setRawSuggestedBooks] = useState<FeedSuggestionItem[]>([]);
  const [rawSuggestedGroups, setRawSuggestedGroups] = useState<FeedSuggestionItem[]>([]);
  const [rawSuggestedOrgs, setRawSuggestedOrgs] = useState<FeedSuggestionItem[]>([]);
  const [rawSuggestedProjects, setRawSuggestedProjects] = useState<FeedSuggestionItem[]>([]);
  const [rawSuggestedEvents, setRawSuggestedEvents] = useState<FeedSuggestionItem[]>([]);
  const [suggestedProfiles, setSuggestedProfiles] = useState<any[]>([]);
  const [shuffledSuggestions, setShuffledSuggestions] = useState<FeedSuggestionItem[]>([]);
  const { stories, hasActiveStory, openUserStories, openStoryList, refreshStories } = useStories();

  const { openShareSheet, showToast, setCreateStoryModalOpen } = useUI();

  // Post Comments State
  const [expandedPostComments, setExpandedPostComments] = useState<Record<string, boolean>>({});
  const [postComments, setPostComments] = useState<Record<string, CommentItem[]>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [loadingPostComments, setLoadingPostComments] = useState<Record<string, boolean>>({});
  const [ideaShareDelta, setIdeaShareDelta] = useState<Record<string, number>>({});
  const [ideaCommentCounts, setIdeaCommentCounts] = useState<Record<string, number>>({});

  // Quick Post State
  const [newPostContent, setNewPostContent] = useState('');
  const [newPostImage, setNewPostImage] = useState<File | null>(null);
  const [newPostImagePreview, setNewPostImagePreview] = useState<string | null>(null);
  const [newPostMusic, setNewPostMusic] = useState<MusicTrack | null>(null);
  const [newPostMusicSnippet, setNewPostMusicSnippet] = useState<{ startMs: number; endMs?: number | null }>({ startMs: 0, endMs: null });
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [postSuccess, setPostSuccess] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);

  const savePostsToCache = (updatedPosts: Post[]) => {
    try {
      localStorage.setItem('konecta_cached_posts', JSON.stringify(updatedPosts.slice(0, 60)));
    } catch (e) {
      console.warn('Erro ao guardar posts na cache:', e);
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      const res = await d1Client.posts.delete(postId);
      if (res?.error) throw (typeof res.error === 'string' ? new Error(res.error) : res.error);
      setPosts(prev => {
        const next = prev.filter(p => p.id !== postId);
        savePostsToCache(next);
        return next;
      });
      showToast('Publicação eliminada com sucesso.', 'success');
    } catch (err: any) {
      console.error('Erro ao eliminar publicação:', err);
      showToast(err?.message || 'Não foi possível eliminar a publicação.', 'error');
    }
  };

  const handleReportContent = async (targetId: string, targetType: string) => {
    const reason = window.prompt('Motivo da denúncia (ex: Conteúdo inapropriado, spam, assédio):');
    if (!reason || !reason.trim()) return;
    try {
      const res = await d1Client.reports.create({
        target_id: targetId,
        target_type: targetType,
        reason: reason.trim()
      });
      if (res.error) throw new Error(res.error);
      showToast('Denúncia enviada. Obrigado.', 'success');
    } catch (err: any) {
      console.error('Erro ao submeter denúncia:', err);
      showToast('Erro ao submeter denúncia.', 'error');
    }
  };

  const handleBlockUser = async (targetUserId: string) => {
    if (!confirm('Tens a certeza que pretendes bloquear este utilizador? O seu conteúdo será ocultado.')) return;
    try {
      const res = await d1Client.blocks.blockUser(targetUserId);
      if (res.error) throw new Error(res.error);
      setPosts(prev => prev.filter(p => p.user_id !== targetUserId && (p as any).author_id !== targetUserId));
      showToast('Utilizador bloqueado. O conteúdo foi ocultado.', 'info');
    } catch (err: any) {
      console.error('Erro ao bloquear utilizador:', err);
      showToast('Erro ao bloquear utilizador.', 'error');
    }
  };

  const fetchVerticalSuggestions = async () => {
    try {
      const [booksRes, groupsRes, orgsRes, projectsRes, eventsRes, profilesRes] = await Promise.all([
        d1Client.digitalLibrary.listBooks().catch(() => ({ data: [] })),
        d1Client.communities.list().catch(() => ({ data: [] })),
        d1Client.organizations.list().catch(() => ({ data: [] })),
        d1Client.projects.list().catch(() => ({ data: [] })),
        d1Client.events.list().catch(() => ({ data: [] })),
        d1Client.profiles.list(20).catch(() => ({ data: [] }))
      ]);

      const rawBooks = booksRes?.data?.data || booksRes?.data || [];
      const rawGroups = groupsRes?.data?.data || groupsRes?.data || [];
      const rawOrgs = orgsRes?.data?.data || orgsRes?.data || [];
      const rawProjects = projectsRes?.data?.data || projectsRes?.data || [];
      const rawEvents = eventsRes?.data?.data || eventsRes?.data || [];
      const rawProfiles = profilesRes?.data?.data || profilesRes?.data || [];

      const mappedBooks: FeedSuggestionItem[] = (Array.isArray(rawBooks) ? rawBooks : [])
        .slice(0, 6)
        .map((b: any) => ({
          id: b.id,
          kind: 'book',
          title: b.title || 'Obra Literária',
          subtitle: b.synopsis || b.subtitle || b.description || 'Descobre este livro digital na Biblioteca Konecta.',
          meta: b.profiles?.full_name || b.profiles?.display_name || b.genre || 'Biblioteca Digital',
          badge: 'Livro Sugerido',
          imageUrl: resolvePublicMediaUrl(b.cover_url || b.image_url || null) || null,
        }));

      const mappedGroups: FeedSuggestionItem[] = (Array.isArray(rawGroups) ? rawGroups : [])
        .slice(0, 6)
        .map((g: any) => ({
          id: g.id,
          kind: 'group',
          title: g.name || 'Grupo Konecta',
          subtitle: g.description || 'Participa nas discussões e oportunidades deste grupo.',
          meta: `${g.members_count || 0} ${(g.members_count || 0) === 1 ? 'membro' : 'membros'}${g.category ? ` · ${g.category}` : ''}`,
          badge: 'Grupo Sugerido',
          imageUrl: resolvePublicMediaUrl(g.cover_url || g.avatar_url || null) || null,
          slug: g.slug,
        }));

      const mappedOrgs: FeedSuggestionItem[] = (Array.isArray(rawOrgs) ? rawOrgs : [])
        .slice(0, 6)
        .map((o: any) => ({
          id: o.id,
          kind: 'organization',
          title: o.name || 'Organização Konecta',
          subtitle: o.description || o.mission || 'Acompanha comunicados e oportunidades desta instituição.',
          meta: [o.category, o.province].filter(Boolean).join(' · ') || 'Organização',
          badge: 'Organização Sugerida',
          imageUrl: resolvePublicMediaUrl(o.cover_url || o.logo_url || null) || null,
          slug: o.slug,
        }));

      const mappedProjects: FeedSuggestionItem[] = (Array.isArray(rawProjects) ? rawProjects : [])
        .slice(0, 6)
        .map((pr: any) => ({
          id: pr.id,
          kind: 'project',
          title: pr.title || 'Projeto Konecta',
          subtitle: pr.description || 'Descobre este projeto e colabora com a equipa.',
          meta: [pr.category, pr.province || pr.status].filter(Boolean).join(' · ') || 'Projeto',
          badge: 'Projeto Sugerido',
          imageUrl: resolvePublicMediaUrl(pr.cover_url || pr.image_url || null) || null,
        }));

      const mappedEvents: FeedSuggestionItem[] = (Array.isArray(rawEvents) ? rawEvents : [])
        .slice(0, 6)
        .map((ev: any) => ({
          id: ev.id,
          kind: 'event',
          title: ev.title || 'Evento Konecta',
          subtitle: ev.description || 'Participa nos próximos encontros e formações.',
          meta:
            (ev.event_date || ev.starts_at
              ? new Date(ev.event_date || ev.starts_at).toLocaleDateString('pt-AO')
              : '') + (ev.location || ev.province ? ` · ${ev.location || ev.province}` : '') || 'Agenda de Eventos',
          badge: 'Evento Sugerido',
          imageUrl: resolvePublicMediaUrl(ev.banner_url || ev.image_url || null) || null,
        }));

      setRawSuggestedBooks(mappedBooks);
      setRawSuggestedGroups(mappedGroups);
      setRawSuggestedOrgs(mappedOrgs);
      setRawSuggestedProjects(mappedProjects);
      setRawSuggestedEvents(mappedEvents);
      setSuggestedProfiles(
        (Array.isArray(rawProfiles) ? rawProfiles : []).filter(
          (p: any) => p && (p.user_id || p.id) && (p.user_id || p.id) !== user?.id
        )
      );
    } catch (err) {
      console.warn('Aviso ao carregar sugestões verticais:', err);
    }
  };

  useEffect(() => {
    fetchVerticalSuggestions();

    let showcaseTimer: any = null;
    const scheduleShowcaseUpdate = () => {
      if (showcaseTimer) clearTimeout(showcaseTimer);
      showcaseTimer = setTimeout(() => {
        fetchVerticalSuggestions();
      }, 450);
    };

    const unsubBooks = KonectaRealtimeService.subscribe('author_books', scheduleShowcaseUpdate);
    const unsubCommunities = KonectaRealtimeService.subscribe('communities', scheduleShowcaseUpdate);

    return () => {
      if (showcaseTimer) clearTimeout(showcaseTimer);
      unsubBooks();
      unsubCommunities();
    };
  }, [user?.id]);

  useEffect(() => {
    const highlightSuggestions: FeedSuggestionItem[] = pinnedFooterItems
      .filter((item) => {
        const ct = String(item.content_type || '').toLowerCase();
        const r = String(item.route || item.link_url || '').toLowerCase();
        if (ct === 'reel' || ct === 'video' || Boolean(item.video_url)) return false;
        if (r.startsWith('/r/') || r.startsWith('/v/')) return false;
        return true;
      })
      .slice(0, 6)
      .map((item) => {
        const firstMedia = Array.isArray(item.media_items) ? item.media_items[0] : null;
        const thumb = resolvePublicMediaUrl(
          item.thumbnail_url ||
            item.image_url ||
            (firstMedia && firstMedia.media_type !== 'video' ? firstMedia.url : null)
        );
        return {
          id: item.id,
          kind: 'highlight',
          title: item.title || 'Destaque KONECTA',
          subtitle: item.summary || 'Conteúdo em destaque selecionado pela comunidade.',
          meta: item.tag || 'Destaque',
          badge: 'Destaque',
          imageUrl: thumb || null,
          route: item.route || item.link_url || null,
          audioUrl: item.audio_url || item.music_track?.audio_url || null,
          musicTrack: item.music_track || null,
          musicStartMs: item.music_start_ms ?? 0,
          musicEndMs: item.music_end_ms ?? null,
          musicVolume: item.music_volume ?? 1,
        };
      });

    const ideaSuggestions: FeedSuggestionItem[] = (Array.isArray(ideas) ? ideas : [])
      .slice(0, 6)
      .map((idea) => ({
        id: idea.id,
        kind: 'idea',
        title: idea.title || 'Ideia Inovadora',
        subtitle: idea.description || 'Explora esta ideia partilhada na plataforma.',
        meta: [idea.category, idea.province].filter(Boolean).join(' · ') || 'Ideia',
        badge: 'Ideia Sugerida',
        imageUrl: resolvePublicMediaUrl(idea.image_url || null) || null,
      }));

    // Interleave balanced suggestions (Organizations, Ideas, Projects, Events, Highlights, Groups, Books)
    const buckets: FeedSuggestionItem[][] = [
      rawSuggestedOrgs,
      ideaSuggestions,
      rawSuggestedProjects,
      rawSuggestedEvents,
      highlightSuggestions,
      rawSuggestedGroups,
      rawSuggestedBooks,
    ];
    const interleaved: FeedSuggestionItem[] = [];
    const maxLen = Math.max(...buckets.map((b) => b.length), 0);
    for (let i = 0; i < maxLen; i++) {
      for (const bucket of buckets) {
        if (bucket[i]) interleaved.push(bucket[i]);
      }
    }
    setShuffledSuggestions(interleaved);
  }, [rawSuggestedBooks, rawSuggestedGroups, rawSuggestedOrgs, rawSuggestedProjects, rawSuggestedEvents, ideas, pinnedFooterItems]);

  useEffect(() => {
    fetchCommunityPosts();
    if (user) {
      fetchUserReactions();
    }

    let debounceTimer: any = null;
    let pendingRefresh = false;
    let lastVisibleRefreshAt = Date.now();

    const debouncedFetchFeed = () => {
      if (document.visibilityState !== 'visible') {
        pendingRefresh = true;
        return;
      }
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        pendingRefresh = false;
        lastVisibleRefreshAt = Date.now();
        fetchCommunityPosts(true);
      }, 900);
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState !== 'visible') return;
      const elapsed = Date.now() - lastVisibleRefreshAt;
      if (pendingRefresh || elapsed >= 3000) {
        pendingRefresh = false;
        lastVisibleRefreshAt = Date.now();
        fetchCommunityPosts(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    const unsubPosts = KonectaRealtimeService.subscribe('posts', (payload) => {
      if (payload.eventType === 'DELETE') {
        setPosts(prev => prev.filter(p => p.id !== payload.old.id));
        return;
      }
      debouncedFetchFeed();
    });

    const unsubReactions = KonectaRealtimeService.subscribe('post_reactions', debouncedFetchFeed);
    const unsubComments = KonectaRealtimeService.subscribe('post_comments', debouncedFetchFeed);
    const unsubPostMedia = KonectaRealtimeService.subscribe('post_media', debouncedFetchFeed);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      unsubPosts();
      unsubReactions();
      unsubComments();
      unsubPostMedia();
    };
  }, [user]);

  useEffect(() => {
    const unsubShares = subscribeShareRecorded(({ targetType, targetId, delta }) => {
      if (targetType === 'post') {
        setPosts(prev => {
          const next = applyShareCountDelta(prev, targetId, delta);
          if (next !== prev) savePostsToCache(next);
          return next;
        });
      } else if (targetType === 'idea') {
        setIdeaShareDelta(prev => ({
          ...prev,
          [targetId]: (prev[targetId] || 0) + delta
        }));
      }
    });

    const unsubComments = subscribeCommentRecorded(({ targetType, targetId, totalCount, delta }) => {
      if (targetType === 'post') {
        setPosts(prev => {
          const next = applyCommentCountDelta(prev, targetId, delta, totalCount);
          if (next !== prev) savePostsToCache(next);
          return next;
        });
      } else if (targetType === 'idea') {
        setIdeaCommentCounts(prev => {
          const fallbackCurrent = ideas.find(i => i.id === targetId)?.comments_count || 0;
          const nextCount =
            typeof totalCount === 'number'
              ? Math.max(0, totalCount)
              : Math.max(0, (prev[targetId] ?? fallbackCurrent) + delta);
          return { ...prev, [targetId]: nextCount };
        });
      }
    });

    return () => {
      unsubShares();
      unsubComments();
    };
  }, [ideas]);

  const mergePostsList = (existing: Post[], incoming: Post[], replaceHead = false, hasMore = true) => {
    const map = new Map<string, Post>();
    if (!replaceHead) {
      existing.forEach(p => map.set(p.id, p));
      incoming.forEach(p => map.set(p.id, p));
    } else {
      incoming.forEach(p => map.set(p.id, p));
      if (hasMore && incoming.length > 0) {
        const timestamps = incoming
          .map(p => new Date(p.created_at).getTime())
          .filter(Number.isFinite);
        const oldestIncomingTs = timestamps.length > 0 ? Math.min(...timestamps) : Number.POSITIVE_INFINITY;
        existing.forEach(p => {
          if (map.has(p.id)) return;
          const ts = new Date(p.created_at).getTime();
          if (Number.isFinite(ts) && ts < oldestIncomingTs) {
            map.set(p.id, p);
          }
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  };

  // Stories are managed globally via StoriesContext (24h window)

  const fetchCommunityPosts = async (preserveDepth = false) => {
    if (postsRef.current.length === 0) setLoadingPosts(true);
    try {
      const fetchLimit = preserveDepth ? Math.max(50, postsRef.current.length) : 50;
      const res = await d1Client.posts.list(fetchLimit, undefined, undefined, 0);

      if (res.data?.data && Array.isArray(res.data.data)) {
        const fetchedPosts = res.data.data as Post[];
        const more = fetchedPosts.length >= fetchLimit;
        setHasMorePosts(more);

        setPosts(prev => {
          const next = preserveDepth ? mergePostsList(prev, fetchedPosts, true, more) : fetchedPosts;
          savePostsToCache(next);
          return next;
        });
      }
    } catch (err: any) {
      console.warn('Aviso ao carregar publicações:', err?.message || err);
    } finally {
      setLoadingPosts(false);
    }
  };

  const handleLoadMorePosts = async () => {
    if (loadingMorePosts) return;
    setLoadingMorePosts(true);
    try {
      const scope =
        feedType === 'posts'
          ? 'network'
          : feedType === 'communities'
            ? 'communities'
            : 'all';

      const currentScopeCount =
        scope === 'network'
          ? posts.filter(p => !p.community_id).length
          : scope === 'communities'
            ? posts.filter(p => !!p.community_id).length
            : posts.length;

      const res = await d1Client.posts.list(30, undefined, undefined, currentScopeCount, scope);
      const more = (res.data?.data || []) as Post[];
      if (more.length < 30 && scope === 'all') {
        setHasMorePosts(false);
      }
      if (more.length > 0) {
        setPosts(prev => {
          const merged = mergePostsList(prev, more, false);
          savePostsToCache(merged);
          return merged;
        });
      } else if (scope === 'all') {
        setHasMorePosts(false);
      }
    } catch (err: any) {
      console.warn('Aviso ao carregar mais publicações:', err?.message || err);
    } finally {
      setLoadingMorePosts(false);
    }
  };

  useEffect(() => {
    if (feedType !== 'posts' && feedType !== 'communities') return;
    const scope = feedType === 'posts' ? 'network' : 'communities';
    d1Client.posts.list(30, undefined, undefined, 0, scope).then((res: any) => {
      const scoped = (res.data?.data || []) as Post[];
      if (scoped.length > 0) {
        setPosts(prev => {
          const merged = mergePostsList(prev, scoped, false);
          savePostsToCache(merged);
          return merged;
        });
      }
    }).catch(() => {});
  }, [feedType]);

  const fetchUserReactions = async () => {
    try {
      const [bookmarksRes, followingRes] = await Promise.all([
        d1Client.posts.getBookmarks(),
        user?.id ? d1Client.profiles.getFollowing(user.id) : Promise.resolve({ data: { data: [] } })
      ]);
      const bookmarksMap: Record<string, boolean> = {};
      bookmarksRes.data?.data?.forEach((item: any) => {
        bookmarksMap[item.id] = true;
      });
      setUserBookmarks(bookmarksMap);

      const followingList = followingRes?.data?.data || followingRes?.data || [];
      setFollowingSet(new Set(followingList.map((f: any) => f.id || f.user_id).filter(Boolean)));
    } catch (err: any) {
      console.warn('Aviso ao carregar reações do utilizador:', err?.message || err);
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        showToast('A imagem excede o tamanho máximo de 10MB.', 'error');
        return;
      }
      if (newPostImagePreview) URL.revokeObjectURL(newPostImagePreview);
      setNewPostImage(file);
      setNewPostImagePreview(URL.createObjectURL(file));
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!newPostContent.trim() && !newPostImage && !newPostMusic) {
      showToast('Escreve algo ou adiciona uma foto ou música para publicar.', 'info');
      return;
    }
    if (publishing) return;

    setPublishing(true);
    try {
      let imageUrl = '';
      if (newPostImage) {
        try {
          imageUrl = await uploadToCloudinary(newPostImage, (p: number) => setUploadProgress(p), {
            kind: 'post',
            userId: user.id,
          });
        } catch (imgErr: any) {
          showToast(imgErr?.message || t('error.general'), 'error');
          setPublishing(false);
          return;
        }
      }

      const postRes = await d1Client.posts.create({
        content: newPostContent.trim(),
        image_url: imageUrl || undefined,
        music_track: newPostMusic || undefined,
        music_track_id: newPostMusic?.id || undefined,
        music_start_ms: newPostMusicSnippet.startMs ?? 0,
        music_end_ms: newPostMusicSnippet.endMs ?? null,
        music_volume: 1,
        audio_url: newPostMusic?.audio_url || undefined
      });

      if (postRes.error || !postRes.data) {
        throw new Error(postRes.error?.message || 'Falha ao gravar publicação no sistema.');
      }

      const inserted = postRes.data;
      const hydratedTrack = newPostMusic
        ? {
            ...newPostMusic,
            music_start_ms: newPostMusicSnippet.startMs ?? 0,
            music_end_ms: newPostMusicSnippet.endMs ?? null,
            music_volume: 1,
          }
        : inserted.music_track;

      const newPostWithProfile: Post = {
        ...inserted,
        music_track_id: newPostMusic?.id || inserted.music_track_id,
        music_start_ms: newPostMusicSnippet.startMs ?? inserted.music_start_ms ?? 0,
        music_end_ms: newPostMusicSnippet.endMs ?? inserted.music_end_ms ?? null,
        music_volume: 1,
        music_track: hydratedTrack,
        audio_url: newPostMusic?.audio_url || inserted.audio_url,
        profiles: inserted.profiles || {
          id: user.id,
          user_id: user.id,
          full_name: user.user_metadata?.full_name || 'Membro Konecta',
          display_name: user.user_metadata?.full_name || 'Membro Konecta',
          avatar_url: user.user_metadata?.avatar_url || undefined,
          province: user.user_metadata?.province || 'Angola'
        }
      };

      setPosts(prev => {
        const next = [newPostWithProfile, ...prev];
        savePostsToCache(next);
        return next;
      });
      setNewPostContent('');
      setNewPostImage(null);
      setNewPostMusic(null);
      setNewPostMusicSnippet({ startMs: 0, endMs: null });
      if (newPostImagePreview) URL.revokeObjectURL(newPostImagePreview);
      setNewPostImagePreview(null);
      setUploadProgress(0);

      setPostSuccess(true);
      await new Promise((r) => setTimeout(r, 850));

      if (postRes.message || inserted.status === 'review') {
        showToast(postRes.message || 'Publicação enviada! Ficará visível para todos após aprovação do administrador.', 'info');
      } else {
        showToast('Publicação criada com sucesso!', 'success');
      }
    } catch (err: any) {
      console.error('Erro ao publicar no feed:', err?.message || err);
      showToast(err?.message || t('error.general'), 'error');
    } finally {
      setPublishing(false);
      setPostSuccess(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }

    const target = posts.find(p => p.id === postId);
    if (target?.status && target.status !== 'published') {
      showToast('Esta publicação ainda aguarda aprovação. As curtidas ficam disponíveis depois da publicação.', 'info');
      return;
    }
    const isLiked = userLikes[postId] ?? Boolean(target?.is_liked);
    setUserLikes(prev => ({ ...prev, [postId]: !isLiked }));
    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        const count = p.likes_count || 0;
        return { ...p, is_liked: !isLiked, likes_count: isLiked ? Math.max(0, count - 1) : count + 1 };
      }
      return p;
    }));

    try {
      await d1Client.posts.toggleLike(postId, isLiked);
    } catch (err: any) {
      console.warn('Aviso ao registar gosto:', err?.message || err);
    }
  };

  const handleToggleFollowAuthor = async (authorId: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!authorId || authorId === user.id || followBusyMap[authorId]) return;

    const currentlyFollowing = followingSet.has(authorId);
    const nextState = !currentlyFollowing;

    setFollowBusyMap(prev => ({ ...prev, [authorId]: true }));
    setFollowingSet(prev => {
      const next = new Set(prev);
      if (nextState) next.add(authorId);
      else next.delete(authorId);
      return next;
    });

    try {
      const res = await d1Client.profiles.toggleFollow(authorId, nextState);
      if (res && res.success === false) {
        throw new Error(res.error?.message || 'Erro ao atualizar seguidor.');
      }
      showToast(nextState ? 'A seguir utilizador!' : 'Deixaste de seguir.', 'success');
    } catch {
      setFollowingSet(prev => {
        const reverted = new Set(prev);
        if (currentlyFollowing) reverted.add(authorId);
        else reverted.delete(authorId);
        return reverted;
      });
      showToast('Não foi possível atualizar o estado de seguidor.', 'error');
    } finally {
      setFollowBusyMap(prev => ({ ...prev, [authorId]: false }));
    }
  };

  const handleToggleBookmark = async (postId: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }

    try {
      navigator.vibrate?.(8);
    } catch {}

    const isBookmarked = userBookmarks[postId];
    setUserBookmarks(prev => ({ ...prev, [postId]: !isBookmarked }));

    try {
      await d1Client.favorites.toggle('post', postId, isBookmarked);
    } catch (err: any) {
      setUserBookmarks(prev => ({ ...prev, [postId]: isBookmarked }));
      console.warn('Aviso ao guardar favorito:', err?.message || err);
    }
  };

  const handleEditPost = (post: Post) => {
    if (onEditPost) {
      onEditPost(post);
    }
  };

  const togglePostComments = async (postId: string) => {
    const nextState = !expandedPostComments[postId];
    setExpandedPostComments(prev => ({ ...prev, [postId]: nextState }));
    if (nextState && !postComments[postId]) {
      try {
        const cached = localStorage.getItem(`konecta_post_comments_${postId}`);
        if (cached) {
          setPostComments(prev => ({ ...prev, [postId]: JSON.parse(cached) }));
        }
      } catch {}

      setLoadingPostComments(prev => ({ ...prev, [postId]: true }));
      try {
        const res = await d1Client.posts.getComments(postId);

        if (res?.data?.data && Array.isArray(res.data.data)) {
          setPostComments(prev => {
            const next = { ...prev, [postId]: res.data!.data };
            try { localStorage.setItem(`konecta_post_comments_${postId}`, JSON.stringify(res.data!.data)); } catch {}
            return next;
          });
        }
      } catch (err: any) {
        console.warn('Aviso ao carregar comentários do post:', err?.message || err);
      } finally {
        setLoadingPostComments(prev => ({ ...prev, [postId]: false }));
      }
    }
  };

  const handleAddPostComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const text = commentInputs[postId]?.trim();
    if (!text) return;

    const optimistic: CommentItem = {
      id: crypto.randomUUID(),
      post_id: postId,
      user_id: user.id,
      content: text,
      created_at: new Date().toISOString(),
      profiles: {
        id: user.id,
        full_name: user.user_metadata?.full_name || 'Utilizador Konecta',
        avatar_url: user.user_metadata?.avatar_url || undefined,
        province: user.user_metadata?.province || 'Angola'
      }
    };

    setPostComments(prev => {
      const list = [...(prev[postId] || []), optimistic];
      try { localStorage.setItem(`konecta_post_comments_${postId}`, JSON.stringify(list)); } catch {}
      return { ...prev, [postId]: list };
    });
    setCommentInputs(prev => ({ ...prev, [postId]: '' }));

    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        return { ...p, comments_count: (p.comments_count || 0) + 1 };
      }
      return p;
    }));

    try {
      await d1Client.posts.addComment(postId, text);
    } catch (err: any) {
      console.warn('Comentário guardado na cache local:', err?.message || err);
    }
  };

  const handleReplyPostComment = async (postId: string, parentCommentId: string, text: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const cleanText = text.trim();
    if (!cleanText) return;

    const optimistic: CommentItem = {
      id: crypto.randomUUID(),
      post_id: postId,
      user_id: user.id,
      parent_comment_id: parentCommentId,
      content: cleanText,
      created_at: new Date().toISOString(),
      profiles: {
        id: user.id,
        full_name: user.user_metadata?.full_name || 'Utilizador Konecta',
        avatar_url: user.user_metadata?.avatar_url || undefined,
        province: user.user_metadata?.province || 'Angola'
      }
    };

    setPostComments(prev => {
      const list = [...(prev[postId] || []), optimistic];
      try { localStorage.setItem(`konecta_post_comments_${postId}`, JSON.stringify(list)); } catch {}
      return { ...prev, [postId]: list };
    });

    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        return { ...p, comments_count: (p.comments_count || 0) + 1 };
      }
      return p;
    }));

    try {
      await d1Client.posts.addComment(postId, cleanText, parentCommentId);
    } catch (err: any) {
      console.warn('Resposta guardada na cache local:', err?.message || err);
    }
  };

  const filteredPosts = useMemo(() => {
    // Vídeos têm uma área própria; não os misturar nas recomendações de Início.
    return posts.filter((p: any) => {
      const hasVideo = Boolean(
        p.video_url || p.video?.video_url || p.video_id ||
        (Array.isArray(p.post_media) && p.post_media.some((m: any) =>
          String(m?.media_type || '').toLowerCase() === 'video'
        ))
      );
      if (hasVideo) return false;
      if (feedType === 'posts') return !p.community_id;
      if (feedType === 'communities') return !!p.community_id;
      return true;
    });
  }, [posts, feedType]);

  // Real published Stories first, supplemented by recent photo highlights
  const storiesList = useMemo<StoryItem[]>(() => {
    const items: StoryItem[] = [];
    const seenStoryAuthors = new Set<string>();

    for (const s of stories) {
      const rawName = s.profiles?.full_name || s.profiles?.display_name || s.profiles?.province || 'KONECTA';
      items.push({
        id: s.id,
        name: rawName.split(' ')[0],
        avatarUrl: s.profiles?.avatar_url,
        imageUrl: s.photo_url || null,
        caption: s.caption || undefined,
        userId: s.author_id,
        province: s.profiles?.province || 'Angola',
        musicTrack: s.music_track || null,
        musicStartMs: s.music_start_ms ?? 0,
        musicEndMs: s.music_end_ms ?? null,
        musicVolume: s.music_volume ?? 1,
        isRealStory: true,
      });
      if (s.author_id) seenStoryAuthors.add(s.author_id);
      if (items.length >= 12) break;
    }

    if (items.length < 10) {
      for (const p of posts) {
        const img = p.image_url || p.profiles?.avatar_url;
        if (!img) continue;
        const uid = p.user_id || (p as any).author_id || p.id;
        if (seenStoryAuthors.has(uid)) continue;
        seenStoryAuthors.add(uid);
        const rawName = p.profiles?.full_name || p.profiles?.display_name || p.profiles?.province || 'KONECTA';
        items.push({
          id: p.id,
          name: rawName.split(' ')[0],
          avatarUrl: p.profiles?.avatar_url,
          imageUrl: img,
          caption: p.content,
          userId: p.user_id || (p as any).author_id,
          province: p.profiles?.province || 'Angola',
          musicTrack: p.music_track || null,
          musicStartMs: p.music_start_ms ?? 0,
          musicEndMs: p.music_end_ms ?? null,
          musicVolume: p.music_volume ?? 1,
          postRef: p,
        });
        if (items.length >= 12) break;
      }
    }
    return items;
  }, [stories, posts]);

  const userFirstName = (user?.user_metadata?.full_name || user?.email || 'Membro').split(' ')[0];

  const desktopShortcuts = [
    { id: 'home', label: t('nav.home') || 'Início', Icon: HomeIcon },
    { id: 'videos', label: 'Vídeos', Icon: Video },
    { id: 'highlights', label: 'Destaques', Icon: Star },
    { id: 'community', label: t('nav.feed') || 'Feed', Icon: Newspaper },
    { id: 'explore', label: t('nav.explore') || 'Explorar', Icon: Compass },
    { id: 'communities', label: t('nav.communities') || 'Grupos', Icon: Users },
    { id: 'library', label: 'Livros & Conteúdos', Icon: BookOpen },
    { id: 'projects', label: t('nav.projects') || 'Projetos', Icon: FolderKanban },
    { id: 'challenges', label: t('nav.challenges') || 'Desafios', Icon: Trophy },
    { id: 'events', label: t('nav.events') || 'Eventos', Icon: Calendar },
    { id: 'organizations', label: t('nav.organizations') || 'Organizações', Icon: Building2 },
    { id: 'settings', label: t('settings.title') || 'Configurações', Icon: Settings },
    { id: 'menu', label: 'Todas as Opções (Menu)', Icon: MenuIcon },
  ];

  const handleOpenSuggestion = (item: FeedSuggestionItem) => {
    if (item.kind === 'book') {
      setCurrentTab('library');
      return;
    }
    if (item.kind === 'group') {
      onSelectCommunity(item.id, item.slug);
      return;
    }
    if (item.kind === 'organization') {
      if (onSelectOrg && item.slug) {
        onSelectOrg(item.slug);
      } else {
        setCurrentTab('organizations');
      }
      return;
    }
    if (item.kind === 'idea') {
      const found = ideas.find((i) => i.id === item.id);
      if (found) {
        onSelectPost(found);
      } else {
        setCurrentTab('explore');
      }
      return;
    }
    if (item.kind === 'project') {
      if (onSelectProject) {
        onSelectProject(item.id);
      } else {
        setCurrentTab('projects');
      }
      return;
    }
    if (item.kind === 'event') {
      setCurrentTab('events');
      return;
    }
    if (item.route && item.route.startsWith('/')) {
      window.history.pushState({}, '', item.route);
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setCurrentTab('highlights');
  };

  const renderRecommendedUsersCard = (keyPrefix = 'rec-users') => {
    const visibleProfiles = suggestedProfiles.slice(0, 8);
    if (visibleProfiles.length === 0) return null;

    return (
      <section
        key={keyPrefix}
        className="bg-white border-y sm:border border-[#E4E6EB] sm:rounded-xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#1C1E21]">Pessoas recomendadas</h3>
            <p className="text-[11px] text-[#65676B]">Conecta-te com criadores e membros da rede</p>
          </div>
          <button
            type="button"
            onClick={() => setCurrentTab('explore')}
            className="text-xs font-semibold text-[#1877F2] hover:underline whitespace-nowrap"
          >
            Ver mais
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-hide">
          {visibleProfiles.map((prof) => {
            const personId = prof.user_id || prof.id;
            const fullName = prof.full_name || prof.display_name || 'Membro Konecta';
            return (
              <div
                key={personId}
                onClick={() => onSelectUser(personId)}
                className="w-40 shrink-0 border border-[#E4E6EB] rounded-xl p-3 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-[#1877F2]/50 transition-colors bg-white"
              >
                <div className="flex flex-col items-center text-center gap-1.5">
                  <StoryRingAvatar
                    userId={personId}
                    avatarUrl={prof.avatar_url}
                    name={fullName}
                    sizeClass="w-12 h-12"
                    imageSize={64}
                    fallbackTextClass="font-bold text-sm text-[#1877F2] bg-[#E7F3FF]"
                  />
                  <div className="min-w-0 w-full">
                    <div className="flex items-center justify-center gap-1">
                      <span className="text-xs font-bold text-[#1C1E21] truncate">{fullName}</span>
                      <UserBadge profile={prof} size="xs" />
                    </div>
                    <span className="text-[11px] text-[#65676B] truncate block">
                      {prof.province || (prof.username ? `@${prof.username}` : 'Angola')}
                    </span>
                  </div>
                </div>
                <div onClick={(e) => e.stopPropagation()} className="flex justify-center">
                  <FollowButton
                    variant="inline"
                    isFollowing={followingSet.has(personId)}
                    loading={!!followBusyMap[personId]}
                    onToggle={() => handleToggleFollowAuthor(personId)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  const renderVerticalSuggestionCard = (item: FeedSuggestionItem, keyPrefix = 'sug') => {
    const ctaLabelMap: Record<FeedSuggestionItem['kind'], string> = {
      book: 'Ler livro',
      group: 'Ver grupo',
      organization: 'Ver organização',
      idea: 'Ver ideia',
      project: 'Ver projeto',
      event: 'Ver eventos',
      highlight: 'Ver destaque',
    };
    const ctaLabel = ctaLabelMap[item.kind];

    const renderKindIcon = () => {
      switch (item.kind) {
        case 'book':
          return <BookOpen size={16} />;
        case 'group':
          return <Users size={16} />;
        case 'organization':
          return <Building2 size={16} />;
        case 'idea':
          return <Lightbulb size={16} />;
        case 'project':
          return <FolderKanban size={16} />;
        case 'event':
          return <Calendar size={16} />;
        default:
          return <Star size={16} />;
      }
    };

    return (
      <article
        key={`${keyPrefix}-${item.kind}-${item.id}`}
        onClick={() => handleOpenSuggestion(item)}
        className="bg-white border-y sm:border border-[#E4E6EB] sm:rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.05)] overflow-hidden cursor-pointer group hover:border-[#1877F2]/50 transition-colors"
      >
        <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center shrink-0">
              {renderKindIcon()}
            </span>
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#1877F2] block">
                {item.badge}
              </span>
              <span className="text-xs text-[#65676B] truncate block">
                {item.meta}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleOpenSuggestion(item);
            }}
            className="inline-flex items-center gap-0.5 text-xs font-bold text-[#1877F2] hover:underline shrink-0 py-1.5"
          >
            <span>{ctaLabel}</span>
            <ChevronRight size={14} />
          </button>
        </div>

        {(item.musicTrack || item.audioUrl) && (
          <div className="px-4 pb-2" onClick={(e) => e.stopPropagation()}>
            <PostAudioPlayer
              postId={`sug-${item.id}`}
              track={item.musicTrack}
              audioUrl={item.audioUrl}
              coverUrl={item.imageUrl || undefined}
              hasImage={Boolean(item.imageUrl)}
              startMs={item.musicStartMs}
              endMs={item.musicEndMs}
              volume={item.musicVolume}
            />
          </div>
        )}

        {item.imageUrl && (
          <div className="w-full max-h-[380px] bg-[#F0F2F5] overflow-hidden">
            <img
              src={cldCover(item.imageUrl, 900, '16:9') || item.imageUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              className="w-full h-full max-h-[380px] object-cover group-hover:scale-[1.02] transition-transform duration-300"
              loading="lazy"
            />
          </div>
        )}

        <div className="p-4 space-y-1.5">
          <h3 className="text-base sm:text-lg font-bold text-[#1C1E21] group-hover:text-[#1877F2] transition-colors leading-snug">
            {item.title}
          </h3>
          {item.subtitle && (
            <p className="text-sm text-[#65676B] line-clamp-3 leading-relaxed">
              {item.subtitle}
            </p>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="bg-[#F0F2F5] min-h-screen">
      <div className="max-w-[1720px] mx-auto sm:px-5 lg:px-8 py-2 sm:py-4">
        <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_300px] xl:grid-cols-[280px_minmax(0,1fr)_320px] gap-6 items-start">

          {/* LEFT DESKTOP SIDEBAR (Facebook-style navigation shortcuts) */}
          <aside className="hidden lg:block sticky top-20 space-y-1.5">
            {user && (
              <div className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#E4E6EB]/70 transition-colors text-left">
                <StoryRingAvatar
                  userId={user.id}
                  avatarUrl={user.user_metadata?.avatar_url}
                  name={user.user_metadata?.full_name || userFirstName}
                  sizeClass="w-9 h-9"
                  imageSize={48}
                  fallbackTextClass="font-bold text-sm text-[#1877F2] bg-white"
                  onClick={() => setCurrentTab('profile')}
                />
                <button
                  type="button"
                  onClick={() => setCurrentTab('profile')}
                  className="text-sm font-semibold text-[#1C1E21] truncate flex-1 text-left"
                >
                  {user.user_metadata?.full_name || 'O Meu Perfil'}
                </button>
              </div>
            )}

            <nav aria-label="Atalhos rápidos" className="space-y-0.5">
              {desktopShortcuts.map((item) => {
                const Icon = item.Icon;
                const active = item.id === 'home';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrentTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                      active
                        ? 'bg-[#E7F3FF] text-[#1877F2] font-semibold'
                        : 'text-[#1C1E21] hover:bg-[#E4E6EB]/70 font-medium'
                    }`}
                  >
                    <span className="w-8 h-8 rounded-full bg-white border border-[#E4E6EB] flex items-center justify-center shrink-0">
                      <Icon size={17} className="text-[#1877F2]" />
                    </span>
                    <span className="text-[13.5px] truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* CENTER SOCIAL FEED */}
          <div className="space-y-3.5 min-w-0">

            {/* 1. HORIZONTAL STORIES STRIP */}
            <section className="bg-white border-y sm:border border-[#E4E6EB] sm:rounded-xl p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <div className="stories">
                {/* Create Story Card */}
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      onRequireAuth();
                      return;
                    }
                    setCreateStoryModalOpen(true);
                  }}
                  className="story-card relative w-[104px] h-[168px] shrink-0 flex flex-col justify-between bg-[#F0F2F5] group text-left"
                >
                  <div className="h-[112px] w-full overflow-hidden bg-[#E7F3FF] relative">
                    {user?.user_metadata?.avatar_url ? (
                      <img
                        src={cldAvatar(user.user_metadata.avatar_url, 220)}
                        alt="Criar Story"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1877F2] to-[#123B83] text-white text-2xl font-bold">
                        {user ? userFirstName.charAt(0) : 'K'}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/10" />
                  </div>
                  <div className="relative flex-1 bg-white flex flex-col items-center justify-end pb-2.5 px-1.5">
                    <span className="absolute -top-4 w-8 h-8 rounded-full bg-[#1877F2] text-white border-[3px] border-white flex items-center justify-center shadow-sm">
                      <Plus size={18} strokeWidth={2.8} />
                    </span>
                    <span className="text-[11px] font-bold text-[#1C1E21] text-center leading-tight">
                      Publicar Story
                    </span>
                  </div>
                </button>

                {/* Real User / Post Stories */}
                {storiesList.map((story) => {
                  const showStoryRing = Boolean(story.isRealStory || hasActiveStory(story.userId));
                  return (
                    <button
                      key={story.id}
                      type="button"
                      onClick={() => {
                        if (story.isRealStory && story.userId) {
                          openUserStories(story.userId, story.id);
                          return;
                        }
                        if (story.postRef) {
                          if (onOpenFullscreenPost) {
                            onOpenFullscreenPost(story.postRef);
                          } else {
                            const synthStory: Story = {
                              id: story.id,
                              author_id: story.userId || '',
                              photo_url: story.imageUrl || null,
                              caption: story.caption || null,
                              created_at: story.postRef.created_at,
                              expires_at: new Date(Date.now() + 86400000).toISOString(),
                              profiles: story.postRef.profiles,
                              music_track: story.musicTrack || null,
                              music_start_ms: story.musicStartMs,
                              music_end_ms: story.musicEndMs,
                              music_volume: story.musicVolume
                            };
                            openStoryList([synthStory], 0);
                          }
                        } else {
                          void refreshStories();
                        }
                      }}
                      className="story-card relative w-[104px] h-[168px] shrink-0 overflow-hidden group text-left border border-[#E4E6EB] bg-gradient-to-br from-[#1877F2] via-[#123B83] to-[#0B1F44]"
                    >
                      {story.imageUrl ? (
                        <img
                          src={cldImage(story.imageUrl, { w: 320 }) || story.imageUrl}
                          alt={story.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center px-2 text-center">
                          <p className="text-[11px] font-semibold text-white line-clamp-4 leading-snug">
                            {story.caption || story.musicTrack?.title || 'Story'}
                          </p>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/20" />
                      <div
                        className={`absolute top-2.5 left-2.5 w-9 h-9 rounded-full p-[2px] shadow ${
                          showStoryRing
                            ? 'bg-[conic-gradient(#f9a825,#ff315f,#a400ed,#1877ed,#f9a825)]'
                            : 'bg-[#1877F2]'
                        }`}
                      >
                        {story.avatarUrl ? (
                          <img
                            src={cldAvatar(story.avatarUrl, 64)}
                            alt={story.name}
                            className="w-full h-full rounded-full object-cover border-2 border-white"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full rounded-full bg-white text-[#1877F2] font-bold text-xs flex items-center justify-center">
                            {story.name.charAt(0)}
                          </div>
                        )}
                      </div>
                      {story.musicTrack && (
                        <span
                          className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center"
                          title="Story com música"
                        >
                          <Volume2 size={12} />
                        </span>
                      )}
                      <span className="absolute bottom-2 left-2 right-2 text-[12px] font-semibold text-white truncate drop-shadow">
                        {story.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Vertical random suggestions (Books, Groups, Highlights) appear interleaved directly inside the vertical feed stream */}

            {/* 3. QUICK POST COMPOSER CARD */}
            {user ? (
              <form
                onSubmit={handleCreatePost}
                className="bg-white border-y sm:border border-[#E4E6EB] sm:rounded-xl p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-10 h-10 rounded-full bg-[#F0F2F5] overflow-hidden shrink-0 border border-[#E4E6EB]">
                    {user.user_metadata?.avatar_url ? (
                      <img src={cldAvatar(user.user_metadata.avatar_url, 48)} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#1877F2] bg-[#E7F3FF] font-bold uppercase text-sm">
                        {userFirstName.charAt(0)}
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <textarea
                      ref={composerInputRef}
                      value={newPostContent}
                      onChange={(e) => setNewPostContent(e.target.value)}
                      placeholder={`Em que estás a pensar, ${userFirstName}?`}
                      className="w-full bg-[#F0F2F5] focus:bg-white border border-transparent focus:border-[#1877F2] rounded-2xl px-4 py-2.5 text-sm resize-none text-[#1C1E21] outline-none transition-colors"
                      rows={newPostContent || newPostImagePreview ? 3 : 2}
                    />
                  </div>
                </div>
                <DetectedLinkCards text={newPostContent} composerPreview maxCards={2} className="ml-12" />

                <AnimatePresence>
                  {newPostImagePreview && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      className="relative inline-block ml-12"
                    >
                      <img
                        src={newPostImagePreview}
                        alt={t('common.loading')}
                        className="w-28 h-28 object-cover rounded-xl border border-[#E4E6EB]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (newPostImagePreview) URL.revokeObjectURL(newPostImagePreview);
                          setNewPostImage(null);
                          setNewPostImagePreview(null);
                        }}
                        className="absolute -top-2 -right-2 bg-red-500 text-white w-7 h-7 rounded-full flex items-center justify-center shadow hover:bg-red-600 transition-colors"
                        aria-label="Remover imagem"
                      >
                        <X size={14} />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {newPostMusic && (
                  <div className="flex items-center justify-between gap-3 p-2.5 bg-[#F0F4FC] rounded-xl border border-[#DCE4F2] ml-12">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-lg overflow-hidden bg-[#CBD5E1] shrink-0 border border-[#CBD5E1]">
                        {newPostMusic.cover_url ? (
                          <img
                            src={cldImage(newPostMusic.cover_url, { w: 64, h: 64 }) || newPostMusic.cover_url}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#1877F2] bg-[#E7F3FF]">
                            <Music size={14} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 truncate">
                        <p className="text-xs font-bold text-[#1C1E21] truncate">{newPostMusic.title}</p>
                        <p className="text-[10px] text-[#65676B] truncate">
                          {newPostMusic.artist} · Música
                          {newPostMusicSnippet.endMs != null &&
                            ` (${Math.floor((newPostMusicSnippet.startMs / 1000) / 60)}:${Math.floor((newPostMusicSnippet.startMs / 1000) % 60).toString().padStart(2, '0')}–${Math.floor((newPostMusicSnippet.endMs / 1000) / 60)}:${Math.floor((newPostMusicSnippet.endMs / 1000) % 60).toString().padStart(2, '0')})`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowMusicModal(true)}
                        className="px-2 py-1 rounded-md bg-white text-[#1877F2] border border-[#DCE4F2] text-[10px] font-semibold flex items-center gap-1 hover:bg-[#E7F3FF]"
                      >
                        <Scissors size={11} />
                        <span>Cortar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNewPostMusic(null);
                          setNewPostMusicSnippet({ startMs: 0, endMs: null });
                        }}
                        className="w-6 h-6 flex items-center justify-center rounded-full bg-white text-[#65676B] hover:text-red-500 hover:bg-red-50 border border-[#E4E6EB] transition-colors shrink-0"
                        aria-label="Remover música"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>
                )}

                {publishing && uploadProgress > 0 && uploadProgress < 100 && (
                  <div className="w-full bg-[#F0F2F5] h-1.5 rounded-full overflow-hidden">
                    <div className="bg-[#1877F2] h-full transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                  </div>
                )}

                <div className="pt-2 border-t border-[#E4E6EB] flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2 min-h-[38px] text-xs font-semibold text-[#65676B] hover:text-[#1C1E21] px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-[#F0F2F5] transition-colors"
                    >
                      <ImagePlus size={18} className="text-emerald-600" />
                      <span>Foto</span>
                    </button>
                    <input
                      type="file"
                      ref={fileInputRef}
                      accept="image/*"
                      onChange={handleImageSelect}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setShowMusicModal(true)}
                      className="flex items-center gap-2 min-h-[38px] text-xs font-semibold text-[#65676B] hover:text-[#8B5CF6] px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-[#F0F2F5] transition-colors"
                    >
                      <Music size={18} className="text-[#8B5CF6]" />
                      <span>Música</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateStoryModalOpen(true)}
                      className="flex items-center gap-2 min-h-[38px] text-xs font-semibold text-[#65676B] hover:text-[#1877F2] px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-[#F0F2F5] transition-colors"
                    >
                      <Camera size={18} className="text-[#1877F2]" />
                      <span>Publicar Story</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentTab('create')}
                      className="flex items-center gap-2 min-h-[38px] text-xs font-semibold text-[#65676B] hover:text-[#1C1E21] px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-[#F0F2F5] transition-colors"
                    >
                      <Lightbulb size={18} className="text-[#1877F2]" />
                      <span>Publicar Ideia</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={publishing || (!newPostContent.trim() && !newPostImage && !newPostMusic)}
                    className="bg-[#1877F2] hover:bg-[#0866D1] text-white py-2 px-5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {publishing ? 'A publicar...' : 'Publicar'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="bg-white border-y sm:border border-[#E4E6EB] sm:rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <div>
                  <h3 className="font-bold text-sm text-[#1C1E21]">Partilha ideias e novidades na KONECTA</h3>
                  <p className="text-xs text-[#65676B]">Entra ou cria uma conta para publicar, comentar e conectar-te.</p>
                </div>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="bg-[#1877F2] hover:bg-[#0866D1] text-white px-5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors"
                >
                  {t('common.enter') || 'Entrar'}
                </button>
              </div>
            )}

            {/* Subscrição de email em posição visível no início do feed */}
            <section className="bg-gradient-to-r from-[#EFF6FF] to-white border border-[#CFE0FA] rounded-2xl p-4 shadow-sm">
              <div className="flex items-start gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                  <Mail size={19} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-[#123B83]">Recebe novidades da KONECTA</h3>
                  <p className="text-xs text-[#5D6B82] mt-0.5">Subscreve para receber atualizações, oportunidades e destaques da comunidade.</p>
                </div>
              </div>
              <EmailSubscribeForm variant="featured" />
            </section>

            {/* 4. FEED FILTER TABS (NO REELS) */}
            <div className="bg-white border-y sm:border border-[#E4E6EB] sm:rounded-xl px-3 py-2 flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
              {[
                { id: 'all', label: 'Tudo' },
                { id: 'posts', label: `Publicações (${posts.filter(p => !p.community_id).length})` },
                { id: 'ideas', label: `Ideias (${ideas.length})` },
                { id: 'communities', label: `${t('nav.communities') || 'Grupos'} (${posts.filter(p => p.community_id).length})` }
              ].map((tab) => {
                const active = feedType === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFeedType(tab.id as any)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#E7F3FF] text-[#1877F2]'
                        : 'text-[#65676B] hover:bg-[#F0F2F5] hover:text-[#1C1E21]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* 5. MAIN FEED CARDS */}
            <div className="space-y-3">
              {loadingPosts && posts.length === 0 && (
                <div className="space-y-3">
                  <PostCardSkeleton count={3} />
                </div>
              )}

              {(feedType === 'all' || feedType === 'posts' || feedType === 'communities') && filteredPosts.length > 0 ? (
                <>
                  {filteredPosts.map((post, postIdx) => {
                    const isLiked = userLikes[post.id] ?? Boolean(post.is_liked);
                    const isBookmarked = userBookmarks[post.id];
                    const authorId = post.user_id || (post as any).author_id;
                    const isFollowingAuthor = authorId ? followingSet.has(authorId) : false;
                    const authorName = post.profiles?.full_name || post.profiles?.display_name || 'Membro Konecta';
                    const timeLabel = formatDistanceToNow(new Date(post.created_at), { addSuffix: true, locale: ptBR });
                    const likesCount = post.likes_count || 0;
                    const commentsCount = postComments[post.id]?.length ?? (post.comments_count || 0);
                    const sharesCount = post.shares_count || 0;
                    const suggestionSlotIdx = postIdx % 2 === 1 ? Math.floor(postIdx / 2) : -1;
                    const inlineSuggestion =
                      suggestionSlotIdx >= 0 && suggestionSlotIdx < shuffledSuggestions.length
                        ? shuffledSuggestions[suggestionSlotIdx]
                        : null;

                    return (
                      <React.Fragment key={`post-wrap-${post.id}`}>
                      <article
                        key={`post-${post.id}`}
                        className="bg-white border-y sm:border border-[#E4E6EB] sm:rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.05)] overflow-hidden"
                      >
                        {/* Author Header */}
                        <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
                          <div
                            onClick={() => authorId && onSelectUser(authorId)}
                            className="flex items-center gap-2.5 text-left group/author cursor-pointer min-w-0"
                          >
                            <StoryRingAvatar
                              userId={authorId}
                              avatarUrl={post.profiles?.avatar_url}
                              name={authorName}
                              sizeClass="w-10 h-10"
                              imageSize={48}
                              fallbackTextClass="font-bold text-sm text-[#1877F2] bg-[#E7F3FF]"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <h4 className="font-bold text-[15px] text-[#1C1E21] group-hover/author:underline truncate">
                                  {authorName}
                                </h4>
                                <UserBadge profile={post.profiles} size="xs" />
                                {post.communities && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectCommunity(post.communities!.id, post.communities!.slug);
                                    }}
                                    className="text-xs font-semibold text-[#1877F2] hover:underline truncate max-w-[160px]"
                                  >
                                    · {post.communities.name}
                                  </button>
                                )}
                              </div>
                              <div className="text-xs text-[#65676B] flex items-center gap-1 flex-wrap mt-0.5">
                                <span>{timeLabel}</span>
                                <span aria-hidden="true">·</span>
                                <span>{post.profiles?.province || 'Angola'}</span>
                                <span aria-hidden="true">·</span>
                                <Globe size={11} className="text-[#65676B]" />
                                <PinnedFooterIndicator targetType="post" targetId={post.id} />
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {user?.id && authorId && user.id === authorId && (
                              <PromotePostButton postId={post.id} supabase={supabase} />
                            )}
                            {authorId && user?.id !== authorId && (
                              <FollowButton
                                variant="inline"
                                isFollowing={isFollowingAuthor}
                                loading={!!followBusyMap[authorId]}
                                onToggle={() => handleToggleFollowAuthor(authorId)}
                              />
                            )}
                            <ContentMenu
                              targetId={post.id}
                              targetType="post"
                              isOwner={user?.id === authorId}
                              postData={{
                                content: post.content,
                                image_url: post.image_url,
                              }}
                              onEdit={() => handleEditPost(post)}
                              onDelete={() => handleDeletePost(post.id)}
                              onReport={() => handleReportContent(post.id, 'post')}
                              onBlock={authorId ? () => handleBlockUser(authorId) : undefined}
                              onShare={() => openShareSheet({
                                targetId: post.id,
                                targetType: 'post',
                                title: post.content.substring(0, 50) + (post.content.length > 50 ? '...' : ''),
                                authorName,
                                thumbnail: post.image_url || undefined
                              })}
                            />
                          </div>
                        </div>

                        {/* Text */}
                        {post.content && (
                          <>
                            <p
                              onClick={() => onOpenFullscreenPost ? onOpenFullscreenPost(post) : onSelectPost(post as any)}
                              className="px-4 pb-3 text-[#1C1E21] text-[15px] leading-[1.45] whitespace-pre-wrap cursor-pointer"
                            >
                              <LinkifiedText text={post.content} />
                            </p>
                            <DetectedLinkCards text={post.content} maxCards={1} className="px-4 pb-3" />
                          </>
                        )}

                        {/* Vídeo publicado pelo estúdio de vídeos */}
                        {(post as any).video_url && (
                          <div className="bg-black w-full">
                            <video
                              src={(post as any).video_url}
                              poster={(post as any).video_thumbnail_url || undefined}
                              controls
                              playsInline
                              preload="metadata"
                              className="w-full max-h-[620px] object-contain mx-auto"
                              aria-label="Vídeo publicado na KONECTA"
                            />
                            {(post as any).video_status === 'review' && user?.id === authorId && (
                              <p className="px-3 py-2 text-xs text-amber-100 bg-amber-900/80">
                                Este vídeo está a aguardar aprovação da moderação.
                              </p>
                            )}
                          </div>
                        )}

                        {/* Attached Music Indicator (♫ Nome da música · Artista) */}
                        {(post.music_track || post.audio_url) && (
                          <div className="px-4 pb-2">
                            <PostAudioPlayer
                              postId={post.id}
                              track={post.music_track}
                              audioUrl={post.audio_url}
                              coverUrl={post.image_url || undefined}
                              startMs={post.music_start_ms}
                              endMs={post.music_end_ms}
                              volume={post.music_volume}
                            />
                          </div>
                        )}

                        {/* Full-width Image */}
                        {post.image_url && (
                          <div className="max-h-[540px] bg-[#F0F2F5] cursor-pointer relative overflow-hidden">
                            {cldBlurPlaceholder(post.image_url) && (
                              <div
                                className="absolute inset-0 bg-cover bg-center blur-xl opacity-40 pointer-events-none"
                                style={{ backgroundImage: `url(${cldBlurPlaceholder(post.image_url)})` }}
                              />
                            )}
                            <PinchZoomImage
                              src={cldImage(post.image_url, { w: 1000 }) || post.image_url}
                              fallbackSrc={post.image_url}
                              srcSet={cldSrcSet(post.image_url)}
                              sizes="(max-width: 640px) 100vw, 720px"
                              alt=""
                              mode="inline"
                              loading="eager"
                              onClick={() => onOpenFullscreenPost ? onOpenFullscreenPost(post) : onImageClick(post.image_url!)}
                              className="w-full relative z-10 block"
                              imgClassName="w-full h-auto object-cover max-h-[540px] block"
                            />
                            {(post.music_track || post.audio_url) && (
                              <PostMusicSoundOverlay postId={post.id} />
                            )}
                          </div>
                        )}

                        {/* Reaction & Counts Summary */}
                        {(likesCount > 0 || commentsCount > 0 || sharesCount > 0) && (
                          <div className="px-4 py-2.5 flex items-center justify-between text-xs text-[#65676B]">
                            <div className="flex items-center gap-1.5">
                              {likesCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onOpenLikes?.(post)}
                                  className={`inline-flex items-center gap-1.5 ${onOpenLikes ? 'hover:underline cursor-pointer' : 'cursor-default'}`}
                                >
                                  <span className="w-[18px] h-[18px] rounded-full bg-[#E41E3F] text-white flex items-center justify-center ring-1 ring-white shadow-xs">
                                    <Heart size={10} fill="currentColor" />
                                  </span>
                                  <span className="tabular-nums font-medium">{likesCount}</span>
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-3 tabular-nums">
                              {commentsCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => togglePostComments(post.id)}
                                  className="hover:underline"
                                >
                                  {commentsCount} {commentsCount === 1 ? 'comentário' : 'comentários'}
                                </button>
                              )}
                              {sharesCount > 0 && (
                                <span>
                                  {sharesCount} {sharesCount === 1 ? 'partilha' : 'partilhas'}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Action Buttons */}
                        <div className="mx-3 border-t border-[#E4E6EB] py-1 flex items-center justify-between">
                          <div className="grid grid-cols-3 flex-1 gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleLike(post.id)}
                              aria-label="Adoro"
                              title="Adoro"
                              className={`h-10 rounded-lg flex items-center justify-center transition-colors active:scale-95 ${
                                isLiked
                                  ? 'text-[#E41E3F] bg-red-50/70'
                                  : 'text-[#65676B] hover:bg-[#F0F2F5]'
                              }`}
                            >
                              <Heart size={20} strokeWidth={2} fill={isLiked ? '#E41E3F' : 'none'} className={isLiked ? 'text-[#E41E3F]' : ''} />
                            </button>

                            <button
                              type="button"
                              onClick={() => togglePostComments(post.id)}
                              aria-label="Comentar"
                              title="Comentar"
                              className={`h-10 rounded-lg flex items-center justify-center transition-colors active:scale-95 ${
                                expandedPostComments[post.id]
                                  ? 'text-[#1877F2] bg-[#E7F3FF]/60'
                                  : 'text-[#65676B] hover:bg-[#F0F2F5]'
                              }`}
                            >
                              <MessageCircle size={20} strokeWidth={2} />
                            </button>

                            <button
                              type="button"
                              onClick={() => openShareSheet({
                                targetId: post.id,
                                targetType: 'post',
                                title: post.content.substring(0, 50) + (post.content.length > 50 ? '...' : ''),
                                authorName,
                                thumbnail: post.image_url || undefined
                              })}
                              aria-label="Partilhar"
                              title="Partilhar"
                              className="h-10 rounded-lg flex items-center justify-center gap-2 text-[13px] font-semibold text-[#65676B] hover:bg-[#F0F2F5] transition-colors active:scale-95"
                            >
                              <Share2 size={18} strokeWidth={2} />
                              <span>Partilhar</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(post.id)}
                            className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                              isBookmarked ? 'text-[#1877F2] bg-[#E7F3FF]/70' : 'text-[#65676B] hover:bg-[#F0F2F5]'
                            }`}
                            aria-label={isBookmarked ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
                            aria-pressed={Boolean(isBookmarked)}
                          >
                            <RealBookmarkIcon size={19} active={Boolean(isBookmarked)} />
                          </button>
                        </div>

                        {/* Inline Threaded Comments & Replies */}
                        <AnimatePresence>
                          {expandedPostComments[post.id] && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="px-4 py-3 border-t border-[#E4E6EB] bg-[#F0F2F5]/40 space-y-3"
                            >
                              <ThreadedCommentsList
                                comments={postComments[post.id] || []}
                                user={user}
                                onRequireAuth={onRequireAuth}
                                onSelectUser={onSelectUser}
                                onAddReply={(parentId, text) => handleReplyPostComment(post.id, parentId, text)}
                                loading={Boolean(loadingPostComments[post.id])}
                                emptyText={t('home.post_comments_empty')}
                                maxHeightClass="max-h-96 overflow-y-auto pr-1"
                              />

                              <form onSubmit={(e) => handleAddPostComment(post.id, e)} className="flex gap-2">
                                <input
                                  type="text"
                                  placeholder={user ? t('home.post_comment_placeholder') : t('home.post_comment_auth')}
                                  value={commentInputs[post.id] || ''}
                                  onChange={(e) => setCommentInputs(prev => ({ ...prev, [post.id]: e.target.value }))}
                                  disabled={!user}
                                  className="flex-1 bg-[#F0F2F5] focus:bg-white border border-[#E4E6EB] focus:border-[#1877F2] rounded-full px-4 py-2 text-xs outline-none transition-colors"
                                />
                                <button
                                  type="submit"
                                  disabled={!user || !commentInputs[post.id]?.trim()}
                                  aria-label={t('home.post_comment_btn') || 'Enviar'}
                                  title={t('home.post_comment_btn') || 'Enviar'}
                                  className="w-9 h-9 rounded-full bg-[#1877F2] hover:bg-[#0866D1] text-white flex items-center justify-center shrink-0 disabled:opacity-50"
                                >
                                  <Send size={15} />
                                </button>
                              </form>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </article>
                      {postIdx === 0 && renderRecommendedUsersCard('feed-rec-users')}
                      {inlineSuggestion && renderVerticalSuggestionCard(inlineSuggestion, `feed-${postIdx}`)}
                    </React.Fragment>
                    );
                  })}

                  {filteredPosts.length < 2 && shuffledSuggestions.length > 0 && (
                    <div className="space-y-3">
                      {filteredPosts.length === 0 && renderRecommendedUsersCard('fallback-rec-users')}
                      {shuffledSuggestions.slice(0, 6).map((item, idx) =>
                        renderVerticalSuggestionCard(item, `fallback-${idx}`)
                      )}
                    </div>
                  )}

                  {(hasMorePosts || feedType === 'posts' || feedType === 'communities') && (
                    <div className="py-3 flex justify-center">
                      <button
                        type="button"
                        onClick={handleLoadMorePosts}
                        disabled={loadingMorePosts}
                        className="px-6 py-2.5 rounded-lg bg-white border border-[#E4E6EB] hover:bg-[#F0F2F5] text-xs font-semibold text-[#1877F2] transition-colors disabled:opacity-50"
                      >
                        {loadingMorePosts ? 'A carregar...' : 'Carregar mais publicações'}
                      </button>
                    </div>
                  )}
                </>
              ) : (feedType === 'posts' || feedType === 'communities') && !loadingPosts ? (
                <div className="py-16 text-center bg-white rounded-xl border border-[#E4E6EB]">
                  <MessageCircle size={34} className="text-[#65676B]/40 mx-auto mb-2" />
                  <p className="text-sm text-[#65676B]">
                    {feedType === 'communities'
                      ? 'Ainda não há publicações de grupos carregadas.'
                      : 'Ainda não há publicações na rede.'}
                  </p>
                </div>
              ) : (feedType === 'all' || feedType === 'ideas') && (
                <div className="space-y-3">
                  {feedType === 'all' && renderRecommendedUsersCard('empty-rec-users')}
                  {shuffledSuggestions.length > 0 && feedType === 'all' && (
                    <div className="space-y-3">
                      {shuffledSuggestions.slice(0, 6).map((item, idx) =>
                        renderVerticalSuggestionCard(item, `ideas-sug-${idx}`)
                      )}
                    </div>
                  )}
                  {ideas.length === 0 && posts.length === 0 ? (
                    <div className="py-16 text-center bg-white rounded-xl border border-[#E4E6EB]">
                      <Lightbulb size={40} className="text-[#65676B]/40 mx-auto mb-3" />
                      <p className="text-[#65676B] text-sm">{t('home.feed_empty')}</p>
                      <button
                        type="button"
                        onClick={() => setCurrentTab('create')}
                        className="mt-4 bg-[#1877F2] hover:bg-[#0866D1] text-white px-5 py-2.5 rounded-lg text-xs font-semibold"
                      >
                        {t('create.share_idea_btn')}
                      </button>
                    </div>
                  ) : (
                    ideas.map((idea) => (
                      <article
                        key={idea.id}
                        className="bg-white border-y sm:border border-[#E4E6EB] sm:rounded-xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)] group cursor-pointer"
                        onClick={() => onSelectPost(idea)}
                      >
                        <div className="flex flex-col sm:flex-row gap-4">
                          <div className="sm:w-44 aspect-video sm:aspect-square bg-[#F0F2F5] rounded-xl overflow-hidden shrink-0">
                            {idea.image_url ? (
                              <img src={idea.image_url} alt={idea.title} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-[#E7F3FF]">
                                <RealIdeaBulbIcon size={40} />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 flex flex-col justify-between min-w-0">
                            <div>
                              <div className="flex items-center gap-2 mb-1.5">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-[#1877F2]">
                                  {idea.category}
                                </span>
                                <span className="text-xs text-[#65676B]">
                                  · {new Date(idea.created_at || '').toLocaleDateString('pt-AO')}
                                </span>
                              </div>
                              <h3 className="text-lg font-bold text-[#1C1E21] group-hover:text-[#1877F2] transition-colors mb-1.5 leading-snug">
                                {idea.title}
                              </h3>
                              <p className="text-[#65676B] text-sm line-clamp-3 leading-relaxed mb-3">
                                <LinkifiedText text={idea.description} />
                              </p>
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-[#E4E6EB]">
                              <div className="flex items-center gap-2 min-w-0">
                                <StoryRingAvatar
                                  userId={idea.user_id}
                                  avatarUrl={idea.profiles?.avatar_url}
                                  name={idea.profiles?.full_name || 'Membro Konecta'}
                                  sizeClass="w-8 h-8"
                                  imageSize={40}
                                  fallbackTextClass="text-[#1877F2] bg-[#E7F3FF] font-bold text-xs"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (idea.user_id) onSelectUser(idea.user_id);
                                  }}
                                />
                                <div className="min-w-0">
                                  <span className="text-xs font-bold text-[#1C1E21] block truncate">{idea.profiles?.full_name || 'Membro Konecta'}</span>
                                  <span className="text-[10px] text-[#65676B] block">{idea.profiles?.province || idea.province || 'Angola'}</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onVoteIdea(idea.id);
                                  }}
                                  aria-label="Adoro"
                                  title="Adoro"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#E41E3F] hover:bg-red-50 transition-colors"
                                >
                                  <RealHeartEmblemIcon size={18} active />
                                  <span className="tabular-nums">{idea.votes_count || 0}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectPost(idea);
                                  }}
                                  aria-label="Comentar"
                                  title="Comentar"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#65676B] hover:bg-[#F0F2F5]"
                                >
                                  <MessageCircle size={16} />
                                  <span>{ideaCommentCounts[idea.id] ?? (idea.comments_count || 0)}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openShareSheet({
                                      targetId: idea.id,
                                      targetType: 'idea',
                                      title: idea.title,
                                      authorName: idea.profiles?.full_name || 'Membro Konecta',
                                      thumbnail: idea.image_url || undefined
                                    });
                                  }}
                                  aria-label="Partilhar"
                                  title="Partilhar"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#65676B] hover:bg-[#F0F2F5]"
                                >
                                  <Share2 size={16} />
                                  <span>{(idea.shares_count || 0) + (ideaShareDelta[idea.id] || 0)}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT DESKTOP SIDEBAR */}
          <aside className="hidden lg:block sticky top-20 space-y-4">
            {/* Challenges Card */}
            <section className="bg-white rounded-xl border border-[#E4E6EB] p-4 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#1C1E21]">{t('home.challenges_featured') || 'Desafios em Destaque'}</h3>
                <button
                  type="button"
                  onClick={() => setCurrentTab('challenges')}
                  className="text-xs font-semibold text-[#1877F2] hover:underline"
                >
                  Ver todos
                </button>
              </div>
              <div className="space-y-2">
                {challenges.length === 0 ? (
                  <p className="text-xs text-[#65676B]">{t('home.challenges_empty')}</p>
                ) : (
                  challenges.slice(0, 3).map(chal => (
                    <button
                      key={chal.id}
                      type="button"
                      onClick={() => setCurrentTab('challenges')}
                      className="w-full text-left p-3 rounded-xl bg-[#F0F2F5]/70 hover:bg-[#F0F2F5] border border-[#E4E6EB] transition-colors"
                    >
                      <span className="text-[10px] font-bold text-[#1877F2] uppercase tracking-wider block mb-0.5">{chal.category}</span>
                      <h4 className="font-bold text-[#1C1E21] line-clamp-1 text-xs mb-0.5">{chal.title}</h4>
                      <p className="text-[11px] text-[#65676B] line-clamp-2">{chal.description}</p>
                    </button>
                  ))
                )}
              </div>
            </section>

            {/* Other Konecta Platforms */}
            <KonectaCompanyPlatforms variant="card" />

            {/* Clean Network Summary */}
            <section className="bg-white rounded-xl border border-[#E4E6EB] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#65676B] mb-3">
                {t('home.stats_title') || 'Atividade na Rede'}
              </h3>
              <div className="grid grid-cols-2 gap-y-3 gap-x-4 pt-1 border-t border-[#E4E6EB]">
                <div className="pt-2">
                  <span className="text-lg font-extrabold text-[#1877F2] block tabular-nums">{posts.length}</span>
                  <span className="text-[11px] text-[#65676B] font-medium">{t('home.stats_posts') || 'Publicações'}</span>
                </div>
                <div className="pt-2">
                  <span className="text-lg font-extrabold text-[#1877F2] block tabular-nums">{ideas.length}</span>
                  <span className="text-[11px] text-[#65676B] font-medium">{t('home.stats_ideas') || 'Ideias'}</span>
                </div>
                <div className="pt-2 border-t border-[#E4E6EB]">
                  <span className="text-lg font-extrabold text-[#123B83] block tabular-nums">{challenges.length}</span>
                  <span className="text-[11px] text-[#65676B] font-medium">{t('home.stats_challenges') || 'Desafios'}</span>
                </div>
                <div className="pt-2 border-t border-[#E4E6EB]">
                  <span className="text-lg font-extrabold text-[#123B83] block tabular-nums">
                    {new Set([...ideas.map(i => i.province), ...posts.map(p => p.profiles?.province)].filter(Boolean)).size || 1}
                  </span>
                  <span className="text-[11px] text-[#65676B] font-medium">{t('home.stats_provinces') || 'Províncias'}</span>
                </div>
              </div>
            </section>
          </aside>

        </div>
      </div>

      {/* Story viewing is handled globally by StoryViewerModal */}

      {/* Music Track Picker Modal */}
      <MusicTrackPickerModal
        isOpen={showMusicModal}
        onClose={() => setShowMusicModal(false)}
        onSelectTrack={(track, snippet) => {
          const startMs = snippet?.startMs ?? 0;
          const endMs = snippet?.endMs ?? null;
          setNewPostMusic({
            ...track,
            music_start_ms: startMs,
            music_end_ms: endMs,
          } as any);
          setNewPostMusicSnippet({ startMs, endMs });
        }}
        selectedTrackId={newPostMusic?.id}
      />

      <ModernPublishProgressModal
        isOpen={publishing}
        progress={uploadProgress > 0 ? uploadProgress : undefined}
        isDone={postSuccess}
        title="A criar publicação..."
        subtitle="A preparar e publicar o teu conteúdo para a comunidade."
      />
    </div>
  );
};
