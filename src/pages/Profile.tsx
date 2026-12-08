import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Idea, Project, Post, Follow } from '../types';
import { uploadToCloudinary, cldAvatar, cldImage } from '../lib/cloudinary';
import { d1Client } from '../lib/d1Client';
import { useT } from '../i18n/LanguageContext';
import { UserBadge } from '../components/UserBadges';
import { useUI } from '../context/UIContext';
import { EditPostModal } from '../components/EditPostModal';
import { PinchZoomImage } from '../components/PinchZoomImage';
import { getPublicAppUrl, shareContent } from '../lib/share';
import { PostAudioPlayer } from '../components/PostAudioPlayer';
import { LikeButton } from '../components/LikeButton';
import { subscribeCommentRecorded, subscribeShareRecorded } from '../lib/engagement';
import { useStories } from '../context/StoriesContext';
import { StoryRingAvatar } from '../components/StoryRingAvatar';
import { PostMusicSoundOverlay } from '../components/PostMusicSoundOverlay';
import { supabase } from '../lib/supabaseClient';
import { PromotePostButton } from '../components/PromotePostButton';
import { ensurePromotionBackingPost } from '../lib/promotionHelper';
import { ModernPublishProgressModal } from '../components/ModernPublishProgressModal';
import { LinkifiedText, DetectedLinkCards } from '../components/LinkifiedText';
import {
  Camera,
  Pencil,
  Share2,
  ImagePlus,
  X,
  Trash2,
  Heart,
  MessageCircle,
  Lightbulb,
  FolderOpen,
  Bookmark,
  BookOpen,
  MapPin,
  ExternalLink
} from 'lucide-react';

interface ProfileProps {
  user: any;
  onOpenAuth: () => void;
  userIdeas: Idea[];
  userProjects: Project[];
  onUpdateProfile: (updated: any) => void;
  onIdeaCreated: () => void;
  onDeleteIdea: (id: string) => void;
  onImageClick?: (url: string) => void;
  onOpenFullscreenPost?: (post: any) => void;
  onSelectUser?: (userId: string) => void;
  onSelectBook?: (bookId: string) => void;
  onSelectIdea?: (idea: Idea) => void;
  onNavigateTab?: (tab: string) => void;
  onOpenLikes?: (post: Post) => void;
}

type FavFilter = 'all' | 'posts' | 'books' | 'ideas';

