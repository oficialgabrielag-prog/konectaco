import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Profile, Idea, Post, Follow, Story } from '../types';
import { d1Client } from '../lib/d1Client';
import { cldImage } from '../lib/cloudinary';
import { getPublicAppUrl, shareContent } from '../lib/share';
import { useT } from '../i18n/LanguageContext';
import { useUI } from '../context/UIContext';
import { UserBadge } from '../components/UserBadges';
import { PinchZoomImage } from '../components/PinchZoomImage';
import { SwipeBackContainer } from '../components/SwipeBackContainer';
import { subscribeCommentRecorded, subscribeShareRecorded } from '../lib/engagement';
import { useStories, isStoryWithin24Hours } from '../context/StoriesContext';
import { StoryRingAvatar } from '../components/StoryRingAvatar';
import {
  ArrowLeft,
  Search,
  MoreVertical,
  MapPin,
  MessageSquare,
  Share2,
  Play,
  Volume2,
  Lightbulb,
  LayoutGrid,
  Check,
  Plus,
  X
} from 'lucide-react';

interface PublicProfileProps {
  userId: string;
  currentUser: any;
  onOpenAuth: () => void;
  onSelectIdea: (idea: Idea) => void;
  onBack: () => void;
  onSelectUser?: (userId: string) => void;
  onOpenFullscreenPost?: (post: any) => void;
  onMessageUser?: (targetProfile: Profile) => void;
}

type PublicProfileTab = 'publicacoes' | 'ideias' | 'fotografias' | 'videos';

