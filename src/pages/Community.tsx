import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Post, Profile, CommentItem } from '../types';
import { d1Client } from '../lib/d1Client';
import { uploadToCloudinary } from '../lib/cloudinary';
import { KonectaRealtimeService } from '../lib/realtime';
import { PostCardSkeleton } from '../components/Skeletons';
import { CANONICAL_POSTS } from '../lib/canonicalData';
import { PinchZoomImage } from '../components/PinchZoomImage';
import { LikeButton } from '../components/LikeButton';
import { FollowButton } from '../components/FollowButton';
import { UserBadge } from '../components/UserBadges';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  ImagePlus,
  X,
  MessageCircle,
  Bookmark,
  ShieldCheck,
  Check,
  Send
} from 'lucide-react';
import { useUI } from '../context/UIContext';
import { ContentMenu, PinnedFooterIndicator } from '../components/ContentMenu';
import { RealCommentIcon, RealBookmarkIcon } from '../components/RealisticIcons';
import { ThreadedCommentsList } from '../components/ThreadedCommentsList';
import { ModernPublishProgressModal } from '../components/ModernPublishProgressModal';
import { StoryRingAvatar } from '../components/StoryRingAvatar';
import { PostAudioPlayer } from '../components/PostAudioPlayer';
import { PostMusicSoundOverlay } from '../components/PostMusicSoundOverlay';
import { supabase } from '../lib/supabaseClient';
import { PromotePostButton } from '../components/PromotePostButton';
import { LinkifiedText, DetectedLinkCards } from '../components/LinkifiedText';

interface CommunityProps {
  user: any;
  onOpenAuth: () => void;
  onSelectUser: (userId: string) => void;
  onSelectCommunity: (communityId: string, slug?: string) => void;
  onImageClick: (url: string) => void;
}