export const Profile: React.FC<ProfileProps> = ({
  user,
  onOpenAuth,
  userIdeas,
  userProjects,
  onUpdateProfile,
  onIdeaCreated,
  onDeleteIdea,
  onImageClick,
  onOpenFullscreenPost,
  onSelectUser,
  onSelectBook,
  onSelectIdea,
  onOpenLikes,
}) => {
  const t = useT();
  const { showToast, openShareSheet } = useUI();
  const { hasActiveStory, openUserStories } = useStories();
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [newPostText, setNewPostText] = useState('');
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [pendingImagePreview, setPendingImagePreview] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'posts' | 'ideas' | 'projects' | 'bookmarks'>('posts');
  const [favFilter, setFavFilter] = useState<FavFilter>('all');

  // Owner Data states
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [favorites, setFavorites] = useState<{ posts: Post[]; books: any[]; ideas: Idea[] }>({
    posts: [],
    books: [],
    ideas: []
  });
  const [loadingBookmarks, setLoadingBookmarks] = useState(false);

  // Social stats (Followers & Following)
  const [followers, setFollowers] = useState<Follow[]>([]);
  const [following, setFollowing] = useState<Follow[]>([]);
  const [showFollowModal, setShowFollowModal] = useState<'followers' | 'following' | null>(null);
  const [showPhotoModal, setShowPhotoModal] = useState(false);

  // Edit Profile Modal
  const [profileData, setProfileData] = useState<any>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editProvince, setEditProvince] = useState('Luanda');
  const [editMunicipality, setEditMunicipality] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleItemSaved = (updatedItem: any) => {
    if (updatedItem.title !== undefined) {
      onIdeaCreated();
    } else {
      setUserPosts(prev => prev.map(p => (p.id === updatedItem.id ? { ...p, ...updatedItem } : p)));
    }
  };

  useEffect(() => {
    if (user) {
      fetchUserPosts();
      fetchFollowData();
      fetchAllFavorites();
      initEditProfileForm();
    }
  }, [user]);

  useEffect(() => {
    const onFavUpdated = () => {
      if (user) fetchAllFavorites();
    };
    const onPostsUpdated = () => {
      if (user) fetchUserPosts();
    };
    const unsubComment = subscribeCommentRecorded(({ targetType, targetId, totalCount, delta }) => {
      if (targetType === 'post') {
        setUserPosts(prev =>
          prev.map(p =>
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
    const unsubShare = subscribeShareRecorded(({ targetType, targetId, delta }) => {
      if (targetType === 'post') {
        setUserPosts(prev =>
          prev.map(p =>
            p.id === targetId
              ? { ...p, shares_count: Math.max(0, (p.shares_count || 0) + delta) }
              : p
          )
        );
      }
    });

    window.addEventListener('konecta-favorites-updated', onFavUpdated);
    window.addEventListener('konecta-posts-updated', onPostsUpdated);
    return () => {
      window.removeEventListener('konecta-favorites-updated', onFavUpdated);
      window.removeEventListener('konecta-posts-updated', onPostsUpdated);
      unsubComment();
      unsubShare();
    };
  }, [user]);

  const initEditProfileForm = async () => {
    try {
      const d1Res = await d1Client.profiles.get(user.id);
      if (d1Res.data?.data) {
        const profile = d1Res.data.data;
        setProfileData(profile);
        setEditFullName(profile.full_name || user.user_metadata?.full_name || user.full_name || '');
        setEditBio(profile.bio || '');
        setEditProvince(profile.province || 'Luanda');
        setEditMunicipality(profile.municipality || '');
      } else {
        setProfileData(user);
        setEditFullName(user.user_metadata?.full_name || user.full_name || '');
      }
    } catch (err: any) {
      console.warn('Aviso ao carregar perfil:', err?.message || err);
    }
  };

  const fetchUserPosts = async () => {
    setLoadingPosts(true);
    try {
      const { data } = await d1Client.posts.list(60, user.id);
      setUserPosts(data?.data || []);
    } catch (err: any) {
      console.warn('Aviso ao carregar posts:', err?.message || err);
    } finally {
      setLoadingPosts(false);
    }
  };

  const handleToggleOwnPostLike = async (post: Post) => {
    if (!user) return;
    const currentlyLiked = Boolean(post.is_liked);
    setUserPosts(prev =>
      prev.map(p =>
        p.id === post.id
          ? {
              ...p,
              is_liked: !currentlyLiked,
              likes_count: currentlyLiked ? Math.max(0, (p.likes_count || 1) - 1) : (p.likes_count || 0) + 1
            }
          : p
      )
    );
    try {
      await d1Client.posts.toggleLike(post.id, currentlyLiked);
    } catch {}
  };

  const fetchAllFavorites = async () => {
    setLoadingBookmarks(true);
    try {
      const detailed = await d1Client.favorites.listDetailed();
      setFavorites({
        posts: detailed.posts || [],
        books: detailed.books || [],
        ideas: detailed.ideas || []
      });
    } catch (err: any) {
      console.warn('Aviso ao carregar favoritos:', err?.message || err);
    } finally {
      setLoadingBookmarks(false);
    }
  };

  const fetchFollowData = async () => {
    try {
      const [d1Followers, d1Following] = await Promise.all([
        d1Client.profiles.getFollowers(user.id),
        d1Client.profiles.getFollowing(user.id)
      ]);
      setFollowers(d1Followers.data?.data || []);
      setFollowing(d1Following.data?.data || []);
    } catch (err: any) {
      console.warn('Aviso ao carregar seguidores:', err?.message || err);
    }
  };

  const handleRemoveFavorite = async (type: 'post' | 'book' | 'idea', id: string) => {
    await d1Client.favorites.toggle(type, id, true);
    setFavorites(prev => ({
      ...prev,
      posts: type === 'post' ? prev.posts.filter(p => p.id !== id) : prev.posts,
      books: type === 'book' ? prev.books.filter(b => b.id !== id) : prev.books,
      ideas: type === 'idea' ? prev.ideas.filter(i => i.id !== id) : prev.ideas
    }));
    showToast('Removido de Meus Favoritos.', 'info');
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUploading(true);
    try {
      const url = await uploadToCloudinary(file, undefined, { kind: 'avatar', userId: user.id });
      await d1Client.profiles.update(user.id, { avatar_url: url });
      onUpdateProfile({ ...user.user_metadata, avatar_url: url });
      onIdeaCreated();
      fetchUserPosts();
      showToast(t('profile.update_photo_success'), 'success');
    } catch (err: any) {
      console.warn('Aviso ao atualizar fotografia de perfil:', err?.message || err);
      showToast(err?.message || t('profile.update_photo_err'), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (pendingImagePreview) URL.revokeObjectURL(pendingImagePreview);
    setPendingImage(file);
    setPendingImagePreview(URL.createObjectURL(file));
  };

  const handlePublish = async () => {
    if ((!newPostText.trim() && !pendingImage) || !user || publishing) return;

    setPublishing(true);
    try {
      let imageUrl = '';
      if (pendingImage) {
        imageUrl = await uploadToCloudinary(pendingImage, undefined, { kind: 'post', userId: user.id });
      }

      const res = await d1Client.posts.create({
        content: newPostText.trim(),
        image_url: imageUrl || undefined
      });

      if (res.error) {
        showToast(res.error.message || t('profile.publish_err'), 'error');
        setPublishing(false);
        return;
      }

      const createdPost = res.data?.data || res.data;
      if (createdPost) {
        setUserPosts(prev => [createdPost, ...prev]);
        if (res.message || createdPost.status === 'review') {
          showToast(res.message || 'Publicação enviada para revisão de segurança.', 'info');
        } else {
          showToast(t('profile.publish_success'), 'success');
        }
      }

      setNewPostText('');
      setPendingImage(null);
      if (pendingImagePreview) URL.revokeObjectURL(pendingImagePreview);
      setPendingImagePreview(null);
      fetchUserPosts();
    } catch (err: any) {
      console.warn('Aviso ao publicar post:', err?.message || err);
      showToast(err?.message || t('profile.publish_err'), 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleDeletePost = async (id: string) => {
    try {
      const res = await d1Client.posts.delete(id);
      if (res?.error) throw new Error(typeof res.error === 'string' ? res.error : res.error.message || t('profile.delete_post_err'));
      setUserPosts(prev => prev.filter(p => p.id !== id));
      showToast(t('profile.delete_post_success'), 'success');
    } catch (err: any) {
      console.warn('Aviso ao eliminar post:', err?.message || err);
      showToast(err?.message || t('profile.delete_post_err'), 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || savingProfile) return;

    setSavingProfile(true);
    try {
      await d1Client.profiles.update(user.id, {
        full_name: editFullName.trim(),
        bio: editBio.trim() || null,
        province: editProvince,
        municipality: editMunicipality.trim() || null
      });

      onUpdateProfile({
        ...user.user_metadata,
        full_name: editFullName.trim(),
        province: editProvince,
        municipality: editMunicipality.trim()
      });

      setShowEditModal(false);
      onIdeaCreated();
      showToast(t('profile.save_success'), 'success');
    } catch (err: any) {
      console.warn('Aviso ao guardar perfil:', err?.message || err);
      showToast(err?.message || t('profile.save_err'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto py-32 px-6 text-center">
        <h2 className="text-2xl font-bold mb-4 text-konecta-navy uppercase tracking-tighter">{t('profile.title')}</h2>
        <p className="text-gray-500 mb-8 text-sm">{t('profile.login_hint')}</p>
        <button onClick={onOpenAuth} className="btn-primary w-full text-xs py-3.5 min-h-[44px]">{t('profile.login_btn')}</button>
      </div>
    );
  }

  const avatarUrl = user.user_metadata?.avatar_url || user.avatar_url;
  const fullName = editFullName || user.user_metadata?.full_name || user.full_name || 'Membro Konecta';
  const usernameHandle = profileData?.username || user.email?.split('@')[0] || 'membro';
  const totalFavorites =
    favorites.posts.length + favorites.books.length + favorites.ideas.length;

  return (
    <div className="bg-konecta-bg min-h-screen pb-24">
      {/* OWNER PROFILE HEADER — Clean White Surface, Full-Area Photo (No Circle / No Fake Blue Cover) */}
      <section className="bg-white border-b border-gray-100">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-4">
          <div className="flex flex-col md:flex-row md:items-stretch gap-5 sm:gap-6 pb-5 sm:pb-6">
            {/* Full-Area Profile Photo (no circle, no blue backdrop) */}
            <div className={`w-full md:w-[360px] lg:w-[400px] h-52 sm:h-72 md:h-[340px] rounded-2xl overflow-hidden bg-gray-100 shrink-0 relative group ${
              hasActiveStory(user.id) ? 'ring-3 ring-[#1877F2] ring-offset-2' : ''
            }`}>
              {avatarUrl ? (
                <img
                  src={cldImage(avatarUrl, { w: 1200 }) || avatarUrl}
                  alt={fullName}
                  referrerPolicy="no-referrer"
                  onClick={() => setShowPhotoModal(true)}
                  onError={(e) => {
                    if (avatarUrl && e.currentTarget.src !== avatarUrl) {
                      e.currentTarget.src = avatarUrl;
                    }
                  }}
                  className="w-full h-full object-cover object-[50%_22%] cursor-zoom-in transition-transform duration-500 group-hover:scale-[1.02]"
                  loading="eager"
                  decoding="async"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-6xl font-black text-konecta-navy/25 bg-gray-100 uppercase select-none">
                  {fullName.charAt(0)}
                </div>
              )}
              {uploading && (
                <div className="absolute inset-0 bg-konecta-navy/60 flex items-center justify-center">
                  <div className="w-8 h-8 border-4 border-white border-t-transparent rounded-full animate-spin" />
                </div>
              )}
              {hasActiveStory(user.id) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openUserStories(user.id);
                  }}
                  className="absolute top-3 left-3 min-h-[36px] px-3 rounded-full bg-[conic-gradient(#f9a825,#ff315f,#a400ed,#1877ed,#f9a825)] p-[2px] shadow-md"
                >
                  <span className="block px-3 py-1 rounded-full bg-white text-[#1877F2] text-xs font-bold">
                    Ver Story ativo
                  </span>
                </button>
              )}
              <label
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-3 right-3 bg-konecta-gold text-konecta-navy min-h-[44px] px-3.5 rounded-full flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-95 transition-all shadow-lg text-xs font-extrabold"
                title={t('profile.change_avatar')}
              >
                <Camera size={16} strokeWidth={2.2} />
                <span>Alterar foto</span>
                <input type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
              </label>
            </div>

            {/* Identity + Bio + Owner Actions */}
            <div className="flex-1 flex flex-col justify-between gap-5 py-1">
              <div className="space-y-2 text-center md:text-left">
                <div className="flex items-center justify-center md:justify-start gap-2 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-konecta-navy tracking-tight">{fullName}</h1>
                  <UserBadge profile={profileData} size="md" showLabel={true} showPlan={true} />
                </div>

                <p className="text-gray-500 text-xs sm:text-sm font-medium flex items-center justify-center md:justify-start gap-1.5 flex-wrap">
                  <span>@{usernameHandle}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={13} className="text-konecta-gold" />
                    {editProvince || 'Angola'}{editMunicipality ? `, ${editMunicipality}` : ''}
                  </span>
                </p>

                {editBio && (
                  <p className="text-sm text-gray-600 max-w-xl pt-1 leading-relaxed whitespace-pre-line">
                    {editBio}
                  </p>
                )}

                <div className="flex items-center justify-center md:justify-start gap-6 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowFollowModal('followers')}
                    className="min-h-[44px] text-xs font-bold text-konecta-navy hover:text-konecta-gold transition-colors inline-flex items-center gap-1.5"
                  >
                    <span className="font-black text-base tabular-nums">{followers.length}</span>
                    <span className="text-gray-400 font-semibold uppercase tracking-wider text-[10px]">{t('profile.followers')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFollowModal('following')}
                    className="min-h-[44px] text-xs font-bold text-konecta-navy hover:text-konecta-gold transition-colors inline-flex items-center gap-1.5"
                  >
                    <span className="font-black text-base tabular-nums">{following.length}</span>
                    <span className="text-gray-400 font-semibold uppercase tracking-wider text-[10px]">{t('profile.following')}</span>
                  </button>
                </div>
              </div>

              {/* Owner Toolbar */}
              <div className="flex items-center gap-2.5 flex-wrap justify-center md:justify-start pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditModal(true)}
                  className="min-h-[44px] px-5 rounded-full bg-konecta-navy hover:bg-konecta-gold text-white hover:text-konecta-navy font-bold text-xs inline-flex items-center gap-2 shadow-xs transition-all active:scale-95"
                >
                  <Pencil size={18} />
                  <span>{t('profile.edit_btn')}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await shareContent({
                      title: `${fullName} no KONECTA`,
                      text: editBio || `Conecta-te com ${fullName} na rede KONECTA Angola.`,
                      url: `${getPublicAppUrl()}/u/${user.id}`
                    });
                    if (res.message) showToast(res.message, res.copied || res.shared ? 'success' : 'info');
                  }}
                  className="min-h-[44px] min-w-[44px] px-4 rounded-full border border-gray-200 hover:border-konecta-navy bg-white text-konecta-navy text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all active:scale-95"
                  title="Partilhar o meu perfil"
                >
                  <Share2 size={20} />
                  <span className="hidden sm:inline">Partilhar</span>
                </button>
                <PromotePostButton
                  supabase={supabase}
                  targetType="writer"
                  targetId={user.id}
                  buttonLabel="Promover escritor"
                  modalTitle="Promover perfil de escritor"
                  className="min-h-[44px] rounded-full px-5"
                  benefitText={`O teu perfil de escritor (${fullName}) ganha destaque visível na página de Destaques e no rodapé da plataforma KONECTA.`}
                  ensurePostId={() =>
                    ensurePromotionBackingPost(supabase, {
                      targetType: 'writer',
                      targetId: user.id,
                      title: fullName,
                      summary: editBio || undefined,
                      imageUrl: avatarUrl || undefined,
                    })
                  }
                />
              </div>
            </div>
          </div>

          {/* Owner KPI Summary Strip */}
          <div className="grid grid-cols-4 gap-2 py-3.5 border-t border-[#E4E6EB] text-center">
            <button type="button" onClick={() => setActiveTab('posts')} className="hover:text-[#1877F2] transition-colors">
              <span className="block text-sm sm:text-base font-bold text-[#1C1E21] tabular-nums">{userPosts.length}</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#65676B]">Posts</span>
            </button>
            <button type="button" onClick={() => setActiveTab('ideas')} className="hover:text-[#1877F2] transition-colors">
              <span className="block text-sm sm:text-base font-bold text-[#1C1E21] tabular-nums">{userIdeas.length}</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#65676B]">Ideias</span>
            </button>
            <button type="button" onClick={() => setActiveTab('projects')} className="hover:text-[#1877F2] transition-colors">
              <span className="block text-sm sm:text-base font-bold text-[#1C1E21] tabular-nums">{userProjects.length}</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#65676B]">Projetos</span>
            </button>
            <button type="button" onClick={() => setActiveTab('bookmarks')} className="hover:text-[#1877F2] transition-colors">
              <span className="block text-sm sm:text-base font-bold text-[#1877F2] tabular-nums">{totalFavorites}</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#65676B]">Favoritos</span>
            </button>
          </div>

          {/* Tab Selector */}
          <div className="flex gap-6 sm:gap-8 overflow-x-auto scrollbar-hide border-t border-[#E4E6EB] pt-2">
            {[
              { id: 'posts', label: `${t('profile.posts_tab')} (${userPosts.length})` },
              { id: 'ideas', label: `${t('profile.ideas_tab')} (${userIdeas.length})` },
              { id: 'projects', label: `${t('profile.projects_tab')} (${userProjects.length})` },
              { id: 'bookmarks', label: `Meus Favoritos (${totalFavorites})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`pb-3 min-h-[44px] text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all relative ${
                  activeTab === tab.id ? 'text-[#1877F2]' : 'text-[#65676B] hover:text-[#1C1E21]'
                }`}
              >
                {tab.label}
                {activeTab === tab.id && (
                  <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#1877F2] rounded-t-full" />
                )}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* MAIN OWNER WORKSPACE */}
      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* POSTS TAB */}
        {activeTab === 'posts' && (
          <div className="space-y-6">
            {/* Quick Post Composer (Owner Only) */}
            <section className="pb-6 border-b border-gray-200/80 space-y-4">
              <textarea
                placeholder={t('profile.post_placeholder')}
                value={newPostText}
                onChange={(e) => setNewPostText(e.target.value)}
                className="w-full bg-gray-100/70 focus:bg-white border border-transparent focus:border-konecta-navy/25 rounded-2xl p-4 text-sm sm:text-base resize-none text-konecta-navy outline-none transition-colors"
                rows={3}
              />
              <DetectedLinkCards text={newPostText} composerPreview maxCards={2} />

              <AnimatePresence>
                {pendingImagePreview && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="relative inline-block"
                  >
                    <img src={pendingImagePreview} alt="Preview" className="w-24 h-24 object-cover rounded-xl shadow-sm" />
                    <button
                      type="button"
                      onClick={() => {
                        setPendingImage(null);
                        setPendingImagePreview(null);
                      }}
                      className="absolute -top-2 -right-2 bg-red-500 text-white w-8 h-8 rounded-full flex items-center justify-center shadow-lg hover:bg-red-600 transition-colors"
                    >
                      <X size={16} />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex justify-between items-center pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 min-h-[44px] text-xs sm:text-sm font-bold text-gray-600 hover:text-konecta-navy transition-colors px-3 rounded-xl hover:bg-gray-100"
                >
                  <ImagePlus size={22} className="text-konecta-gold" />
                  <span>{t('profile.add_photo')}</span>
                </button>
                <input type="file" ref={fileInputRef} accept="image/*" onChange={handlePhotoSelect} className="hidden" />
                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={publishing || (!newPostText.trim() && !pendingImage)}
                  className="btn-primary min-h-[44px] px-7 text-xs disabled:opacity-50"
                >
                  {publishing ? t('profile.publishing') : t('profile.publish_btn')}
                </button>
              </div>
            </section>

            {/* Owner Posts Feed — Visible Facebook-Style Stream */}
            <div className="space-y-4">
              {loadingPosts ? (
                <div className="flex justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-[#1877F2]" />
                </div>
              ) : userPosts.length === 0 ? (
                <div className="bg-white border border-[#E4E6EB] rounded-2xl text-center py-14 px-6">
                  <p className="text-[#65676B] text-sm">{t('profile.posts_empty')}</p>
                </div>
              ) : (
                userPosts.map((post) => {
                  const postText = post.content || (post as any).body || '';
                  const hasImage = Boolean(post.image_url);
                  return (
                    <article
                      key={post.id}
                      className="bg-white border border-[#E4E6EB] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.05)] overflow-hidden"
                    >
                      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <StoryRingAvatar
                            userId={user.id}
                            avatarUrl={avatarUrl}
                            name={fullName}
                            sizeClass="w-10 h-10"
                            imageSize={44}
                            fallbackTextClass="font-bold text-sm text-[#1877F2] bg-[#E7F3FF]"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-[15px] text-[#1C1E21] truncate">{fullName}</h4>
                              {post.status === 'review' && (
                                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                  Em revisão
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#65676B]">
                              {post.communities ? `${t('home.in')} ${post.communities.name} · ` : ''}
                              {new Date(post.created_at || '').toLocaleDateString('pt-AO')}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <PromotePostButton postId={post.id} supabase={supabase} />
                          <button
                            type="button"
                            onClick={() => setEditingItem(post)}
                            className="min-w-[40px] min-h-[40px] text-[#65676B] hover:text-[#1877F2] hover:bg-[#F0F2F5] rounded-full flex items-center justify-center transition-all"
                            title="Editar publicação"
                          >
                            <Pencil size={18} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePost(post.id)}
                            className="min-w-[40px] min-h-[40px] text-red-400 hover:text-red-600 hover:bg-red-50 rounded-full flex items-center justify-center transition-all"
                            title={t('profile.delete_post')}
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>

                      {postText && (
                        <>
                          <div
                            onClick={() => onOpenFullscreenPost?.(post)}
                            className="px-4 pb-3 text-[15px] text-[#1C1E21] leading-relaxed whitespace-pre-wrap cursor-pointer hover:text-black transition-colors"
                          >
                            <LinkifiedText text={postText} />
                          </div>
                          <DetectedLinkCards text={postText} maxCards={1} className="px-4 pb-3" />
                        </>
                      )}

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

                      {post.image_url && (
                        <div className="relative overflow-hidden max-h-[500px] bg-[#F0F2F5]">
                          <PinchZoomImage
                            src={cldImage(post.image_url, { w: 1000 }) || post.image_url}
                            fallbackSrc={post.image_url}
                            alt=""
                            mode="inline"
                            loading="eager"
                            onClick={() => (onOpenFullscreenPost ? onOpenFullscreenPost(post) : onImageClick?.(post.image_url!))}
                            className="max-h-[500px] bg-[#F0F2F5] cursor-pointer relative block w-full overflow-hidden"
                            imgClassName="w-full h-auto max-h-[500px] object-cover block"
                          />
                          {(post.music_track || post.audio_url) && (
                            <PostMusicSoundOverlay postId={post.id} />
                          )}
                        </div>
                      )}

                      {(post.likes_count || 0) > 0 && onOpenLikes && (
                        <div className="px-4 py-1.5 border-t border-[#F0F2F5] flex items-center justify-between text-xs text-[#65676B]">
                          <button
                            type="button"
                            onClick={() => onOpenLikes(post)}
                            className="inline-flex items-center gap-1.5 hover:text-[#1877F2] hover:underline font-medium transition-colors"
                          >
                            <Heart size={13} fill="#E41E3F" className="text-[#E41E3F]" />
                            <span className="tabular-nums">
                              {post.likes_count} {post.likes_count === 1 ? 'adoro' : 'adoros'} · Ver quem curtiu
                            </span>
                          </button>
                        </div>
                      )}

                      <div className="px-3 py-1.5 border-t border-[#E4E6EB] grid grid-cols-3 gap-1">
                        <div className="flex items-center justify-center">
                          <LikeButton
                            variant="feed"
                            isLiked={Boolean(post.is_liked)}
                            likesCount={post.likes_count || 0}
                            onToggle={() => handleToggleOwnPostLike(post)}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenFullscreenPost?.(post)}
                          aria-label="Comentários"
                          title="Comentários"
                          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 rounded-xl text-[13px] font-bold text-[#65676B] hover:text-[#1C1E21] hover:bg-[#F0F2F5] transition-colors"
                        >
                          <MessageCircle size={20} />
                          <span className="tabular-nums">{post.comments_count || 0}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openShareSheet({
                              targetId: post.id,
                              targetType: 'post',
                              title: postText.substring(0, 60) || `Publicação de ${fullName}`,
                              authorName: fullName,
                              thumbnail: post.image_url || undefined
                            })
                          }
                          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 rounded-xl text-[13px] font-bold text-[#65676B] hover:text-[#1C1E21] hover:bg-[#F0F2F5] transition-colors"
                        >
                          <Share2 size={18} />
                          <span className="tabular-nums">{post.shares_count || 0}</span>
                          <span className="hidden sm:inline">Partilhar</span>
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* IDEAS TAB */}
        {activeTab === 'ideas' && (
          <div className="space-y-6">
            {userIdeas.length === 0 ? (
              <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-gray-200">
                <Lightbulb className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <p className="text-gray-400 italic text-sm">{t('profile.ideas_empty')}</p>
              </div>
            ) : (
              userIdeas.map((idea) => (
                <div key={idea.id} className="card-konecta p-6 flex flex-col sm:flex-row justify-between items-start gap-4">
                  <div
                    className="space-y-2 flex-1 cursor-pointer"
                    onClick={() => (onSelectIdea ? onSelectIdea(idea) : onOpenFullscreenPost?.(idea))}
                  >
                    <span className="text-[10px] font-extrabold text-konecta-gold uppercase tracking-[0.2em]">{idea.category}</span>
                    <h3 className="text-xl font-bold text-konecta-navy hover:text-konecta-gold transition-colors">{idea.title}</h3>
                    <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">
                      <LinkifiedText text={idea.description} />
                    </p>
                    <span className="text-[11px] text-gray-400 block pt-2 tabular-nums">
                      {idea.votes_count || 0} {idea.votes_count === 1 ? 'apoio' : 'apoios'} · {new Date(idea.created_at || '').toLocaleDateString('pt-AO')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingItem(idea)}
                      className="min-w-[44px] min-h-[44px] text-gray-400 hover:text-konecta-navy hover:bg-gray-100 rounded-xl flex items-center justify-center transition-colors"
                      title="Editar ideia"
                    >
                      <Pencil size={17} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteIdea(idea.id)}
                      className="min-w-[44px] min-h-[44px] text-red-500 hover:bg-red-50 rounded-xl flex items-center justify-center transition-colors"
                      title={t('profile.delete_idea')}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* PROJECTS TAB */}
        {activeTab === 'projects' && (
          <div className="space-y-6">
            {userProjects.length === 0 ? (
              <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-gray-200">
                <FolderOpen className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <p className="text-gray-400 italic text-sm">{t('profile.projects_empty')}</p>
              </div>
            ) : (
              userProjects.map((p) => (
                <div key={p.id} className="card-konecta p-6">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-extrabold text-konecta-gold uppercase tracking-[0.2em]">{p.category}</span>
                    <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">{p.status}</span>
                  </div>
                  <h3 className="text-xl font-bold text-konecta-navy mb-2">{p.title}</h3>
                  <p className="text-xs text-gray-500 leading-relaxed">{p.description}</p>
                </div>
              ))
            )}
          </div>
        )}

        {/* UNIFIED MEUS FAVORITOS TAB (Posts, Books, Reels, Ideas) */}
        {activeTab === 'bookmarks' && (
          <div className="space-y-6">
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-1">
              {[
                { id: 'all', label: `Todos (${totalFavorites})` },
                { id: 'posts', label: `Publicações (${favorites.posts.length})` },
                { id: 'books', label: `Livros (${favorites.books.length})` },
                { id: 'ideas', label: `Ideias (${favorites.ideas.length})` }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFavFilter(f.id as FavFilter)}
                  className={`min-h-[38px] px-4 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                    favFilter === f.id
                      ? 'bg-[#1877F2] text-white'
                      : 'bg-white text-[#65676B] border border-[#E4E6EB] hover:bg-[#F0F2F5]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {loadingBookmarks ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#1877F2] border-t-transparent" />
              </div>
            ) : totalFavorites === 0 ? (
              <div className="text-center py-20 bg-white rounded-xl border border-[#E4E6EB] space-y-2">
                <Bookmark className="w-10 h-10 text-[#65676B]/40 mx-auto" />
                <p className="text-[#65676B] text-sm">{t('profile.bookmarks_empty')}</p>
                <p className="text-xs text-[#65676B]">
                  Guarda publicações, livros da biblioteca ou ideias para os encontrares aqui a qualquer momento.
                </p>
              </div>
            ) : (
              <div className="space-y-8">
                {/* SAVED BOOKS */}
                {(favFilter === 'all' || favFilter === 'books') && favorites.books.length > 0 && (
                  <section className="space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-konecta-navy flex items-center gap-2">
                      <BookOpen size={15} className="text-konecta-gold" />
                      Livros Guardados ({favorites.books.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {favorites.books.map((book) => (
                        <div
                          key={`fav-book-${book.id}`}
                          className="bg-white rounded-2xl border border-gray-100 p-4 flex gap-4 shadow-xs hover:border-konecta-gold/50 transition-all"
                        >
                          <div
                            onClick={() => onSelectBook?.(book.id)}
                            className="w-16 h-24 rounded-xl bg-slate-100 overflow-hidden shrink-0 cursor-pointer border border-gray-100 flex items-center justify-center"
                          >
                            {book.cover_url ? (
                              <img src={book.cover_url} alt={book.title} className="w-full h-full object-cover" />
                            ) : (
                              <BookOpen size={22} className="text-konecta-gold" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0 flex flex-col justify-between">
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-konecta-gold">
                                {book.genre || 'Livro Digital'}
                              </span>
                              <h4
                                onClick={() => onSelectBook?.(book.id)}
                                className="font-bold text-sm text-konecta-navy line-clamp-1 cursor-pointer hover:text-konecta-gold"
                              >
                                {book.title}
                              </h4>
                              <p className="text-[11px] text-gray-500 truncate">
                                Por {book.profiles?.full_name || 'Autor Konecta'}
                              </p>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2">
                              <button
                                type="button"
                                onClick={() => onSelectBook?.(book.id)}
                                className="min-h-[36px] px-3 rounded-lg bg-konecta-navy text-white hover:bg-konecta-gold hover:text-konecta-navy text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                              >
                                <ExternalLink size={12} />
                                <span>Abrir Livro</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveFavorite('book', book.id)}
                                className="min-w-[36px] min-h-[36px] rounded-lg text-konecta-gold hover:text-red-500 hover:bg-red-50 flex items-center justify-center transition-colors"
                                title="Remover dos favoritos"
                              >
                                <Bookmark size={16} fill="currentColor" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* SAVED IDEAS */}
                {(favFilter === 'all' || favFilter === 'ideas') && favorites.ideas.length > 0 && (
                  <section className="space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-konecta-navy flex items-center gap-2">
                      <Lightbulb size={15} className="text-konecta-gold" />
                      Ideias Guardadas ({favorites.ideas.length})
                    </h3>
                    <div className="space-y-3">
                      {favorites.ideas.map((idea) => (
                        <div
                          key={`fav-idea-${idea.id}`}
                          className="card-konecta p-5 flex items-start justify-between gap-4"
                        >
                          <div
                            onClick={() => (onSelectIdea ? onSelectIdea(idea) : onOpenFullscreenPost?.(idea))}
                            className="space-y-1 cursor-pointer flex-1 min-w-0"
                          >
                            <span className="text-[10px] font-extrabold text-konecta-gold uppercase tracking-wider">
                              {idea.category || 'Ideia'}
                            </span>
                            <h4 className="font-bold text-base text-konecta-navy hover:text-konecta-gold transition-colors">
                              {idea.title}
                            </h4>
                            <p className="text-xs text-gray-500 line-clamp-2">
                              <LinkifiedText text={idea.description} />
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFavorite('idea', idea.id)}
                            className="min-w-[40px] min-h-[40px] rounded-xl text-konecta-gold hover:text-red-500 hover:bg-red-50 flex items-center justify-center shrink-0"
                            title="Remover dos favoritos"
                          >
                            <Bookmark size={17} fill="currentColor" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* SAVED POSTS */}
                {(favFilter === 'all' || favFilter === 'posts') && favorites.posts.length > 0 && (
                  <section className="space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-konecta-navy flex items-center gap-2">
                      <Bookmark size={15} className="text-konecta-gold" />
                      Publicações Guardadas ({favorites.posts.length})
                    </h3>
                    <div className="divide-y divide-gray-200/80">
                      {favorites.posts.map((post) => (
                        <article key={`fav-post-${post.id}`} className="py-6 first:pt-2">
                          <div className="flex items-center justify-between gap-3 mb-3">
                            <div
                              onClick={() => ((post as any).author_id || post.user_id) && onSelectUser?.((post as any).author_id || post.user_id!)}
                              className="flex items-center gap-3 cursor-pointer"
                            >
                              <div className="w-10 h-10 rounded-full bg-gray-100 overflow-hidden shrink-0">
                                {post.profiles?.avatar_url ? (
                                  <img
                                    src={cldAvatar(post.profiles.avatar_url, 40)}
                                    alt=""
                                    className="w-full h-full object-cover"
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-xs font-bold text-gray-400">
                                    {(post.profiles?.full_name || 'U').charAt(0)}
                                  </div>
                                )}
                              </div>
                              <div>
                                <h4 className="font-bold text-sm text-konecta-navy hover:text-konecta-gold transition-colors">
                                  {post.profiles?.full_name || 'Membro Konecta'}
                                </h4>
                                <p className="text-[11px] text-gray-400 font-bold uppercase tracking-wider">
                                  {post.profiles?.province || 'Angola'}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveFavorite('post', post.id)}
                              className="min-w-[44px] min-h-[44px] rounded-xl text-konecta-gold hover:text-red-500 hover:bg-red-50 flex items-center justify-center"
                              title="Remover dos favoritos"
                            >
                              <Bookmark size={21} fill="currentColor" />
                            </button>
                          </div>
                          <p
                            onClick={() => onOpenFullscreenPost?.(post)}
                            className="text-sm sm:text-[15px] text-gray-700 leading-relaxed whitespace-pre-wrap cursor-pointer"
                          >
                            <LinkifiedText text={post.content} />
                          </p>
                          <DetectedLinkCards text={post.content} maxCards={1} compact className="mt-2" />
                          {post.image_url && (
                            <img
                              src={cldImage(post.image_url, { w: 900 })}
                              alt=""
                              onClick={() => onOpenFullscreenPost?.(post)}
                              className="mt-4 rounded-2xl max-h-96 w-full object-cover bg-gray-100 cursor-pointer"
                              loading="lazy"
                            />
                          )}
                        </article>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Edit Profile Modal */}
      <AnimatePresence>
        {showEditModal && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-konecta-navy/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <h3 className="text-xl font-bold text-konecta-navy">{t('profile.edit_modal_title')}</h3>
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-gray-400 hover:text-konecta-navy"
                >
                  <X size={24} />
                </button>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-konecta-navy uppercase tracking-wider mb-1">
                    {t('profile.full_name')}
                  </label>
                  <input
                    type="text"
                    required
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-konecta-navy uppercase tracking-wider mb-1">
                    {t('profile.bio')}
                  </label>
                  <textarea
                    rows={3}
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    placeholder={t('profile.bio_placeholder')}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-konecta-navy uppercase tracking-wider mb-1">
                      {t('create.province')}
                    </label>
                    <select
                      value={editProvince}
                      onChange={(e) => setEditProvince(e.target.value)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
                    >
                      {[
                        'Luanda', 'Benguela', 'Huambo', 'Huíla', 'Cabinda', 'Uíge',
                        'Malanje', 'Namibe', 'Zaire', 'Cuanza Sul', 'Cuanza Norte',
                        'Bié', 'Moxico', 'Cunene', 'Quando Cubango', 'Lunda Norte',
                        'Lunda Sul', 'Bengo'
                      ].map(prov => (
                        <option key={prov} value={prov}>{prov}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-konecta-navy uppercase tracking-wider mb-1">
                      {t('profile.municipality')}
                    </label>
                    <input
                      type="text"
                      value={editMunicipality}
                      onChange={(e) => setEditMunicipality(e.target.value)}
                      placeholder={t('profile.municipality_placeholder')}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="min-h-[44px] px-4 text-xs font-bold text-gray-500 hover:text-konecta-navy"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile || !editFullName.trim()}
                    className="btn-primary min-h-[44px] px-6 text-xs"
                  >
                    {savingProfile ? t('profile.saving') : t('profile.save_btn')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Followers / Following Modal */}
      <AnimatePresence>
        {showFollowModal && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-konecta-navy/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <h3 className="text-lg font-bold text-konecta-navy">
                  {showFollowModal === 'followers' ? t('profile.followers') : t('profile.following')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowFollowModal(null)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-gray-400 hover:text-konecta-navy"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2">
                {(showFollowModal === 'followers' ? followers : following).length === 0 ? (
                  <p className="text-xs text-gray-400 italic text-center py-8">{t('profile.follow_empty')}</p>
                ) : (
                  (showFollowModal === 'followers' ? followers : following).map((item: any) => {
                    const personId = item.id || item.user_id || item.profiles?.id;
                    const p = item.profiles || item;
                    return (
                      <div
                        key={item.id || personId}
                        onClick={() => {
                          setShowFollowModal(null);
                          if (personId && onSelectUser) onSelectUser(personId);
                        }}
                        className="p-3 bg-gray-50 hover:bg-gray-100 rounded-xl flex items-center gap-3 cursor-pointer transition-colors"
                      >
                        <div className="w-10 h-10 rounded-full bg-gray-200 overflow-hidden shrink-0">
                          {p?.avatar_url && (
                            <img src={cldAvatar(p.avatar_url, 40)} alt="" className="w-full h-full object-cover" loading="lazy" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-konecta-navy truncate">{p?.full_name || p?.display_name || p?.username || 'Membro Konecta'}</p>
                          <p className="text-[10px] text-gray-400 font-extrabold uppercase tracking-widest">{p?.province || 'Angola'}</p>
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

      {/* Edit Post / Idea Modal */}
      {editingItem && (
        <EditPostModal
          post={editingItem}
          isOpen={!!editingItem}
          onClose={() => setEditingItem(null)}
          onSaved={handleItemSaved}
        />
      )}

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
      <ModernPublishProgressModal
        isOpen={publishing}
        subtitle="A publicar no teu perfil."
      />
    </div>
  );
};