export const PublicProfile: React.FC<PublicProfileProps> = ({
  userId,
  currentUser,
  onOpenAuth,
  onSelectIdea,
  onBack,
  onSelectUser,
  onOpenFullscreenPost,
  onMessageUser
}) => {
  const t = useT();
  const { showToast } = useUI();
  const { getUserStories, openStoryList } = useStories();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [resolvedUserId, setResolvedUserId] = useState<string>(userId);
  const [userIdeas, setUserIdeas] = useState<Idea[]>([]);
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [userStories, setUserStories] = useState<Story[]>([]);

  const [followersList, setFollowersList] = useState<Follow[]>([]);
  const [followingList, setFollowingList] = useState<Follow[]>([]);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [showFollowModal, setShowFollowModal] = useState<'followers' | 'following' | null>(null);

  const [startingChat, setStartingChat] = useState(false);
  const [activeTab, setActiveTab] = useState<PublicProfileTab>('publicacoes');
  const [loading, setLoading] = useState(true);
  const [showPhotoModal, setShowPhotoModal] = useState(false);

  const [showSearchBar, setShowSearchBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMenu, setShowMenu] = useState(false);

  useEffect(() => {
    if (userId) {
      loadPublicProfileData();
    }
  }, [userId, currentUser]);

  useEffect(() => {
    const unsubComments = subscribeCommentRecorded(({ targetType, targetId, totalCount, delta }) => {
      if (targetType === 'post') {
        setUserPosts((prev) =>
          prev.map((p) =>
            p.id === targetId
              ? {
                  ...p,
                  comments_count:
                    typeof totalCount === 'number'
                      ? Math.max(0, totalCount)
                      : Math.max(0, (p.comments_count || 0) + delta)
                }
              : p
          )
        );
      }
    });
    const unsubShares = subscribeShareRecorded(({ targetType, targetId, delta }) => {
      if (targetType === 'post') {
        setUserPosts((prev) =>
          prev.map((p) =>
            p.id === targetId
              ? { ...p, shares_count: Math.max(0, (p.shares_count || 0) + delta) }
              : p
          )
        );
      }
    });
    return () => {
      unsubComments();
      unsubShares();
    };
  }, []);

  const loadPublicProfileData = async () => {
    setLoading(true);
    try {
      const d1Profile = await d1Client.profiles.get(userId);
      const loadedProfile = d1Profile.data?.data || null;
      const targetUuid = loadedProfile?.user_id || loadedProfile?.id || userId;
      setProfile(loadedProfile);
      setResolvedUserId(targetUuid);

      const [d1Ideas, d1Posts, d1Stories, d1Followers, d1Following] = await Promise.all([
        d1Client.ideas.list(30, targetUuid),
        d1Client.posts.list(60, targetUuid),
        d1Client.stories.list(40).catch(() => ({ data: [] })),
        d1Client.profiles.getFollowers(targetUuid),
        d1Client.profiles.getFollowing(targetUuid)
      ]);

      setUserIdeas(d1Ideas.data?.data || d1Ideas.data || []);
      setUserPosts(d1Posts.data?.data || d1Posts.data || []);

      const storiesArr: Story[] = d1Stories?.data?.data || d1Stories?.data || [];
      setUserStories(
        (Array.isArray(storiesArr) ? storiesArr : []).filter(
          (s) => (s.author_id === targetUuid || s.author_id === userId) && isStoryWithin24Hours(s)
        )
      );

      const followers = d1Followers.data?.data || [];
      const following = d1Following.data?.data || [];
      setFollowersList(followers);
      setFollowingList(following);
      setFollowersCount(followers.length);
      setFollowingCount(following.length);

      if (currentUser) {
        setIsFollowing(followers.some((f: any) => (f.id || f.user_id) === currentUser.id));
      } else {
        setIsFollowing(false);
      }
    } catch (err: any) {
      console.warn('Aviso ao carregar perfil público:', err?.message || err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleFollow = async () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (currentUser.id === resolvedUserId || followLoading) return;

    setFollowLoading(true);
    const nextState = !isFollowing;
    setIsFollowing(nextState);
    setFollowersCount((prev) => (nextState ? prev + 1 : Math.max(0, prev - 1)));

    try {
      const res = await d1Client.profiles.toggleFollow(resolvedUserId, nextState);
      if (res && res.success === false) {
        setIsFollowing(!nextState);
        setFollowersCount((prev) => (nextState ? Math.max(0, prev - 1) : prev + 1));
      } else {
        showToast(nextState ? 'Agora segues este membro!' : 'Deixaste de seguir.', 'info');
      }
    } catch (err: any) {
      console.warn('Aviso ao atualizar seguidor:', err?.message || err);
    } finally {
      setFollowLoading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (startingChat) return;
    setStartingChat(true);
    try {
      await d1Client.messages.startConversation(resolvedUserId);
      if (profile && onMessageUser) {
        onMessageUser(profile);
      }
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível abrir o chat agora.', 'error');
    } finally {
      setStartingChat(false);
    }
  };

  const handleShareProfile = async () => {
    const fullName = profile?.full_name || profile?.display_name || 'Utilizador';
    const res = await shareContent({
      title: t('profile.share_title').replace('{name}', fullName),
      text: profile?.bio || t('profile.share_text').replace('{name}', fullName),
      url: `${getPublicAppUrl()}/u/${userId}`
    });
    if (res.message) {
      showToast(res.message, res.copied || res.shared ? 'success' : 'info');
    }
  };

  const handleBlockUser = async () => {
    setShowMenu(false);
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    try {
      const res = await d1Client.blocks.blockUser(resolvedUserId);
      if (res.error) throw new Error(res.error);
      showToast('Utilizador bloqueado.', 'info');
      onBack();
    } catch {
      showToast('Não foi possível bloquear este utilizador.', 'error');
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const photoPosts = useMemo(
    () =>
      userPosts.filter((p) => {
        if (!p.image_url) return false;
        if (!normalizedQuery) return true;
        return (p.content || p.body || '').toLowerCase().includes(normalizedQuery);
      }),
    [userPosts, normalizedQuery]
  );

  const videoItems = useMemo(() => {
    const videoPosts = userPosts
      .filter((p) =>
        (p.post_media || []).some(
          (m) => m.media_type === 'video' || /\.(mp4|mov|webm)($|\?)/i.test(m.media_url || '')
        )
      )
      .map((p) => ({
        kind: 'post' as const,
        id: p.id,
        thumbnailUrl: p.image_url || null,
        videoUrl:
          (p.post_media || []).find((m) => m.media_type === 'video')?.media_url || null,
        caption: p.content || p.body || 'Vídeo',
        raw: p
      }));
    if (!normalizedQuery) return videoPosts;
    return videoPosts.filter((item) => item.caption.toLowerCase().includes(normalizedQuery));
  }, [userPosts, normalizedQuery]);

  const filteredPosts = useMemo(() => {
    if (!normalizedQuery) return userPosts;
    return userPosts.filter(
      (p) =>
        (p.content || p.body || '').toLowerCase().includes(normalizedQuery) ||
        (p.music_track?.title || '').toLowerCase().includes(normalizedQuery)
    );
  }, [userPosts, normalizedQuery]);

  const filteredIdeas = useMemo(() => {
    if (!normalizedQuery) return userIdeas;
    return userIdeas.filter(
      (i) =>
        i.title.toLowerCase().includes(normalizedQuery) ||
        i.description.toLowerCase().includes(normalizedQuery)
    );
  }, [userIdeas, normalizedQuery]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="animate-spin rounded-full h-9 w-9 border-2 border-[#1877ed] border-t-transparent" />
      </div>
    );
  }

  const fullName = profile?.full_name || profile?.display_name || 'Utilizador';
  const avatarUrl = profile?.avatar_url;
  const usernameHandle = profile?.username || fullName.replace(/\s+/g, '').toLowerCase();
  const locationText = [profile?.province, profile?.municipality].filter(Boolean).join(', ');
  const contextStories = getUserStories(resolvedUserId);
  const activeStoriesList = (userStories.length > 0 ? userStories : contextStories).filter((s) =>
    isStoryWithin24Hours(s)
  );
  const hasStories = activeStoriesList.length > 0;
  const totalPostsCount = userPosts.length + userIdeas.length;

  const tabs: Array<{ id: PublicProfileTab; label: string }> = [
    { id: 'publicacoes', label: 'Publicações' },
    { id: 'ideias', label: 'Ideias' },
    { id: 'fotografias', label: 'Fotografias' },
    { id: 'videos', label: 'Vídeos' }
  ];

  const isEmptyCurrentTab =
    (activeTab === 'publicacoes' && filteredPosts.length === 0) ||
    (activeTab === 'ideias' && filteredIdeas.length === 0) ||
    (activeTab === 'fotografias' && photoPosts.length === 0) ||
    (activeTab === 'videos' && videoItems.length === 0);

  return (
    <SwipeBackContainer onBack={onBack} className="bg-white text-[#172033] min-h-screen w-full pb-24 overflow-x-hidden">
      <main className="max-w-4xl mx-auto bg-white min-h-screen border-x border-[#edf0f4]/60">
        {/* Top Bar */}
        <div className="h-16 flex items-center justify-between px-4 sm:px-5 border-b border-[#edf0f4] bg-white relative">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-[#202938] hover:bg-[#f0f3f8] transition-colors"
          >
            <ArrowLeft size={23} />
          </button>

          <strong className="text-[#1877ed] text-[22px] font-extrabold tracking-[-0.7px]">
            KONECTA
          </strong>

          <div className="flex items-center gap-1 relative">
            <button
              type="button"
              onClick={() => setShowSearchBar((prev) => !prev)}
              aria-label="Pesquisar"
              className="w-10 h-10 rounded-full flex items-center justify-center text-[#202938] hover:bg-[#f0f3f8] transition-colors"
            >
              <Search size={20} />
            </button>
            <button
              type="button"
              onClick={() => setShowMenu((prev) => !prev)}
              aria-label="Mais opções"
              className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-[#202938] hover:bg-[#f0f3f8] transition-colors"
            >
              <MoreVertical size={20} />
            </button>

            {showMenu && (
              <div
                className="absolute right-0 top-12 z-30 w-48 bg-white rounded-xl border border-[#edf0f4] shadow-lg py-1.5"
                onMouseLeave={() => setShowMenu(false)}
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    handleShareProfile();
                  }}
                  className="w-full text-left px-4 py-2.5 text-xs font-semibold text-[#172033] hover:bg-[#f7f9fc]"
                >
                  Partilhar perfil
                </button>
                {currentUser && currentUser.id !== resolvedUserId && (
                  <button
                    type="button"
                    onClick={handleBlockUser}
                    className="w-full text-left px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    Bloquear utilizador
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {showSearchBar && (
          <div className="px-4 py-2.5 bg-[#f7f9fc] border-b border-[#edf0f4] flex items-center gap-2">
            <Search size={16} className="text-[#687386] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Pesquisar nas publicações de ${fullName}...`}
              className="w-full bg-transparent text-sm text-[#172033] outline-none"
              autoFocus
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[#687386] hover:text-[#172033]"
                aria-label="Limpar pesquisa"
              >
                <X size={16} />
              </button>
            )}
          </div>
        )}

        {/* Profile Overview */}
        <section className="px-5 pt-7 pb-5 bg-white">
          <div className="flex items-center gap-4 sm:gap-5">
            <div
              onClick={() => {
                if (hasStories) {
                  openStoryList(activeStoriesList, 0);
                } else if (avatarUrl) {
                  setShowPhotoModal(true);
                }
              }}
              role={hasStories || avatarUrl ? 'button' : undefined}
              className={`w-[90px] h-[90px] sm:w-[112px] sm:h-[112px] shrink-0 relative rounded-full p-1 ${
                hasStories
                  ? 'bg-[conic-gradient(#f9a825,#ff315f,#a400ed,#1877ed,#f9a825)] cursor-pointer'
                  : 'bg-[#e9eef5]'
              } ${avatarUrl && !hasStories ? 'cursor-pointer' : ''}`}
            >
              {avatarUrl ? (
                <img
                  src={cldImage(avatarUrl, { w: 400 }) || avatarUrl}
                  alt={fullName}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (avatarUrl && e.currentTarget.src !== avatarUrl) {
                      e.currentTarget.src = avatarUrl;
                    }
                  }}
                  className="w-full h-full rounded-full object-cover border-[3px] border-white block"
                />
              ) : (
                <div className="w-full h-full rounded-full bg-[#edf5ff] text-[#1877ed] border-[3px] border-white flex items-center justify-center text-3xl font-extrabold uppercase">
                  {fullName.charAt(0)}
                </div>
              )}

              {hasStories && (
                <span className="absolute w-[15px] h-[15px] bg-[#1877ed] border-[3px] border-white rounded-full right-0.5 bottom-1.5" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-[21px] sm:text-[25px] font-extrabold text-[#172033] leading-tight truncate">
                  {fullName}
                </h1>
                {profile?.is_verified && (
                  <span
                    className="bg-[#1877ed] text-white text-[11px] w-[19px] h-[19px] inline-flex justify-center items-center rounded-full shrink-0"
                    title="Perfil verificado"
                  >
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
                <UserBadge profile={profile} size="sm" showLabel={false} showPlan={true} />
              </div>

              <p className="mt-1 text-sm text-[#687386] truncate">@{usernameHandle}</p>

              {locationText && (
                <p className="mt-1 text-sm text-[#687386] flex items-center gap-1">
                  <MapPin size={14} className="text-[#1877ed] shrink-0" />
                  <span className="truncate">{locationText}</span>
                </p>
              )}
            </div>
          </div>

          {hasStories && (
            <button
              type="button"
              onClick={() => openStoryList(activeStoriesList, 0)}
              className="mt-3 ml-1 bg-[#edf5ff] hover:bg-[#e0eeff] text-[#1877ed] px-3.5 py-2 rounded-full text-xs font-semibold transition-colors"
            >
              Ver Stories ({activeStoriesList.length})
            </button>
          )}

          {profile?.bio && (
            <p className="my-5 text-[#333e50] text-[15px] leading-[1.6] whitespace-pre-line">
              {profile.bio}
            </p>
          )}

          {/* 3-Column Stats */}
          <div className="grid grid-cols-3 text-center my-6">
            <button
              type="button"
              onClick={() => setShowFollowModal('followers')}
              className="flex flex-col items-center gap-1 hover:opacity-80 transition-opacity"
            >
              <strong className="text-[22px] text-[#153c78] font-extrabold tabular-nums">
                {followersCount}
              </strong>
              <span className="text-xs text-[#737d8d]">Seguidores</span>
            </button>

            <button
              type="button"
              onClick={() => setShowFollowModal('following')}
              className="flex flex-col items-center gap-1 border-l border-[#e4e8ef] hover:opacity-80 transition-opacity"
            >
              <strong className="text-[22px] text-[#153c78] font-extrabold tabular-nums">
                {followingCount}
              </strong>
              <span className="text-xs text-[#737d8d]">A seguir</span>
            </button>

            <div className="flex flex-col items-center gap-1 border-l border-[#e4e8ef]">
              <strong className="text-[22px] text-[#153c78] font-extrabold tabular-nums">
                {totalPostsCount}
              </strong>
              <span className="text-xs text-[#737d8d]">Publicações</span>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex items-center gap-2.5">
            {currentUser?.id !== resolvedUserId && (
              <>
                <button
                  type="button"
                  onClick={handleToggleFollow}
                  disabled={followLoading}
                  className={`flex-[1.1] h-[47px] rounded-[13px] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 border transition-colors ${
                    isFollowing
                      ? 'bg-[#edf1f6] text-[#34445c] border-[#edf1f6] hover:bg-[#e2e7ef]'
                      : 'bg-[#1877ed] text-white border-[#1877ed] hover:bg-[#1365d0]'
                  }`}
                >
                  {isFollowing ? <Check size={16} /> : <Plus size={16} />}
                  <span>{isFollowing ? 'A seguir' : 'Seguir'}</span>
                </button>

                {onMessageUser && (
                  <button
                    type="button"
                    onClick={handleSendMessage}
                    disabled={startingChat}
                    className="flex-1 h-[47px] rounded-[13px] bg-[#eef5ff] hover:bg-[#dfecff] text-[#1754a5] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <MessageSquare size={16} />
                    <span>{startingChat ? 'A abrir...' : 'Mensagem'}</span>
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={handleShareProfile}
              aria-label="Partilhar perfil"
              className={`${
                currentUser?.id === resolvedUserId ? 'flex-1 gap-2' : 'w-[47px] shrink-0'
              } h-[47px] rounded-[13px] bg-white hover:bg-[#f7f9fc] border border-[#e2e7ef] text-[#1877ed] inline-flex items-center justify-center transition-colors`}
            >
              <Share2 size={20} />
              {currentUser?.id === resolvedUserId && (
                <span className="text-sm font-semibold">Partilhar perfil</span>
              )}
            </button>
          </div>
        </section>

        {/* Sticky Tabs */}
        <nav
          aria-label="Separadores do perfil"
          className="flex overflow-x-auto scrollbar-hide border-y border-[#edf0f4] bg-white sticky top-0 z-10"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-max py-4 px-3.5 text-sm border-b-[3px] transition-colors ${
                  isActive
                    ? 'text-[#1877ed] font-bold border-[#1877ed]'
                    : 'text-[#788292] font-medium border-transparent hover:text-[#172033]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Content Grid / Empty State */}
        {isEmptyCurrentTab ? (
          <div className="text-center py-16 px-4 text-[#778396]">
            <LayoutGrid className="w-9 h-9 text-[#1877ed] mx-auto mb-3 opacity-80" />
            <strong className="block text-base text-[#25344b]">Sem conteúdos ainda</strong>
            <p className="text-[13px] mt-1">As publicações aparecerão aqui.</p>
          </div>
        ) : (
          <>
            {activeTab === 'publicacoes' && (
              <section className="grid grid-cols-3 gap-[3px] p-[3px]">
                {filteredPosts.map((post) => {
                  const postText = post.content || post.body || '';
                  const hasVideo = (post.post_media || []).some(
                    (m) => m.media_type === 'video' || /\.(mp4|mov|webm)($|\?)/i.test(m.media_url || '')
                  );
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => onOpenFullscreenPost?.(post)}
                      className="relative aspect-square overflow-hidden bg-[#f0f3f8] group text-left"
                    >
                      {post.image_url ? (
                        <img
                          src={cldImage(post.image_url, { w: 450 }) || post.image_url}
                          alt={postText || 'Publicação'}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#eef5ff] to-[#f7f9fc] p-2.5 flex flex-col justify-between border border-[#edf0f4]">
                          <p className="text-[11px] sm:text-xs font-medium text-[#172033] line-clamp-4 leading-snug">
                            {postText || post.music_track?.title || 'Publicação'}
                          </p>
                          {(post.music_track || post.audio_url) && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1877ed]">
                              <Volume2 size={12} />
                              <span className="truncate">{post.music_track?.title || 'Áudio'}</span>
                            </span>
                          )}
                        </div>
                      )}

                      {hasVideo && (
                        <span className="absolute right-2 top-2 w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center">
                          <Play size={12} fill="currentColor" />
                        </span>
                      )}
                      {!hasVideo && (post.music_track || post.audio_url) && post.image_url && (
                        <span className="absolute right-2 top-2 w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center">
                          <Volume2 size={12} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </section>
            )}

            {activeTab === 'fotografias' && (
              <section className="grid grid-cols-3 gap-[3px] p-[3px]">
                {photoPosts.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => onOpenFullscreenPost?.(post)}
                    className="relative aspect-square overflow-hidden bg-[#f0f3f8] group"
                  >
                    <img
                      src={cldImage(post.image_url!, { w: 450 }) || post.image_url}
                      alt={post.content || 'Fotografia'}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </button>
                ))}
              </section>
            )}

            {activeTab === 'videos' && (
              <section className="grid grid-cols-3 gap-[3px] p-[3px]">
                {videoItems.map((item) => (
                  <button
                    key={`${item.kind}-${item.id}`}
                    type="button"
                    onClick={() => {
                      onOpenFullscreenPost?.(item.raw);
                    }}
                    className="relative aspect-square overflow-hidden bg-[#172033] group"
                  >
                    {item.thumbnailUrl ? (
                      <img
                        src={cldImage(item.thumbnailUrl, { w: 450 }) || item.thumbnailUrl}
                        alt={item.caption}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#153c78] to-[#0b1f44] text-white/80 p-2 text-center">
                        <span className="text-[11px] font-medium line-clamp-3">{item.caption}</span>
                      </div>
                    )}
                    <span className="absolute right-2 top-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center">
                      <Play size={13} fill="currentColor" />
                    </span>
                  </button>
                ))}
              </section>
            )}

            {activeTab === 'ideias' && (
              <section className="divide-y divide-[#edf0f4]">
                {filteredIdeas.map((idea) => (
                  <button
                    key={idea.id}
                    type="button"
                    onClick={() => onSelectIdea(idea)}
                    className="w-full text-left p-4 sm:p-5 hover:bg-[#f7f9fc] transition-colors flex items-start gap-3.5"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#edf5ff] text-[#1877ed] flex items-center justify-center shrink-0">
                      <Lightbulb size={19} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px] font-bold text-[#1877ed] uppercase tracking-wide">
                        <span>{idea.category}</span>
                        {idea.province && (
                          <>
                            <span>·</span>
                            <span className="text-[#687386]">{idea.province}</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[#172033] mt-0.5 line-clamp-1">
                        {idea.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#687386] mt-1 line-clamp-2 leading-relaxed">
                        {idea.description}
                      </p>
                    </div>
                  </button>
                ))}
              </section>
            )}
          </>
        )}
      </main>

      {/* Story viewing is handled globally by StoryViewerModal */}

      {/* Followers / Following Modal */}
      <AnimatePresence>
        {showFollowModal && (
          <div
            onClick={() => setShowFollowModal(null)}
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#edf0f4] pb-3">
                <h3 className="text-lg font-bold text-[#172033]">
                  {showFollowModal === 'followers' ? 'Seguidores' : 'A seguir'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowFollowModal(null)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[#687386] hover:text-[#172033]"
                >
                  <X size={22} />
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2">
                {(showFollowModal === 'followers' ? followersList : followingList).length === 0 ? (
                  <p className="text-xs text-[#737d8d] text-center py-8">{t('profile.follow_empty')}</p>
                ) : (
                  (showFollowModal === 'followers' ? followersList : followingList).map((item: any) => {
                    const personId = item.id || item.user_id || item.profiles?.id;
                    const p = item.profiles || item;
                    return (
                      <div
                        key={item.id || personId}
                        onClick={() => {
                          setShowFollowModal(null);
                          if (personId && onSelectUser) onSelectUser(personId);
                        }}
                        className="p-3 bg-[#f7f9fc] hover:bg-[#eef5ff] rounded-xl flex items-center gap-3 cursor-pointer transition-colors"
                      >
                        <StoryRingAvatar
                          userId={personId}
                          avatarUrl={p?.avatar_url}
                          name={p?.full_name || p?.display_name || p?.username || 'Membro Konecta'}
                          sizeClass="w-10 h-10"
                          imageSize={40}
                          openStoryOnClick={false}
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-[#172033] truncate">
                            {p?.full_name || p?.display_name || p?.username || 'Membro Konecta'}
                          </p>
                          <p className="text-[11px] text-[#687386]">{p?.province || 'Angola'}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Fullscreen Profile Photo Viewer */}
      <AnimatePresence>
        {showPhotoModal && avatarUrl && (
          <div
            onClick={() => setShowPhotoModal(false)}
            className="fixed inset-0 z-[80] bg-black/90 flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setShowPhotoModal(false)}
              className="fixed top-4 right-4 z-[85] w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
              aria-label="Fechar foto"
            >
              <X size={24} />
            </button>
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl h-[82vh] flex items-center justify-center">
              <PinchZoomImage
                src={cldImage(avatarUrl, { w: 1600 }) || avatarUrl}
                fallbackSrc={avatarUrl}
                alt={fullName}
                mode="viewer"
                className="w-full h-full flex items-center justify-center"
                imgClassName="max-w-full max-h-full object-contain rounded-lg"
              />
            </div>
          </div>
        )}
      </AnimatePresence>
    </SwipeBackContainer>
  );
};
