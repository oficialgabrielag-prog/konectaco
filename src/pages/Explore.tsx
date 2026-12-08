import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Idea, Post, Community, Profile } from '../types';
import { d1Client } from '../lib/d1Client';
import { KonectaRealtimeService } from '../lib/realtime';
import { useT } from '../context/LanguageContext';
import { useUI } from '../context/UIContext';
import { ContentMenu, PinnedFooterIndicator } from '../components/ContentMenu';
import { cldAvatar, cldImage } from '../lib/cloudinary';
import {
  LayoutGrid,
  FileText,
  Users,
  MessageCircle,
  Calendar,
  Building2,
  Landmark,
  Scale,
  PenTool,
  BookOpen,
  Rocket,
  Search,
  Send,
  Bookmark,
  Check
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { PinchZoomImage } from '../components/PinchZoomImage';
import { LikeButton } from '../components/LikeButton';
import { FollowButton } from '../components/FollowButton';
import { UserBadge } from '../components/UserBadges';
import { RealBookmarkIcon, RealCommentIcon, RealShareIcon } from '../components/RealisticIcons';
import { PostAudioPlayer } from '../components/PostAudioPlayer';
import { StoryRingAvatar } from '../components/StoryRingAvatar';
import { PostMusicSoundOverlay } from '../components/PostMusicSoundOverlay';
import { PromotePostButton } from '../components/PromotePostButton';
import { LinkifiedText, DetectedLinkCards } from '../components/LinkifiedText';

interface ExploreProps {
  ideas: Idea[];
  communities: Community[];
  projects: any[];
  onVoteIdea: (id: string) => void;
  user: any;
  onOpenAuth: () => void;
  onSelectPost: (idea: Idea) => void;
  onOpenFullscreenPost?: (post: any) => void;
  onEditPost?: (post: any) => void;
  onSelectUser?: (userId: string) => void;
  onSelectCommunity?: (id: string, slug?: string) => void;
  onSelectOrg?: (slug: string) => void;
  onSelectProject?: (projectId: string) => void;
  onOpenLikes?: (post: Post) => void;
}

export const Explore: React.FC<ExploreProps> = ({
  ideas: initialIdeas,
  communities: initialCommunities,
  projects: initialProjects,
  onVoteIdea,
  onSelectPost,
  onOpenFullscreenPost,
  onEditPost,
  onSelectUser,
  onSelectCommunity,
  onSelectOrg,
  onSelectProject,
  onOpenLikes,
  onOpenAuth,
  user,
}) => {
  const { t } = useT();
  const { openShareSheet } = useUI();
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<string>('for_you');

  // Dynamic Data Stores from Supabase
  const [profilesList, setProfilesList] = useState<Profile[]>([]);
  const [ideasData, setIdeasData] = useState<Idea[]>(initialIdeas || []);
  const [postsData, setPostsData] = useState<Post[]>([]);
  const [communitiesData, setCommunitiesData] = useState<Community[]>(initialCommunities || []);
  const [projectsData, setProjectsData] = useState<any[]>(initialProjects || []);
  const [eventsList, setEventsList] = useState<any[]>([]);
  const [orgsList, setOrgsList] = useState<any[]>([]);
  const [booksList, setBooksList] = useState<any[]>([]);

  // Pagination limit per category
  const [visibleCount, setVisibleCount] = useState<number>(20);
  const [loading, setLoading] = useState(false);
  const [userLikes, setUserLikes] = useState<Record<string, boolean>>({});
  const [followingSet, setFollowingSet] = useState<Set<string>>(new Set());
  const [favPosts, setFavPosts] = useState<Record<string, boolean>>({});
  const [favBooks, setFavBooks] = useState<Record<string, boolean>>({});
  const [favIdeas, setFavIdeas] = useState<Record<string, boolean>>({});
  const [joinedCommIds, setJoinedCommIds] = useState<Set<string>>(new Set());

  // Tab session cache with short TTL so newly approved posts appear promptly
  const tabCache = useRef<Record<string, any>>({});
  const tabCacheTimestamps = useRef<Record<string, number>>({});

  useEffect(() => {
    setVisibleCount(20);
  }, [activeTab]);

  useEffect(() => {
    const syncFavorites = () => {
      if (user?.id) {
        d1Client.favorites.listIds().then((ids: { posts: string[]; books: string[]; ideas: string[] }) => {
          const pMap: Record<string, boolean> = {};
          const bMap: Record<string, boolean> = {};
          const iMap: Record<string, boolean> = {};
          ids.posts.forEach((id: string) => { pMap[id] = true; });
          ids.books.forEach((id: string) => { bMap[id] = true; });
          ids.ideas.forEach((id: string) => { iMap[id] = true; });
          setFavPosts(pMap);
          setFavBooks(bMap);
          setFavIdeas(iMap);
        }).catch(() => {});
      } else {
        setFavPosts({});
        setFavBooks({});
        setFavIdeas({});
      }
    };

    if (user?.id) {
      d1Client.profiles.getFollowing(user.id).then((res: any) => {
        const list = res?.data?.data || res?.data || [];
        setFollowingSet(new Set(list.map((f: any) => f.id || f.user_id).filter(Boolean)));
      }).catch(() => {});
      supabase
        .from('community_members')
        .select('community_id')
        .eq('user_id', user.id)
        .then(({ data }) => {
          setJoinedCommIds(new Set((data || []).map((m: any) => m.community_id).filter(Boolean)));
        });
    } else {
      setFollowingSet(new Set());
      setJoinedCommIds(new Set());
    }
    syncFavorites();
    window.addEventListener('konecta-favorites-updated', syncFavorites);
    return () => window.removeEventListener('konecta-favorites-updated', syncFavorites);
  }, [user?.id]);

  useEffect(() => {
    const handler = setTimeout(() => {
      fetchTabData();
    }, 250);
    return () => clearTimeout(handler);
  }, [searchTerm, activeTab]);

  useEffect(() => {
    const invalidateAndRefresh = () => {
      tabCache.current = {};
      tabCacheTimestamps.current = {};
      if (document.visibilityState === 'visible') {
        fetchTabData();
      }
    };
    const unsubPosts = KonectaRealtimeService.subscribe('posts', invalidateAndRefresh);
    window.addEventListener('konecta-posts-updated', invalidateAndRefresh);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const ts = tabCacheTimestamps.current[activeTab] || 0;
        if (Date.now() - ts > 15000) {
          fetchTabData();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      unsubPosts();
      window.removeEventListener('konecta-posts-updated', invalidateAndRefresh);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [activeTab]);

  const handleTogglePostLike = async (post: Post) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const isLiked = userLikes[post.id] ?? Boolean(post.is_liked);
    setUserLikes(prev => ({ ...prev, [post.id]: !isLiked }));
    setPostsData(prev =>
      prev.map(p =>
        p.id === post.id
          ? { ...p, is_liked: !isLiked, likes_count: isLiked ? Math.max(0, (p.likes_count || 1) - 1) : (p.likes_count || 0) + 1 }
          : p
      )
    );
    try {
      await d1Client.posts.toggleLike(post.id, isLiked);
    } catch {}
  };

  const handleToggleFavorite = async (type: 'post' | 'book' | 'idea', id: string, e?: React.MouseEvent) => {
    e?.stopPropagation?.();
    if (!user) {
      onOpenAuth();
      return;
    }
    const curr =
      type === 'post' ? Boolean(favPosts[id]) : type === 'book' ? Boolean(favBooks[id]) : Boolean(favIdeas[id]);
    const setter = type === 'post' ? setFavPosts : type === 'book' ? setFavBooks : setFavIdeas;
    setter(prev => ({ ...prev, [id]: !curr }));
    try {
      await d1Client.favorites.toggle(type, id, curr);
    } catch {
      setter(prev => ({ ...prev, [id]: curr }));
    }
  };

  const handleToggleJoinComm = async (comm: Community, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (comm.owner_id === user.id) {
      onSelectCommunity?.(comm.id, comm.slug);
      return;
    }
    const isMember = joinedCommIds.has(comm.id);
    setJoinedCommIds(prev => {
      const next = new Set(prev);
      if (isMember) next.delete(comm.id);
      else next.add(comm.id);
      return next;
    });
    try {
      if (isMember) {
        await supabase.from('community_members').delete().match({ community_id: comm.id, user_id: user.id });
      } else {
        await supabase.from('community_members').insert({ community_id: comm.id, user_id: user.id, joined_at: new Date().toISOString() });
      }
    } catch {}
  };

  const handleToggleFollowUser = async (targetUserId: string) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!targetUserId || targetUserId === user.id) return;
    const currentlyFollowing = followingSet.has(targetUserId);
    const nextState = !currentlyFollowing;
    setFollowingSet(prev => {
      const next = new Set(prev);
      if (nextState) next.add(targetUserId);
      else next.delete(targetUserId);
      return next;
    });
    try {
      const res = await d1Client.profiles.toggleFollow(targetUserId, nextState);
      if (res && res.success === false) throw new Error('err');
    } catch {
      setFollowingSet(prev => {
        const reverted = new Set(prev);
        if (currentlyFollowing) reverted.add(targetUserId);
        else reverted.delete(targetUserId);
        return reverted;
      });
    }
  };

  const fetchTabData = async () => {
    const isSearching = searchTerm.trim().length >= 2;

    const cacheAgeMs = Date.now() - (tabCacheTimestamps.current[activeTab] || 0);
    if (!isSearching && tabCache.current[activeTab] && cacheAgeMs < 15000) {
      const cached = tabCache.current[activeTab];
      if (cached.ideas) setIdeasData(cached.ideas);
      if (cached.posts) setPostsData(cached.posts);
      if (cached.profiles) setProfilesList(cached.profiles);
      if (cached.communities) setCommunitiesData(cached.communities);
      if (cached.projects) setProjectsData(cached.projects);
      if (cached.events) setEventsList(cached.events);
      if (cached.orgs) setOrgsList(cached.orgs);
      if (cached.books) setBooksList(cached.books);
      return;
    }

    setLoading(true);
    try {
      if (isSearching) {
        // Server-side search across tables
        const res = await d1Client.search.global(searchTerm.trim());
        if (res.data?.data) {
          const results = res.data.data;
          setIdeasData(results.ideas || []);
          setPostsData(results.posts || []);
          setProfilesList(results.profiles || []);
          setCommunitiesData(results.communities || []);
          setEventsList(results.events || []);
        }
      } else {
        if (activeTab === 'for_you') {
          const [ideasRes, postsRes, profsRes, commsRes, orgsRes, projectsRes, eventsRes, booksRes] = await Promise.all([
            d1Client.ideas.list(20),
            d1Client.posts.list(30),
            d1Client.profiles.list(20),
            d1Client.communities.list(),
            d1Client.organizations.list().catch(() => ({ data: [] })),
            d1Client.projects.list().catch(() => ({ data: [] })),
            d1Client.events.list().catch(() => ({ data: [] })),
            d1Client.digitalLibrary.listBooks().catch(() => ({ data: [] }))
          ]);
          const ideas = ideasRes.data?.data || ideasRes.data || [];
          const posts = postsRes.data?.data || postsRes.data || [];
          const profs = profsRes.data?.data || profsRes.data || [];
          const comms = commsRes.data?.data || commsRes.data || [];
          const orgs = orgsRes.data?.data || orgsRes.data || [];
          const projs = projectsRes.data?.data || projectsRes.data || [];
          const evts = eventsRes.data?.data || eventsRes.data || [];
          const books = booksRes.data?.data || booksRes.data || [];
          setIdeasData(ideas);
          setPostsData(posts);
          setProfilesList(profs);
          setCommunitiesData(comms);
          setOrgsList(orgs);
          setProjectsData(projs);
          setEventsList(evts);
          setBooksList(books);
          tabCache.current['for_you'] = { ideas, posts, profiles: profs, communities: comms, orgs, projects: projs, events: evts, books };
          tabCacheTimestamps.current['for_you'] = Date.now();
        } else if (activeTab === 'ideas') {
          const [ideasRes, postsRes] = await Promise.all([
            d1Client.ideas.list(60),
            d1Client.posts.list(60)
          ]);
          const ideas = ideasRes.data?.data || ideasRes.data || [];
          const posts = postsRes.data?.data || postsRes.data || [];
          setIdeasData(ideas);
          setPostsData(posts);
          tabCache.current['ideas'] = { ideas, posts };
          tabCacheTimestamps.current['ideas'] = Date.now();
        } else if (activeTab === 'people' || activeTab === 'writers') {
          const res = await d1Client.profiles.list(40);
          const profs = res.data?.data || res.data || [];
          setProfilesList(profs);
          tabCache.current[activeTab] = { profiles: profs };
          tabCacheTimestamps.current[activeTab] = Date.now();
        } else if (activeTab === 'communities') {
          const res = await d1Client.communities.list();
          const comms = res.data?.data || res.data || [];
          setCommunitiesData(comms);
          tabCache.current['communities'] = { communities: comms };
          tabCacheTimestamps.current['communities'] = Date.now();
        } else if (activeTab === 'projects') {
          const res = await d1Client.projects.list();
          const projs = res.data?.data || res.data || [];
          setProjectsData(projs);
          tabCache.current['projects'] = { projects: projs };
          tabCacheTimestamps.current['projects'] = Date.now();
        } else if (activeTab === 'events') {
          const res = await d1Client.events.list();
          const evts = res.data?.data || res.data || [];
          setEventsList(evts);
          tabCache.current['events'] = { events: evts };
          tabCacheTimestamps.current['events'] = Date.now();
        } else if (activeTab === 'organizations' || activeTab === 'churches' || activeTab === 'political') {
          const res = await d1Client.organizations.list();
          const orgs = res.data?.data || res.data || [];
          setOrgsList(orgs);
          tabCache.current[activeTab] = { orgs };
          tabCacheTimestamps.current[activeTab] = Date.now();
        } else if (activeTab === 'books') {
          const res = await d1Client.digitalLibrary.listBooks();
          const books = res.data?.data || res.data || [];
          setBooksList(books);
          tabCache.current['books'] = { books };
          tabCacheTimestamps.current['books'] = Date.now();
        }
      }
    } catch (err: any) {
      console.warn('Erro ao carregar dados do Explorar:', err);
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    { id: 'for_you', label: t('explore.tab_for_you'), Icon: LayoutGrid },
    { id: 'ideas', label: t('explore.tab_ideas'), Icon: FileText },
    { id: 'people', label: t('explore.tab_people'), Icon: Users },
    { id: 'communities', label: t('explore.tab_communities'), Icon: MessageCircle },
    { id: 'events', label: t('explore.tab_events'), Icon: Calendar },
    { id: 'organizations', label: t('explore.tab_organizations'), Icon: Building2 },
    { id: 'churches', label: t('explore.tab_churches'), Icon: Landmark },
    { id: 'political', label: t('explore.tab_political'), Icon: Scale },
    { id: 'writers', label: t('explore.tab_writers'), Icon: PenTool },
    { id: 'books', label: t('explore.tab_books'), Icon: BookOpen },
    { id: 'projects', label: t('explore.tab_projects'), Icon: Rocket }
  ];

  const searchClean = searchTerm.trim().toLowerCase();

  const filteredProfiles = profilesList.filter((p) => {
    const personId = p.user_id || p.id;
    if (activeTab === 'for_you' && user?.id && personId === user.id) return false;
    return (
      !searchClean ||
      (p.full_name || p.display_name || '').toLowerCase().includes(searchClean) ||
      (p.username || '').toLowerCase().includes(searchClean)
    );
  });

  const filteredIdeas = ideasData.filter(i =>
    !searchClean || i.title?.toLowerCase().includes(searchClean) || i.description?.toLowerCase().includes(searchClean)
  );

  const filteredPosts = postsData.filter((p: any) => {
    // Vídeos são descobertos na secção Vídeos, não nas recomendações de Explorar.
    const hasVideo = Boolean(
      p.video_url || p.video?.video_url || p.video_id ||
      (Array.isArray(p.post_media) && p.post_media.some((m: any) =>
        String(m?.media_type || '').toLowerCase() === 'video'
      ))
    );
    if (hasVideo) return false;
    return !searchClean || (p.content || p.body || '').toLowerCase().includes(searchClean);
  });

  const filteredCommunities = communitiesData.filter(c =>
    !searchClean || c.name?.toLowerCase().includes(searchClean) || c.description?.toLowerCase().includes(searchClean)
  );

  const filteredOrgs = orgsList.filter(o => {
    const matchQuery = !searchClean || o.name?.toLowerCase().includes(searchClean) || o.description?.toLowerCase().includes(searchClean);
    if (activeTab === 'churches') return matchQuery && o.category === 'church';
    if (activeTab === 'political') return matchQuery && (o.category === 'political_party' || o.category === 'civic_movement');
    return matchQuery;
  });

  const filteredProjects = projectsData.filter(pr =>
    !searchClean || pr.title?.toLowerCase().includes(searchClean) || pr.description?.toLowerCase().includes(searchClean)
  );

  const filteredEvents = eventsList.filter(e =>
    !searchClean || e.title?.toLowerCase().includes(searchClean) || e.description?.toLowerCase().includes(searchClean)
  );

  const filteredBooks = booksList.filter(b =>
    !searchClean || b.title?.toLowerCase().includes(searchClean) || b.synopsis?.toLowerCase().includes(searchClean)
  );

  return (
    <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      
      {/* Header */}
      <div className="bg-white rounded-xl border border-[#E4E6EB] p-4 sm:p-5 mb-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <span className="text-[11px] font-bold text-[#1877F2] uppercase tracking-wider">{t('explore.global_discovery')}</span>
        <h1 className="text-xl sm:text-2xl font-bold text-[#1C1E21] tracking-tight mt-0.5">{t('explore.title')}</h1>
        <p className="text-[#65676B] text-xs sm:text-sm mt-1 max-w-2xl">
          {t('explore.desc')}
        </p>

        {/* Global Search Bar */}
        <div className="mt-4 relative max-w-2xl">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#65676B] pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('explore.search_placeholder')}
            className="w-full bg-[#F0F2F5] focus:bg-white border border-[#E4E6EB] rounded-full pl-10 pr-4 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-[#1877F2]"
          />
        </div>
      </div>

      {/* Categories Horizontal Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-5 scrollbar-hide">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const TabIcon = tab.Icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 border ${
                isActive
                  ? 'bg-[#1877F2] text-white border-[#1877F2]'
                  : 'bg-white text-[#1C1E21] border-[#E4E6EB] hover:bg-[#F0F2F5]'
              }`}
            >
              <TabIcon size={15} className={isActive ? 'text-white' : 'text-[#1877F2]'} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#1877F2] border-t-transparent"></div>
        </div>
      ) : (
        <div className="space-y-8">

          {/* People Section */}
          {(activeTab === 'for_you' || activeTab === 'people' || activeTab === 'writers') && filteredProfiles.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <h3 className="text-base font-bold text-konecta-navy flex items-center gap-2">
                  <Users size={18} className="text-konecta-gold" />
                  {t('explore.people_talents')}
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredProfiles.slice(0, activeTab === 'for_you' ? 6 : visibleCount).map((p) => {
                  const personId = p.user_id || p.id;
                  const isSelf = user?.id === personId;
                  return (
                    <div
                      key={personId}
                      onClick={() => onSelectUser && onSelectUser(personId)}
                      className="p-3.5 bg-white rounded-2xl border border-gray-100 shadow-xs hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <StoryRingAvatar
                          userId={personId}
                          avatarUrl={p.avatar_url}
                          name={p.full_name || p.display_name || 'Membro'}
                          sizeClass="w-11 h-11"
                          imageSize={48}
                          fallbackTextClass="font-bold text-gray-500 text-xs bg-gray-100"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <p className="font-bold text-xs text-konecta-navy truncate">{p.full_name || p.display_name || 'Membro'}</p>
                            <UserBadge profile={p} size="xs" />
                          </div>
                          <p className="text-[11px] text-gray-400 truncate">@{p.username || 'membro'}</p>
                          {p.province && <p className="text-[10px] text-konecta-gold font-semibold">{p.province}</p>}
                        </div>
                      </div>
                      {!isSelf && personId && (
                        <FollowButton
                          variant="inline"
                          isFollowing={followingSet.has(personId)}
                          onToggle={() => handleToggleFollowUser(personId)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              {activeTab !== 'for_you' && filteredProfiles.length > visibleCount && (
                <div className="text-center pt-2">
                  <button
                    onClick={() => setVisibleCount(prev => prev + 20)}
                    className="btn-primary py-2 px-6 text-xs rounded-full"
                  >
                    {t('explore.more_people')}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Ideas & Posts Section */}
          {(activeTab === 'for_you' || activeTab === 'ideas') && (filteredIdeas.length > 0 || filteredPosts.length > 0) && (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <h3 className="text-base font-bold text-konecta-navy flex items-center gap-2">
                  <FileText size={18} className="text-konecta-gold" />
                  {t('explore.publications_ideas')}
                </h3>
                {activeTab === 'for_you' && (filteredPosts.length > 6 || filteredIdeas.length > 6) && (
                  <button
                    onClick={() => setActiveTab('ideas')}
                    className="text-xs font-bold text-konecta-gold hover:text-konecta-navy transition-colors"
                  >
                    Ver tudo
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2 divide-y md:divide-y-0 divide-gray-200/80">
                {/* Community Posts */}
                {filteredPosts.slice(0, activeTab === 'for_you' ? 6 : visibleCount).map((post) => {
                  const authorId = post.user_id || (post as any).author_id;
                  const isLiked = userLikes[post.id] ?? Boolean(post.is_liked);
                  const authorName = post.profiles?.full_name || post.profiles?.display_name || 'Membro';
                  return (
                    <div
                      key={`post-${post.id}`}
                      className="py-5 border-b border-gray-200/80 transition-colors space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2.5">
                        {post.communities && (
                          <button
                            onClick={() => onSelectCommunity?.(post.communities!.id, post.communities!.slug)}
                            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-konecta-gold hover:text-konecta-navy transition-colors"
                          >
                            <Users size={13} />
                            <span>{t('home.in')} {post.communities.name}</span>
                          </button>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <div 
                            onClick={() => authorId && onSelectUser?.(authorId)}
                            className="flex items-center gap-2.5 cursor-pointer group/author min-w-0"
                          >
                            <StoryRingAvatar
                              userId={authorId}
                              avatarUrl={post.profiles?.avatar_url}
                              name={authorName}
                              sizeClass="w-9 h-9"
                              imageSize={44}
                              fallbackTextClass="text-xs font-bold text-konecta-navy bg-gray-100"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <p className="font-bold text-xs text-konecta-navy truncate group-hover/author:text-konecta-gold transition-colors">{authorName}</p>
                                <UserBadge profile={post.profiles} size="xs" />
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-[10px] text-gray-400">{new Date(post.created_at).toLocaleDateString('pt-AO')}</p>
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
                                isFollowing={followingSet.has(authorId)}
                                onToggle={() => handleToggleFollowUser(authorId)}
                              />
                            )}
                            <ContentMenu
                              targetType="post"
                              targetId={post.id}
                              isOwner={user?.id === authorId}
                              postData={{
                                content: post.body || post.content,
                                image_url: post.image_url,
                              }}
                              onDelete={() => setPostsData((prev: Post[]) => prev.filter(p => p.id !== post.id))}
                              onReport={() => {}}
                              onShare={() => openShareSheet({ targetId: post.id, targetType: 'post', title: post.body || post.content || 'Publicação', authorName, thumbnail: post.image_url })}
                            />
                          </div>
                        </div>
                        <p 
                          onClick={() => onOpenFullscreenPost ? onOpenFullscreenPost(post) : onSelectPost(post as any)}
                          className="text-xs text-gray-700 leading-relaxed whitespace-pre-wrap line-clamp-3 cursor-pointer hover:text-konecta-navy transition-colors"
                        >
                          <LinkifiedText text={post.body || post.content} />
                        </p>
                        <DetectedLinkCards text={post.body || post.content} maxCards={1} compact className="mt-2" />
                        {post.image_url && (
                          <div className="relative overflow-hidden rounded-xl mt-2">
                            <PinchZoomImage
                              src={cldImage(post.image_url, { w: 800 }) || post.image_url}
                              fallbackSrc={post.image_url}
                              alt=""
                              mode="inline"
                              loading="eager"
                              onClick={() => onOpenFullscreenPost ? onOpenFullscreenPost(post) : onSelectPost(post as any)}
                              className="cursor-pointer overflow-hidden rounded-xl relative block w-full"
                              imgClassName="w-full h-auto max-h-64 object-cover rounded-xl block"
                            />
                            {(post.music_track || post.audio_url) && (
                              <PostMusicSoundOverlay postId={post.id} />
                            )}
                          </div>
                        )}
                        {(post.music_track || post.audio_url) && (
                          <div className="mt-2">
                            <PostAudioPlayer
                              postId={post.id}
                              track={post.music_track}
                              audioUrl={post.audio_url}
                              coverUrl={post.image_url || undefined}
                              startMs={post.music_start_ms}
                              endMs={post.music_end_ms}
                              volume={post.music_volume}
                              hasImage={Boolean(post.image_url)}
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-3 mt-1 border-t border-gray-100">
                        <div className="flex items-center gap-3">
                          <LikeButton
                            variant="compact"
                            isLiked={isLiked}
                            likesCount={post.likes_count || 0}
                            onToggle={() => handleTogglePostLike(post)}
                          />
                          {(post.likes_count || 0) > 0 && onOpenLikes && (
                            <button
                              type="button"
                              onClick={() => onOpenLikes(post)}
                              className="text-xs font-semibold text-gray-500 hover:text-konecta-navy hover:underline"
                            >
                              Ver curtidas
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenFullscreenPost ? onOpenFullscreenPost(post) : onSelectPost(post as any)}
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-2 text-[13px] font-bold text-gray-500 hover:text-konecta-navy transition-colors"
                          >
                            <RealCommentIcon size={22} />
                            <span className="tabular-nums">{post.comments_count || 0}</span>
                          </button>
                        </div>
                        <div className="flex items-center gap-1 -mr-2">
                          <button
                            type="button"
                            onClick={(e) => handleToggleFavorite('post', post.id, e)}
                            aria-label={favPosts[post.id] ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
                            className={`inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl transition-colors ${
                              favPosts[post.id]
                                ? 'text-konecta-gold'
                                : 'text-gray-400 hover:text-konecta-navy hover:bg-gray-100/70'
                            }`}
                          >
                            <RealBookmarkIcon size={22} active={Boolean(favPosts[post.id])} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openShareSheet({ targetId: post.id, targetType: 'post', title: post.body || post.content || 'Publicação', authorName, thumbnail: post.image_url })}
                            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-gray-500 hover:text-konecta-navy hover:bg-gray-100/70 transition-colors"
                            aria-label="Partilhar"
                          >
                            <RealShareIcon size={21} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Ideas */}
                {filteredIdeas.slice(0, activeTab === 'for_you' ? 4 : visibleCount).map((idea) => (
                  <div
                    key={`idea-${idea.id}`}
                    onClick={() => onSelectPost(idea)}
                    className="py-5 border-b border-gray-200/80 transition-colors cursor-pointer space-y-2.5 relative group"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-extrabold text-konecta-gold uppercase tracking-wider">
                          {idea.category || 'Geral'}
                        </span>
                        <PinnedFooterIndicator targetType="idea" targetId={idea.id} />
                      </div>
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => handleToggleFavorite('idea', idea.id, e)}
                          aria-label={favIdeas[idea.id] ? 'Remover dos favoritos' : 'Guardar ideia nos favoritos'}
                          className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center transition-colors ${
                            favIdeas[idea.id] ? 'text-konecta-gold' : 'text-gray-400 hover:text-konecta-navy'
                          }`}
                        >
                          <RealBookmarkIcon size={21} active={Boolean(favIdeas[idea.id])} />
                        </button>
                        <ContentMenu
                          targetType="idea"
                          targetId={idea.id}
                          isOwner={user?.id === idea.user_id}
                          postData={{
                            title: idea.title,
                            description: idea.description,
                            image_url: idea.image_url,
                          }}
                          onDelete={() => setIdeasData((prev: Idea[]) => prev.filter(i => i.id !== idea.id))}
                          onReport={() => {}}
                          onShare={() => openShareSheet({ targetId: idea.id, targetType: 'idea', title: idea.title, authorName: idea.profiles?.full_name || 'Inovador Konecta', thumbnail: idea.image_url })}
                        />
                      </div>
                    </div>
                    <h4 className="text-sm font-bold text-konecta-navy leading-snug group-hover:text-konecta-gold transition-colors">{idea.title}</h4>
                    <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">
                      <LinkifiedText text={idea.description} />
                    </p>
                    {idea.image_url && (
                      <div className="mt-2.5 rounded-xl overflow-hidden aspect-video bg-gray-50 border border-gray-100">
                        <img 
                          src={cldImage(idea.image_url, { w: 800 })} 
                          alt="" 
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                          loading="lazy"
                          decoding="async"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {activeTab === 'ideas' && (filteredPosts.length > visibleCount || filteredIdeas.length > visibleCount || postsData.length >= 60) && (
                <div className="text-center pt-2">
                  <button
                    onClick={async () => {
                      const nextVisible = visibleCount + 20;
                      setVisibleCount(nextVisible);
                      if (nextVisible > postsData.length && postsData.length >= 60) {
                        try {
                          const res = await d1Client.posts.list(40, undefined, undefined, postsData.length);
                          const more = res.data?.data || res.data || [];
                          if (more.length > 0) {
                            setPostsData((prev: Post[]) => {
                              const ids = new Set(prev.map(p => p.id));
                              return [...prev, ...more.filter((p: Post) => !ids.has(p.id))];
                            });
                          }
                        } catch {}
                      }
                    }}
                    className="btn-primary py-2 px-6 text-xs rounded-full"
                  >
                    {t('explore.more_publications')}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Communities Section */}
          {(activeTab === 'for_you' || activeTab === 'communities') && filteredCommunities.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <h3 className="text-base font-bold text-konecta-navy flex items-center gap-2">
                  <Users size={18} className="text-konecta-gold" />
                  {t('explore.tab_communities')}
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {filteredCommunities.slice(0, activeTab === 'for_you' ? 3 : visibleCount).map((comm) => {
                  const isJoined = joinedCommIds.has(comm.id) || (user?.id && comm.owner_id === user.id);
                  return (
                    <div
                      key={comm.id}
                      onClick={() => onSelectCommunity?.(comm.id, comm.slug)}
                      className="p-4 bg-white rounded-2xl border border-gray-100 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <h4 className="text-sm font-bold text-konecta-navy">{comm.name}</h4>
                        <p className="text-xs text-gray-500 line-clamp-2">{comm.description || 'Comunidade Konecta'}</p>
                      </div>
                      <div className="flex items-center justify-end pt-2 border-t border-gray-100">
                        <button
                          type="button"
                          onClick={(e) => handleToggleJoinComm(comm, e)}
                          className={`min-h-[38px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                            isJoined
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-konecta-navy text-white hover:bg-konecta-gold hover:text-konecta-navy'
                          }`}
                        >
                          {isJoined ? (
                            <>
                              <Check size={13} strokeWidth={2.5} />
                              <span>Aderido</span>
                            </>
                          ) : (
                            <span>Aderir</span>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Organizations / Churches / Political */}
          {(activeTab === 'for_you' || activeTab === 'organizations' || activeTab === 'churches' || activeTab === 'political') && filteredOrgs.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <h3 className="text-base font-bold text-konecta-navy flex items-center gap-2">
                  <Building2 size={18} className="text-konecta-gold" />
                  {t('explore.orgs_movements')}
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {filteredOrgs.slice(0, activeTab === 'for_you' ? 3 : visibleCount).map((org) => (
                  <div
                    key={org.id}
                    onClick={() => onSelectOrg && onSelectOrg(org.slug)}
                    className="p-4 bg-white rounded-2xl border border-gray-100 shadow-xs hover:shadow-md transition-all cursor-pointer space-y-1.5"
                  >
                    <p className="text-[10px] font-extrabold text-konecta-navy uppercase tracking-wider">
                      {org.category}
                    </p>
                    <h4 className="text-sm font-bold text-konecta-navy">{org.name}</h4>
                    <p className="text-xs text-gray-500 line-clamp-2">{org.description || 'Instituição'}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Projects */}
          {(activeTab === 'for_you' || activeTab === 'projects') && filteredProjects.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <h3 className="text-base font-bold text-konecta-navy flex items-center gap-2">
                  <Rocket size={18} className="text-konecta-gold" />
                  {t('explore.tab_projects') || 'Projetos'}
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {filteredProjects.slice(0, activeTab === 'for_you' ? 3 : visibleCount).map((proj) => (
                  <div
                    key={proj.id}
                    onClick={() => onSelectProject?.(proj.id)}
                    className="p-4 bg-white rounded-2xl border border-gray-100 shadow-xs hover:shadow-md transition-all cursor-pointer space-y-1.5"
                  >
                    {proj.category && (
                      <p className="text-[10px] font-extrabold text-konecta-gold uppercase tracking-wider">
                        {proj.category}
                      </p>
                    )}
                    <h4 className="text-sm font-bold text-konecta-navy">{proj.title}</h4>
                    <p className="text-xs text-gray-500 line-clamp-2">{proj.description || 'Projeto colaborativo KONECTA'}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Events */}
          {(activeTab === 'for_you' || activeTab === 'events') && filteredEvents.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <h3 className="text-base font-bold text-konecta-navy flex items-center gap-2">
                  <Calendar size={18} className="text-konecta-gold" />
                  {t('explore.events_workshops')}
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {filteredEvents.slice(0, activeTab === 'for_you' ? 3 : visibleCount).map((evt) => (
                  <div
                    key={evt.id}
                    className="p-4 bg-white rounded-2xl border border-gray-100 shadow-xs space-y-1.5"
                  >
                    <h4 className="text-sm font-bold text-konecta-navy">{evt.title}</h4>
                    <p className="text-xs text-gray-500 line-clamp-2">{evt.description}</p>
                    {evt.event_date && (
                      <p className="text-[11px] text-konecta-gold font-medium">
                        {new Date(evt.event_date).toLocaleDateString('pt-AO')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Books */}
          {(activeTab === 'for_you' || activeTab === 'books') && filteredBooks.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <h3 className="text-base font-bold text-konecta-navy flex items-center gap-2">
                  <BookOpen size={18} className="text-konecta-gold" />
                  {t('explore.books_library')}
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {filteredBooks.slice(0, activeTab === 'for_you' ? 3 : visibleCount).map((book) => (
                  <div
                    key={book.id}
                    className="p-4 bg-white rounded-2xl border border-gray-100 shadow-xs flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <h4 className="text-sm font-bold text-konecta-navy truncate">{book.title}</h4>
                      <p className="text-xs text-gray-500 line-clamp-2">{book.synopsis || book.author}</p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleToggleFavorite('book', book.id, e)}
                      aria-label={favBooks[book.id] ? 'Remover dos favoritos' : 'Guardar livro nos favoritos'}
                      className={`shrink-0 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors ${
                        favBooks[book.id]
                          ? 'text-konecta-gold bg-amber-50'
                          : 'text-gray-400 hover:text-konecta-navy hover:bg-gray-100'
                      }`}
                    >
                      <RealBookmarkIcon size={18} active={Boolean(favBooks[book.id])} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

        </div>
      )}

    </div>
  );
};