export const Community: React.FC<CommunityProps> = ({
  user,
  onOpenAuth,
  onSelectUser,
  onSelectCommunity,
  onImageClick,
}) => {
  const { showToast, openShareSheet } = useUI();
  const [posts, setPosts] = useState<Post[]>(() => {
    try {
      const cached = localStorage.getItem('konecta_cached_posts');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((p: any) => {
            const st = String(p?.status || '').toLowerCase();
            return st !== 'removed' && st !== 'rejected' && st !== 'blocked' && st !== 'review' && st !== 'pending' && st !== 'draft';
          });
        }
      }
      return CANONICAL_POSTS;
    } catch {
      return CANONICAL_POSTS;
    }
  });
  const [activeMembers, setActiveMembers] = useState<Profile[]>([]);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMorePosts, setHasMorePosts] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [postSuccess, setPostSuccess] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [userLikes, setUserLikes] = useState<Record<string, boolean>>({});
  const [userBookmarks, setUserBookmarks] = useState<Record<string, boolean>>({});
  const [followingSet, setFollowingSet] = useState<Set<string>>(new Set());
  const [followBusyMap, setFollowBusyMap] = useState<Record<string, boolean>>({});

  // Post Comments State
  const [expandedPostComments, setExpandedPostComments] = useState<Record<string, boolean>>({});
  const [postComments, setPostComments] = useState<Record<string, CommentItem[]>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [loadingPostComments, setLoadingPostComments] = useState<Record<string, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchPosts();
    fetchActiveMembers();
    if (user?.id) {
      d1Client.profiles.getFollowing(user.id).then((res: any) => {
        const list = res?.data?.data || res?.data || [];
        setFollowingSet(new Set(list.map((f: any) => f.id || f.user_id).filter(Boolean)));
      }).catch(() => {});
      d1Client.favorites.listIds().then((ids: { posts: string[] }) => {
        const map: Record<string, boolean> = {};
        ids.posts.forEach((id: string) => { map[id] = true; });
        setUserBookmarks(map);
      }).catch(() => {});
    } else {
      setFollowingSet(new Set());
      setUserBookmarks({});
    }

    let refreshTimer: any = null;
    let lastRefreshAt = Date.now();
    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        lastRefreshAt = Date.now();
        fetchPosts();
      }, 900);
    };
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRefreshAt >= 4000) {
        lastRefreshAt = Date.now();
        fetchPosts();
      }
    };
    const unsubPosts = KonectaRealtimeService.subscribe('posts', () => {
      scheduleRefresh();
    });
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      unsubPosts();
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [user]);

  const savePostsToCache = (updatedPosts: Post[]) => {
    try {
      localStorage.setItem('konecta_cached_posts', JSON.stringify(updatedPosts.slice(0, 50)));
    } catch (e) {
      console.warn('Erro ao guardar posts na cache:', e);
    }
  };

  const fetchPosts = async () => {
    if (posts.length === 0) setLoading(true);
    try {
      const d1Res = await d1Client.posts.list(50, undefined, undefined, 0);

      const d1Posts = d1Res.data?.data || [];
      setHasMorePosts(d1Posts.length >= 50);

      if (!d1Res.error) {
        savePostsToCache(d1Posts);
        setPosts(d1Posts);
      }
    } catch (err: any) {
      console.warn('Aviso ao carregar posts:', err?.message || err);
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const d1Res = await d1Client.posts.list(30, undefined, undefined, posts.length);
      const more = (d1Res.data?.data || []) as Post[];
      if (more.length < 30) setHasMorePosts(false);
      if (more.length > 0) {
        setPosts(prev => {
          const map = new Map<string, Post>();
          prev.forEach(p => map.set(p.id, p));
          more.forEach((p: Post) => map.set(p.id, p));
          const merged = Array.from(map.values()).sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
          savePostsToCache(merged);
          return merged;
        });
      } else {
        setHasMorePosts(false);
      }
    } catch (err: any) {
      console.warn('Aviso ao carregar mais publicações:', err?.message || err);
    } finally {
      setLoadingMore(false);
    }
  };

  const fetchActiveMembers = async () => {
    try {
      const d1Res = await d1Client.profiles.list(12);
      if (d1Res.data?.data) {
        setActiveMembers(d1Res.data.data);
      }
    } catch (err: any) {
      console.warn('Aviso ao carregar membros ativos:', err?.message || err);
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        showToast('A imagem é muito grande. O limite máximo é 10MB.', 'error');
        return;
      }
      if (imagePreview) URL.revokeObjectURL(imagePreview);
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSubmitPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!content.trim() && !imageFile) {
      showToast('Escreve uma mensagem ou anexa uma imagem para publicar.', 'info');
      return;
    }
    if (publishing) return;

    setPublishing(true);
    try {
      let imageUrl = '';
      if (imageFile) {
        try {
          imageUrl = await uploadToCloudinary(imageFile, (p) => setUploadProgress(p), {
            kind: 'post',
            userId: user?.id,
          });
        } catch (imgErr: any) {
          showToast(imgErr?.message || 'Falha no envio da imagem. O texto foi preservado no editor.', 'error');
          setPublishing(false);
          return;
        }
      }

      // 1. Sync Profile to Supabase
      console.log('[Community] Syncing profile...');
      await d1Client.profiles.update(user.id, {
        full_name: user.user_metadata?.full_name || 'Membro Konecta',
        avatar_url: user.user_metadata?.avatar_url || null,
        province: user.user_metadata?.province || 'Luanda'
      }).catch((err: any) => console.warn('Aviso ao sincronizar perfil:', err));

      // 2. Insert Post to Supabase
      const d1PostRes = await d1Client.posts.create({
        content: content.trim(),
        image_url: imageUrl || undefined
      });

      if (d1PostRes.error || !d1PostRes.data) {
        throw new Error(d1PostRes.error?.message || 'Falha ao gravar publicação no sistema.');
      }

      const inserted = d1PostRes.data;

      const newPostWithProfile: Post = {
        ...inserted,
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
      setContent('');
      setImageFile(null);
      if (imagePreview) URL.revokeObjectURL(imagePreview);
      setImagePreview(null);
      setUploadProgress(0);
      setPostSuccess(true);
      await new Promise((r) => setTimeout(r, 900));
    } catch (err: any) {
      console.error('Erro ao criar post:', err?.message || err);
      showToast('Erro ao publicar no feed da comunidade. Tenta novamente.', 'error');
    } finally {
      setPublishing(false);
      setPostSuccess(false);
    }
  };

  const handleLikePost = async (postId: string) => {
    if (!user) {
      onOpenAuth();
      return;
    }

    const target = posts.find(p => p.id === postId);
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
      console.warn('Aviso ao gostar do post:', err?.message || err);
    }
  };

  const handleToggleBookmarkPost = async (postId: string) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const isBookmarked = Boolean(userBookmarks[postId]);
    setUserBookmarks(prev => ({ ...prev, [postId]: !isBookmarked }));
    try {
      await d1Client.favorites.toggle('post', postId, isBookmarked);
    } catch (err: any) {
      setUserBookmarks(prev => ({ ...prev, [postId]: isBookmarked }));
      console.warn('Aviso ao guardar publicação:', err?.message || err);
    }
  };

  const handleToggleFollowAuthor = async (authorId: string) => {
    if (!user) {
      onOpenAuth();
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
        throw new Error('Falha ao seguir');
      }
    } catch {
      setFollowingSet(prev => {
        const reverted = new Set(prev);
        if (currentlyFollowing) reverted.add(authorId);
        else reverted.delete(authorId);
        return reverted;
      });
    } finally {
      setFollowBusyMap(prev => ({ ...prev, [authorId]: false }));
    }
  };

  const togglePostComments = async (postId: string) => {
    const nextState = !expandedPostComments[postId];
    setExpandedPostComments(prev => ({ ...prev, [postId]: nextState }));
    if (nextState && !postComments[postId]) {
      // Load cached comments first
      try {
        const cached = localStorage.getItem(`konecta_post_comments_${postId}`);
        if (cached) {
          setPostComments(prev => ({ ...prev, [postId]: JSON.parse(cached) }));
        }
      } catch (e) {}
 
      // Fetch from Supabase
      setLoadingPostComments(prev => ({ ...prev, [postId]: true }));
      try {
        const d1Res = await d1Client.posts.getComments(postId);
        const d1Comments = d1Res.data?.data || [];

        if (d1Comments.length > 0) {
          setPostComments(prev => {
            const next = { ...prev, [postId]: d1Comments };
            try { localStorage.setItem(`konecta_post_comments_${postId}`, JSON.stringify(d1Comments)); } catch (e) {}
            return next;
          });
        }
      } catch (err: any) {
        console.warn('Aviso ao carregar comentários:', err?.message || err);
      } finally {
        setLoadingPostComments(prev => ({ ...prev, [postId]: false }));
      }
    }
  };

  const handleAddPostComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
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
        full_name: user.user_metadata?.full_name || 'Membro Konecta',
        avatar_url: user.user_metadata?.avatar_url || undefined,
        province: user.user_metadata?.province || 'Angola'
      }
    };

    setPostComments(prev => {
      const list = [...(prev[postId] || []), optimistic];
      try { localStorage.setItem(`konecta_post_comments_${postId}`, JSON.stringify(list)); } catch (e) {}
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
      console.warn('Comentário guardado na cache (D1 error):', err?.message || err);
    }
  };

  const handleReplyPostComment = async (postId: string, parentCommentId: string, text: string) => {
    if (!user) {
      onOpenAuth();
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
        full_name: user.user_metadata?.full_name || 'Membro Konecta',
        avatar_url: user.user_metadata?.avatar_url || undefined,
        province: user.user_metadata?.province || 'Angola'
      }
    };

    setPostComments(prev => {
      const list = [...(prev[postId] || []), optimistic];
      try { localStorage.setItem(`konecta_post_comments_${postId}`, JSON.stringify(list)); } catch (e) {}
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
      console.warn('Resposta guardada na cache (D1 error):', err?.message || err);
    }
  };

  return (
    <div className="communities-page">
      <div className="communities-content">
      
      <div className="communities-heading">
        <span className="text-[11px] font-bold text-[#1877F2] uppercase tracking-wider">Feed da Comunidade</span>
        <h1 className="mt-0.5">Publicações da Rede</h1>
        <p className="mb-0">
          Um espaço aberto para partilha rápida de novidades, perguntas, conquistas e networking em Angola.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        
        {/* Post Creator & Feed */}
        <div className="lg:col-span-8 space-y-4">
          
          <form onSubmit={handleSubmitPost} className="community-composer space-y-3">
            <div className="flex gap-3">
              <div className="w-10 h-10 rounded-full bg-[#F0F2F5] overflow-hidden shrink-0 border border-[#E4E6EB]">
                {user?.user_metadata?.avatar_url ? (
                  <img src={user.user_metadata.avatar_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-bold text-[#1877F2] bg-[#E7F3FF] uppercase text-xs">
                    {user?.user_metadata?.full_name?.charAt(0) || 'U'}
                  </div>
                )}
              </div>
              <div className="flex-1 space-y-3">
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="O que queres partilhar com a rede hoje?"
                  className="w-full bg-[#F0F2F5] focus:bg-white border border-transparent focus:border-[#1877F2] rounded-2xl px-4 py-2.5 text-sm resize-none text-[#1C1E21] outline-none transition-colors"
                  rows={3}
                />

                <AnimatePresence>
                  {imagePreview && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="relative inline-block mt-2"
                    >
                      <img src={imagePreview} alt="Preview" className="w-28 h-28 object-cover rounded-2xl border border-gray-200 shadow-xs" />
                      <button 
                        type="button"
                        onClick={() => { setImageFile(null); setImagePreview(null); }}
                        aria-label="Remover imagem"
                        className="absolute -top-2 -right-2 bg-red-500 text-white w-7 h-7 rounded-full flex items-center justify-center shadow hover:bg-red-600 transition-colors"
                      >
                        <X size={14} />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-gray-100">
              <button 
                type="button" 
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 min-h-[44px] text-xs font-bold text-gray-600 hover:text-konecta-navy transition-colors px-3 py-2 rounded-xl hover:bg-gray-100 active:scale-95"
              >
                <ImagePlus size={19} className="text-konecta-gold" />
                Imagem
              </button>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleImageSelect} 
                accept="image/*" 
                className="hidden" 
              />
              <button 
                type="submit" 
                disabled={publishing} 
                className="community-primary py-2.5 px-7 text-xs"
              >
                {publishing ? 'A Publicar...' : 'Publicar'}
              </button>
            </div>
          </form>

          {/* Posts Feed */}
          <div className="space-y-3">
            {loading && posts.length === 0 ? (
              <PostCardSkeleton count={3} />
            ) : posts.filter((p) => !(p as any).video_url && !(Array.isArray(p.post_media) && p.post_media.some((m: any) => m.media_type === 'video'))).length === 0 ? (
              <div className="text-center py-20 bg-white rounded-xl border border-[#E4E6EB]">
                <MessageCircle size={36} className="text-[#65676B]/40 mx-auto mb-2" />
                <p className="text-[#65676B] text-sm">Ainda não existem publicações na comunidade. Sê o primeiro a iniciar o diálogo!</p>
              </div>
            ) : (
              posts
                .filter((p) => !(p as any).video_url && !(Array.isArray(p.post_media) && p.post_media.some((m: any) => m.media_type === 'video')))
                .map((post) => {
                const isLiked = userLikes[post.id] ?? Boolean(post.is_liked);
                const authorId = post.user_id || (post as any).author_id;
                const isFollowingAuthor = authorId ? followingSet.has(authorId) : false;
                const authorName = post.profiles?.full_name || post.profiles?.display_name || 'Membro Konecta';
                const timeLabel = formatDistanceToNow(new Date(post.created_at), { addSuffix: true, locale: ptBR });

                return (
                  <article 
                    key={post.id}
                    className="community-post transition-colors"
                  >
                    {/* Community Context Banner */}
                    {post.communities && (
                      <div 
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCommunity(post.communities!.id, post.communities!.slug);
                        }}
                        className="mb-4 rounded-xl overflow-hidden h-24 relative cursor-pointer group/cover"
                      >
                        {post.communities.cover_url ? (
                          <img src={post.communities.cover_url} className="w-full h-full object-cover transition-transform duration-700 group-hover/cover:scale-105" alt="" />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-r from-konecta-navy to-slate-800" />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                        <div className="absolute bottom-3 left-4 sm:left-6 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-white p-0.5 border border-konecta-gold/50 shadow-lg shrink-0">
                            {post.communities.avatar_url ? (
                              <img src={post.communities.avatar_url} className="w-full h-full object-cover rounded-lg" alt="" />
                            ) : (
                              <div className="w-full h-full bg-konecta-navy rounded-lg flex items-center justify-center text-xs text-konecta-gold font-black">
                                {post.communities.name.charAt(0)}
                              </div>
                            )}
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-konecta-gold uppercase tracking-[0.2em] block mb-0.5">Publicado em</span>
                            <h4 className="text-xs sm:text-sm font-black text-white uppercase tracking-tight">{post.communities.name}</h4>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 mb-3.5">
                      <div 
                        onClick={() => authorId && onSelectUser(authorId)}
                        className="flex items-center gap-3 text-left group/author cursor-pointer min-w-0"
                      >
                        <StoryRingAvatar
                          userId={authorId}
                          avatarUrl={post.profiles?.avatar_url}
                          name={authorName}
                          sizeClass="w-11 h-11"
                          imageSize={48}
                          fallbackTextClass="font-bold text-xs text-konecta-navy bg-konecta-navy/8"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="font-bold text-sm sm:text-[15px] text-konecta-navy group-hover/author:text-konecta-gold transition-colors truncate">{authorName}</h4>
                            <UserBadge profile={post.profiles} size="xs" />
                          </div>
                          <div className="text-xs text-gray-400 font-medium flex items-center gap-1.5 flex-wrap">
                            <span>{post.profiles?.province || 'Angola'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{timeLabel}</span>
                            <PinnedFooterIndicator targetType="post" targetId={post.id} />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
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
                          onDelete={async () => {
                            await d1Client.posts.delete(post.id);
                            setPosts((prev) => prev.filter((p) => p.id !== post.id));
                            showToast('Publicação eliminada.', 'success');
                          }}
                          onReport={() => {
                            if (!user) onOpenAuth();
                            else d1Client.reports.create({ target_type: 'post', target_id: post.id, reason: 'Conteúdo reportado pelo utilizador' })
                              .then(() => showToast('Denúncia registada.', 'success'))
                              .catch(() => {});
                          }}
                          onShare={() => openShareSheet({
                            targetId: post.id,
                            targetType: 'post',
                            title: post.content ? post.content.substring(0, 50) : 'Publicação Konecta',
                            authorName,
                            thumbnail: post.image_url || undefined
                          })}
                        />
                      </div>
                    </div>

                    <div className="text-gray-800 leading-relaxed text-sm sm:text-[15px] whitespace-pre-wrap mb-4">
                      <LinkifiedText text={post.content} />
                    </div>
                    <DetectedLinkCards text={post.content} maxCards={1} className="mb-3" />

                    {(post.music_track || post.audio_url) && (
                      <div className="mb-3">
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
                      <div className="relative mb-4 rounded-xl overflow-hidden bg-gray-50 max-h-[520px]">
                        <PinchZoomImage
                          src={post.image_url}
                          fallbackSrc={post.image_url}
                          alt=""
                          mode="inline"
                          loading="eager"
                          onClick={() => onImageClick(post.image_url!)}
                          className="rounded-xl overflow-hidden bg-gray-50 max-h-[520px] cursor-pointer relative block w-full"
                          imgClassName="w-full h-auto object-cover max-h-[520px] block"
                        />
                        {(post.music_track || post.audio_url) && (
                          <PostMusicSoundOverlay postId={post.id} />
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 text-xs text-gray-500 font-medium -mb-2">
                      <div className="flex items-center gap-4">
                        <LikeButton
                          variant="feed"
                          isLiked={isLiked}
                          likesCount={post.likes_count || 0}
                          onToggle={() => handleLikePost(post.id)}
                        />

                        <button 
                          type="button"
                          onClick={() => togglePostComments(post.id)}
                          className={`inline-flex items-center gap-2 min-h-[44px] px-2.5 rounded-xl text-[13px] font-bold transition-colors active:scale-95 ${
                            expandedPostComments[post.id] 
                              ? 'text-konecta-navy bg-konecta-navy/8' 
                              : 'text-gray-600 hover:text-konecta-navy hover:bg-gray-100/80'
                          }`}
                          title="Ver e adicionar comentários"
                        >
                          <RealCommentIcon size={23} active={Boolean(expandedPostComments[post.id])} />
                          <span className="tabular-nums">{postComments[post.id]?.length ?? (post.comments_count || 0)}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleBookmarkPost(post.id)}
                        aria-label={userBookmarks[post.id] ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
                        aria-pressed={Boolean(userBookmarks[post.id])}
                        className={`inline-flex items-center justify-center min-w-[44px] min-h-[44px] -mr-2 rounded-xl transition-colors active:scale-90 ${
                          userBookmarks[post.id]
                            ? 'text-konecta-gold'
                            : 'text-gray-400 hover:text-konecta-navy hover:bg-gray-100/80'
                        }`}
                      >
                        <RealBookmarkIcon size={23} active={Boolean(userBookmarks[post.id])} />
                      </button>
                    </div>

                    {/* Expandable Comments Drawer */}
                    <AnimatePresence>
                      {expandedPostComments[post.id] && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="mt-4 pt-4 border-t border-gray-100 space-y-3"
                        >
                          <ThreadedCommentsList
                            comments={postComments[post.id] || []}
                            user={user}
                            onRequireAuth={onOpenAuth}
                            onSelectUser={onSelectUser}
                            onAddReply={(parentId, text) => handleReplyPostComment(post.id, parentId, text)}
                            loading={Boolean(loadingPostComments[post.id])}
                            emptyText="Ainda sem comentários. Sê o primeiro a comentar!"
                            maxHeightClass="max-h-96 overflow-y-auto pr-1"
                          />

                          {/* Input form */}
                          <form onSubmit={(e) => handleAddPostComment(post.id, e)} className="flex gap-2 pt-1">
                            <input 
                              type="text"
                              placeholder={user ? "Escreve um comentário..." : "Entra na tua conta para comentar..."}
                              value={commentInputs[post.id] || ''}
                              onChange={(e) => setCommentInputs(prev => ({ ...prev, [post.id]: e.target.value }))}
                              disabled={!user}
                              className="flex-1 bg-gray-50 border border-gray-200 focus:bg-white focus:border-konecta-navy rounded-full px-4 py-2 text-xs outline-none transition-all"
                            />
                            <button
                              type="submit"
                              disabled={!user || !commentInputs[post.id]?.trim()}
                              aria-label="Enviar comentário"
                              title="Enviar comentário"
                              className="w-9 h-9 rounded-full bg-[#1877F2] hover:bg-[#0866D1] text-white flex items-center justify-center shrink-0 disabled:opacity-50"
                            >
                              <Send size={15} />
                            </button>
                          </form>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </article>
                );
              })
            )}

            {hasMorePosts && posts.length > 0 && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="px-6 py-2.5 rounded-full bg-white border border-gray-200 hover:border-konecta-navy text-xs font-bold text-konecta-navy shadow-xs transition-all disabled:opacity-50"
                >
                  {loadingMore ? 'A carregar...' : 'Carregar mais publicações'}
                </button>
              </div>
            )}
          </div>

        </div>

        {/* Sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          
          <section className="bg-white rounded-xl border border-[#E4E6EB] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1877F2] mb-3">Membros Ativos</h3>
            {activeMembers.length === 0 ? (
              <p className="text-xs text-[#65676B]">Nenhum membro listado.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {activeMembers.map(m => (
                  <StoryRingAvatar
                    key={m.id}
                    userId={m.user_id || m.id}
                    avatarUrl={m.avatar_url}
                    name={m.full_name || 'Membro'}
                    sizeClass="w-10 h-10"
                    imageSize={44}
                    fallbackTextClass="text-xs font-bold text-[#1877F2] bg-[#F0F2F5]"
                    onClick={() => onSelectUser(m.id)}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="bg-white rounded-xl border border-[#E4E6EB] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1877F2] flex items-center gap-2">
              <ShieldCheck size={16} />
              Diretrizes de Convivência
            </h3>
            <ul className="space-y-2.5 text-xs text-[#65676B] leading-relaxed">
              <li className="flex items-start gap-2">
                <Check size={14} className="text-[#1877F2] shrink-0 mt-0.5" />
                <span>Partilha conteúdo construtivo e focado em soluções para Angola.</span>
              </li>
              <li className="flex items-start gap-2">
                <Check size={14} className="text-[#1877F2] shrink-0 mt-0.5" />
                <span>Respeita a diversidade de opiniões da nossa rede.</span>
              </li>
              <li className="flex items-start gap-2">
                <Check size={14} className="text-[#1877F2] shrink-0 mt-0.5" />
                <span>Anexa imagens reais dos teus projetos.</span>
              </li>
            </ul>
          </section>

        </aside>

      </div>

      </div>

      <ModernPublishProgressModal
        isOpen={publishing}
        progress={uploadProgress > 0 ? uploadProgress : undefined}
        isDone={postSuccess}
        subtitle="A preparar e publicar o teu conteúdo para a comunidade."
      />
    </div>
  );
};
