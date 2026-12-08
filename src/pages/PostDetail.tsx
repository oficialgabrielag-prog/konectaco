import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Idea, CommentItem } from '../types';
import { d1Client } from '../lib/d1Client';
import { ThreadedCommentsList } from '../components/ThreadedCommentsList';
import { useUI, useHideBottomNav, useFocusedReadingCleanup } from '../context/UIContext';
import { EditPostModal } from '../components/EditPostModal';
import { FocusedReadingToolbar } from '../components/FocusedReadingToolbar';
import {
  BookOpen,
  Edit2,
  Trash2,
  ArrowLeft,
  MapPin,
  Flag,
  MessageCircle,
  X,
  Briefcase,
} from 'lucide-react';
import { PinchZoomImage } from '../components/PinchZoomImage';
import { LikeButton } from '../components/LikeButton';
import { FollowButton } from '../components/FollowButton';
import { UserBadge } from '../components/UserBadges';
import { ContentMenu, PinnedFooterIndicator } from '../components/ContentMenu';
import { EngagementActionButton } from '../components/EngagementActionButton';
import { PostAudioPlayer } from '../components/PostAudioPlayer';
import { StoryRingAvatar } from '../components/StoryRingAvatar';
import { PostMusicSoundOverlay } from '../components/PostMusicSoundOverlay';
import { SwipeBackContainer } from '../components/SwipeBackContainer';
import { dispatchCommentRecorded, subscribeShareRecorded } from '../lib/engagement';
import { getPublicAppUrl } from '../lib/share';
import { supabase } from '../lib/supabaseClient';
import { PromotePostButton } from '../components/PromotePostButton';
import { LinkifiedText, DetectedLinkCards } from '../components/LinkifiedText';
import {
  estimateReadingTimeMinutes,
  FocusedReadingPreferences,
  getFocusedProseClasses,
  getFocusedThemeTokens,
  loadFocusedReadingPrefs,
  saveFocusedReadingPrefs,
  splitReadingParagraphs,
} from '../lib/focusedReading';

interface PostDetailProps {
  idea: Idea | any;
  user: any;
  onBack: () => void;
  onVote: (id: string) => void;
  onRequireAuth: () => void;
  onImageClick?: (url: string) => void;
  onOpenLikes?: (post: any) => void;
  onSelectUser?: (userId: string) => void;
}

export const PostDetail: React.FC<PostDetailProps> = ({ 
  idea, 
  user,
  onBack, 
  onVote,
  onRequireAuth,
  onImageClick,
  onOpenLikes,
  onSelectUser,
}) => {
  const { openShareSheet, showToast, isFocusedReading, setFocusedReading } = useUI();
  useFocusedReadingCleanup();
  const [currentPost, setCurrentPost] = useState<any>(idea);
  const [showEditModal, setShowEditModal] = useState(false);
  const [sharesCount, setSharesCount] = useState<number>(idea?.shares_count || 0);
  const [readingPrefs, setReadingPrefs] = useState<FocusedReadingPreferences>(() =>
    loadFocusedReadingPrefs()
  );
  const commentBoxRef = useRef<HTMLTextAreaElement>(null);

  const handleChangeReadingPrefs = (next: FocusedReadingPreferences) => {
    setReadingPrefs(next);
    saveFocusedReadingPrefs(next);
  };

  const itemTargetType = currentPost?.title !== undefined ? 'idea' : 'post';

  useEffect(() => {
    setCurrentPost(idea);
    setSharesCount(idea?.shares_count || 0);
  }, [idea]);

  useEffect(() => {
    return () => {
      window.dispatchEvent(new CustomEvent('konecta-silence-all-audio'));
    };
  }, []);

  const [isAdminUser, setIsAdminUser] = useState(false);

  useEffect(() => {
    let active = true;
    d1Client.isAdmin().then((res: any) => {
      if (active) setIsAdminUser(Boolean(res));
    }).catch(() => {});
    return () => { active = false; };
  }, [user]);

  const isOwner = Boolean(
    user && (
      user.id === currentPost.user_id ||
      user.id === currentPost.author_id ||
      user.id === (currentPost as any).profiles?.user_id
    )
  );
  const canDelete = isOwner || isAdminUser;

  const handleDelete = async () => {
    try {
      if (currentPost.title !== undefined) {
        const res = await d1Client.ideas.delete(currentPost.id);
        if (res?.error) throw new Error(typeof res.error === 'string' ? res.error : res.error.message || 'Erro ao eliminar ideia');
      } else {
        const res = await d1Client.posts.delete(currentPost.id);
        if (res?.error) throw new Error(typeof res.error === 'string' ? res.error : res.error.message || 'Erro ao eliminar publicação');
      }
      showToast('Publicação eliminada com sucesso!', 'success');
      onBack();
    } catch (err: any) {
      console.error('Erro ao eliminar item:', err);
      showToast(err?.message || 'Erro ao eliminar.', 'error');
    }
  };

  const [comments, setComments] = useState<CommentItem[]>(() => {
    try {
      const cached = localStorage.getItem(`konecta_comments_${idea.id}`);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [newComment, setNewComment] = useState('');
  const [loadingComments, setLoading] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [hasVoted, setHasVoted] = useState(false);

  // Follow State
  const [isFollowing, setIsFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);

  // Bookmark / Favorite State
  const [isBookmarked, setIsBookmarked] = useState(false);

  // Report Modal State
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);

  // Share Modal State
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useHideBottomNav('post-detail-modals', showReportModal || showShareModal || showEditModal);

  useEffect(() => {
    fetchComments();
    d1Client.shares
      .getCount(itemTargetType, idea.id)
      .then((count: number) => {
        if (typeof count === 'number') {
          setSharesCount(count);
        }
      })
      .catch(() => {});

    if (user && idea.user_id) {
      checkFollowStatus();
    }
  }, [idea.id, itemTargetType, user]);

  useEffect(() => {
    return subscribeShareRecorded(({ targetId, delta }) => {
      if (targetId === currentPost?.id) {
        setSharesCount(prev => Math.max(0, prev + delta));
      }
    });
  }, [currentPost?.id]);

  const fetchComments = async () => {
    if (comments.length === 0) setLoading(true);
    try {
      let res = await d1Client.ideas.getComments(idea.id);
      if (!res.data?.data || res.data.data.length === 0) {
        const alt = await d1Client.posts.getComments(idea.id);
        if (alt.data?.data && alt.data.data.length > 0) {
          res = alt;
        }
      }

      if (res.data?.data && Array.isArray(res.data.data)) {
        setComments(prev => {
          const map = new Map<string, CommentItem>();
          prev.forEach(c => map.set(c.id, c));
          res.data!.data.forEach((c: CommentItem) => map.set(c.id, c));
          const merged = Array.from(map.values()).sort(
            (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          );
          try {
            localStorage.setItem(`konecta_comments_${idea.id}`, JSON.stringify(merged));
          } catch (e) {}
          return merged;
        });
      }
    } catch (err: any) {
      console.warn('Aviso ao carregar comentários:', err?.message || err);
    } finally {
      setLoading(false);
    }
  };

  const checkFollowStatus = async () => {
    if (!user || user.id === idea.user_id) return;
    try {
      const res = await d1Client.profiles.getFollowing(user.id);
      if (res.data?.data) {
        const following = res.data.data.some((f: any) => f.id === idea.user_id);
        setIsFollowing(following);
      }
    } catch (err: any) {
      console.warn('Aviso ao verificar status de seguidor:', err?.message || err);
    }
  };

  const handleToggleFollow = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (user.id === idea.user_id || followLoading) return;

    setFollowLoading(true);
    const nextState = !isFollowing;
    setIsFollowing(nextState);

    try {
      const res = await d1Client.profiles.toggleFollow(idea.user_id, nextState);
      if (res && res.success === false) {
        setIsFollowing(!nextState);
      }
    } catch (err: any) {
      console.warn('Aviso ao atualizar seguidor:', err?.message || err);
    } finally {
      setFollowLoading(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!newComment.trim() || submittingComment) return;

    const contentText = newComment.trim();
    setSubmittingComment(true);

    const optimisticComment: CommentItem = {
      id: crypto.randomUUID(),
      idea_id: idea.id,
      post_id: idea.id,
      user_id: user.id,
      content: contentText,
      created_at: new Date().toISOString(),
      profiles: {
        id: user.id,
        full_name: user.user_metadata?.full_name || 'Utilizador Konecta',
        avatar_url: user.user_metadata?.avatar_url || undefined,
        province: user.user_metadata?.province || 'Angola'
      }
    };

    let nextCommentsLength = comments.length + 1;
    setComments(prev => {
      const updated = [...prev, optimisticComment];
      nextCommentsLength = updated.length;
      try {
        localStorage.setItem(`konecta_comments_${idea.id}`, JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
    setNewComment('');
    dispatchCommentRecorded(itemTargetType, currentPost.id, nextCommentsLength, 1);

    try {
      if (itemTargetType === 'idea') {
        await d1Client.ideas.addComment(idea.id, contentText);
      } else {
        await d1Client.posts.addComment(idea.id, contentText);
      }
    } catch (err: any) {
      console.warn('Comentário guardado na cache local:', err?.message || err);
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleReplyComment = async (parentCommentId: string, text: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const contentText = text.trim();
    if (!contentText) return;

    const optimisticReply: CommentItem = {
      id: crypto.randomUUID(),
      idea_id: idea.id,
      post_id: idea.id,
      user_id: user.id,
      parent_comment_id: parentCommentId,
      content: contentText,
      created_at: new Date().toISOString(),
      profiles: {
        id: user.id,
        full_name: user.user_metadata?.full_name || 'Utilizador Konecta',
        avatar_url: user.user_metadata?.avatar_url || undefined,
        province: user.user_metadata?.province || 'Angola'
      }
    };

    let nextCommentsLength = comments.length + 1;
    setComments(prev => {
      const updated = [...prev, optimisticReply];
      nextCommentsLength = updated.length;
      try {
        localStorage.setItem(`konecta_comments_${idea.id}`, JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
    dispatchCommentRecorded(itemTargetType, currentPost.id, nextCommentsLength, 1);

    try {
      if (itemTargetType === 'idea') {
        await d1Client.ideas.addComment(idea.id, contentText, parentCommentId);
      } else {
        await d1Client.posts.addComment(idea.id, contentText, parentCommentId);
      }
    } catch (err: any) {
      console.warn('Resposta guardada na cache local:', err?.message || err);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!reportReason.trim() || submittingReport) return;

    setSubmittingReport(true);
    try {
      const res = await d1Client.reports.create({
        target_type: 'idea',
        target_id: idea.id,
        reason: reportReason.trim()
      });

      if (res.error) {
        throw new Error(res.error.message || 'Erro ao submeter denúncia.');
      }

      setReportSuccess(true);
      setTimeout(() => {
        setShowReportModal(false);
        setReportSuccess(false);
        setReportReason('');
      }, 1500);
    } catch (err: any) {
      console.error('Erro ao submeter denúncia:', err);
      showToast(err?.message || 'Erro ao submeter denúncia.', 'error');
    } finally {
      setSubmittingReport(false);
    }
  };

  const bodyText = currentPost.description || currentPost.content || currentPost.body || '';
  const readingMinutes = estimateReadingTimeMinutes(bodyText);
  const readingParagraphs = splitReadingParagraphs(bodyText);
  const themeTokens = getFocusedThemeTokens(readingPrefs.theme);
  const proseClasses = getFocusedProseClasses(readingPrefs);
  const authorName = idea.profiles?.full_name || 'Membro Konecta';
  const formattedDate = idea.created_at
    ? new Date(idea.created_at).toLocaleDateString('pt-AO')
    : '';

  if (isFocusedReading) {
    return (
      <SwipeBackContainer
        onBack={onBack}
        enabled={!showReportModal && !showShareModal && !showEditModal}
      >
      <div className={`min-h-screen transition-colors duration-200 ${themeTokens.pageBgClass}`}>
        <FocusedReadingToolbar
          prefs={readingPrefs}
          onChangePrefs={handleChangeReadingPrefs}
          onExit={() => setFocusedReading(false)}
        />

        <article className="max-w-[68ch] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-24">
          <div className={`flex flex-wrap items-center gap-2 text-xs font-medium mb-4 ${themeTokens.mutedTextClass}`}>
            <span>Por {authorName}</span>
            {formattedDate && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formattedDate}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{readingMinutes} min de leitura</span>
          </div>

          <h1
            style={proseClasses.fontStyle}
            className={`font-extrabold mb-8 ${proseClasses.titleClass} ${themeTokens.headingTextClass}`}
          >
            {currentPost.title || currentPost.content?.substring(0, 60) || 'Publicação'}
          </h1>

          {idea.image_url && (
            <figure className="mb-10">
              <img
                src={idea.image_url}
                alt={idea.title || ''}
                className="w-full max-h-[440px] object-cover rounded-2xl"
              />
            </figure>
          )}

          <div
            style={proseClasses.fontStyle}
            className={`select-text space-y-6 ${proseClasses.sizeClass} ${themeTokens.bodyTextClass}`}
          >
            {readingParagraphs.length > 0 ? (
              readingParagraphs.map((paragraph, idx) => (
                <p key={idx} className="whitespace-pre-line">
                  {paragraph}
                </p>
              ))
            ) : (
              <p className={themeTokens.mutedTextClass}>Sem texto disponível para leitura.</p>
            )}
          </div>

          <div className={`mt-14 pt-8 border-t flex flex-wrap items-center justify-between gap-4 ${themeTokens.dividerClass}`}>
            <span className={`text-xs font-medium ${themeTokens.mutedTextClass}`}>
              Fim da leitura · {readingMinutes} min
            </span>
            <button
              type="button"
              onClick={() => setFocusedReading(false)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${themeTokens.controlSurfaceClass} ${themeTokens.headingTextClass}`}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Sair da leitura focada e ver comentários</span>
            </button>
          </div>
        </article>
      </div>
      </SwipeBackContainer>
    );
  }

  return (
    <SwipeBackContainer
      onBack={onBack}
      enabled={!showReportModal && !showShareModal && !showEditModal}
    >
    <div className="bg-konecta-bg min-h-screen pb-20">
      <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-14">
        
        {/* Top Navigation & Focused Reading Trigger */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <button
            onClick={onBack}
            className="text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-konecta-navy transition-colors flex items-center gap-2 group min-h-[44px]"
          >
            <ArrowLeft size={21} className="group-hover:-translate-x-1 transition-transform" />
            Voltar ao feed
          </button>

          <button
            type="button"
            onClick={() => {
              setFocusedReading(true);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-gray-200 hover:border-konecta-navy/40 text-konecta-navy text-xs font-bold inline-flex items-center gap-2 shadow-2xs transition-colors cursor-pointer"
          >
            <BookOpen size={16} aria-hidden="true" />
            <span>Leitura focada</span>
            <span className="text-gray-400 font-medium hidden sm:inline">· {readingMinutes} min</span>
          </button>
        </div>

        {/* Main Post / Initiative — Clean Cardless Surface */}
        <article className="pb-10 mb-10 border-b border-gray-200/80 overflow-hidden">
          {/* Community Context Banner */}
          {idea.communities && (
            <div 
              className="h-28 relative overflow-hidden"
            >
              {idea.communities.cover_url ? (
                <img src={idea.communities.cover_url} className="w-full h-full object-cover" alt="" />
              ) : (
                <div className="w-full h-full bg-gradient-to-r from-konecta-navy to-slate-800" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-6 flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-white p-0.5 border border-konecta-gold/50 shadow-lg shrink-0">
                  {idea.communities.avatar_url ? (
                    <img src={idea.communities.avatar_url} className="w-full h-full object-cover rounded-lg" alt="" />
                  ) : (
                    <div className="w-full h-full bg-konecta-navy rounded-lg flex items-center justify-center text-sm text-konecta-gold font-black">
                      {idea.communities.name.charAt(0)}
                    </div>
                  )}
                </div>
                <div>
                  <span className="text-[10px] font-bold text-konecta-gold uppercase tracking-[0.2em] block mb-0.5">Publicado em</span>
                  <h4 className="text-sm sm:text-base font-black text-white uppercase tracking-tight">{idea.communities.name}</h4>
                </div>
              </div>
            </div>
          )}
          {idea.image_url && (
            <div className="relative w-full aspect-video bg-gray-100 overflow-hidden max-h-[480px]">
              <PinchZoomImage
                src={idea.image_url}
                alt={idea.title || ''}
                mode="inline"
                onClick={() => onImageClick && onImageClick(idea.image_url!)}
                className="w-full aspect-video bg-gray-100 overflow-hidden max-h-[480px] cursor-pointer relative"
                imgClassName="w-full h-full object-cover max-h-[480px]"
              />
              {((currentPost as any).music_track || (currentPost as any).audio_url) && (
                <PostMusicSoundOverlay postId={currentPost.id} />
              )}
            </div>
          )}
          
          <div className="pt-6 sm:pt-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-2.5 text-xs font-semibold text-gray-500 flex-wrap">
                <span className="text-konecta-gold font-extrabold uppercase tracking-wider">
                  {idea.category}
                </span>
                <span className="text-gray-300">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-konecta-gold" />
                  {idea.province || 'Angola'}
                </span>
                <PinnedFooterIndicator
                  targetType={currentPost.title !== undefined ? 'idea' : 'post'}
                  targetId={currentPost.id}
                />
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    if (!user) onRequireAuth();
                    else setShowReportModal(true);
                  }}
                  className="min-h-[44px] px-2 text-xs text-gray-400 hover:text-red-500 transition-colors flex items-center gap-1.5 font-medium"
                  title="Denunciar conteúdo impróprio"
                >
                  <Flag className="w-4 h-4" />
                  Denunciar
                </button>
                <ContentMenu
                  targetId={currentPost.id}
                  targetType={currentPost.title !== undefined ? 'idea' : 'post'}
                  isOwner={canDelete}
                  isAdmin={isAdminUser}
                  postData={{
                    title: currentPost.title,
                    content: currentPost.content,
                    description: currentPost.description,
                    image_url: currentPost.image_url,
                  }}
                  onEdit={isOwner ? () => setShowEditModal(true) : undefined}
                  onDelete={canDelete ? handleDelete : undefined}
                  onReport={() => {
                    if (!user) onRequireAuth();
                    else setShowReportModal(true);
                  }}
                  onShare={() => openShareSheet({
                    targetId: currentPost.id,
                    targetType: currentPost.title !== undefined ? 'idea' : 'post',
                    title: currentPost.title || currentPost.content?.substring(0, 50) || 'Publicação',
                    authorName: currentPost.profiles?.full_name || 'Membro Konecta',
                    thumbnail: currentPost.image_url || undefined,
                  })}
                />
              </div>
            </div>

            <h1 className="text-3xl lg:text-5xl font-extrabold text-konecta-navy mb-8 leading-tight">
              {currentPost.title || currentPost.content?.substring(0, 60) || 'Publicação'}
            </h1>

            {/* Author Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 mb-10 py-6 border-y border-gray-100">
              <div className="flex items-center gap-4">
                <StoryRingAvatar
                  userId={idea.user_id || idea.profiles?.user_id || idea.profiles?.id}
                  avatarUrl={idea.profiles?.avatar_url}
                  name={idea.profiles?.full_name || 'Membro Konecta'}
                  sizeClass="w-12 h-12"
                  imageSize={56}
                  fallbackTextClass="font-bold text-gray-400 bg-gray-100"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="font-bold text-konecta-navy text-sm sm:text-base">{idea.profiles?.full_name || 'Membro Konecta'}</p>
                    <UserBadge profile={idea.profiles} size="sm" />
                  </div>
                  <p className="text-xs text-gray-400">Publicado em {new Date(idea.created_at || '').toLocaleDateString('pt-AO')}</p>
                </div>
              </div>

              {canDelete ? (
                <div className="flex items-center gap-2 flex-wrap">
                  {isOwner && itemTargetType === 'post' && (
                    <PromotePostButton postId={currentPost.id} supabase={supabase} />
                  )}
                  {isOwner && (
                    <button
                      onClick={() => setShowEditModal(true)}
                      className="flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-bold bg-gray-100 hover:bg-konecta-navy hover:text-white text-gray-700 transition-colors"
                      title="Editar publicação"
                    >
                      <Edit2 size={19} />
                      <span>Editar</span>
                    </button>
                  )}
                  <button
                    onClick={handleDelete}
                    className="flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-bold bg-red-50 hover:bg-red-500 hover:text-white text-red-600 transition-colors"
                    title="Eliminar publicação"
                  >
                    <Trash2 size={19} />
                    <span>Eliminar</span>
                  </button>
                </div>
              ) : (
                <FollowButton
                  isFollowing={isFollowing}
                  loading={followLoading}
                  onToggle={handleToggleFollow}
                  variant="pill"
                  followLabel="Seguir"
                  followingLabel="A seguir"
                />
              )}
            </div>

            {/* Idea / Post Content */}
            <div className="text-gray-700 leading-relaxed text-base sm:text-lg whitespace-pre-wrap mb-6">
              <LinkifiedText text={currentPost.description || currentPost.content || currentPost.body || ''} />
            </div>
            <DetectedLinkCards
              text={currentPost.description || currentPost.content || currentPost.body || ''}
              maxCards={2}
              className="mb-6"
            />

            {/* Attached Soundtrack */}
            {((currentPost as any).music_track || (currentPost as any).audio_url) && (
              <div className="mb-8">
                <PostAudioPlayer
                  postId={currentPost.id}
                  track={(currentPost as any).music_track}
                  audioUrl={(currentPost as any).audio_url}
                  coverUrl={currentPost.image_url || undefined}
                  startMs={(currentPost as any).music_start_ms}
                  endMs={(currentPost as any).music_end_ms}
                  volume={(currentPost as any).music_volume}
                  hasImage={Boolean(currentPost.image_url)}
                />
              </div>
            )}

            {/* Reaction Bar */}
            <div className="flex items-center justify-between pt-6 border-t border-gray-100">
              <div className="flex items-center gap-3 sm:gap-4">
                <LikeButton
                  isLiked={hasVoted}
                  likesCount={currentPost.votes_count ?? currentPost.likes_count ?? 0}
                  onToggle={() => {
                    onVote(idea.id);
                    setHasVoted(prev => !prev);
                  }}
                  variant="feed"
                  showLabel
                />
                {(currentPost.votes_count ?? currentPost.likes_count ?? 0) > 0 && onOpenLikes && (
                  <button
                    type="button"
                    onClick={() => onOpenLikes(currentPost)}
                    className="text-xs font-semibold text-[#65676B] hover:text-[#1877F2] hover:underline transition-colors"
                  >
                    Ver curtidas
                  </button>
                )}
                <EngagementActionButton
                  variant="comment"
                  count={
                    loadingComments && comments.length === 0
                      ? (currentPost.comments_count || 0)
                      : comments.length
                  }
                  onClick={() => {
                    commentBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    setTimeout(() => commentBoxRef.current?.focus(), 220);
                  }}
                />
              </div>

              <EngagementActionButton
                variant="share"
                count={sharesCount}
                label="Partilhar"
                onClick={() => {
                  openShareSheet({
                    targetId: currentPost.id,
                    targetType: itemTargetType,
                    title: currentPost.title || currentPost.content?.substring(0, 60) || 'Publicação',
                    authorName: currentPost.profiles?.full_name || 'Utilizador',
                    thumbnail: currentPost.image_url || undefined
                  });
                }}
              />
            </div>
          </div>
        </article>

        {/* COMMENTS SECTION */}
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-extrabold text-konecta-navy">
              Discussão da Comunidade ({comments.length})
            </h3>
            <span className="text-xs text-gray-400">Comentários da rede</span>
          </div>
          
          {/* Add Comment Box */}
          <form onSubmit={handleAddComment} className="pb-6 border-b border-gray-200/80 flex flex-col gap-4">
            <textarea
              ref={commentBoxRef}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Partilha uma contribuição técnica, sugestão ou feedback para esta iniciativa..."
              className="w-full bg-gray-100/70 focus:bg-white border border-transparent focus:border-konecta-navy/25 rounded-2xl p-4 text-sm sm:text-base resize-none text-konecta-navy outline-none transition-colors"
              rows={3}
            />
            <div className="flex justify-between items-center">
              <span className="text-xs text-gray-400">Mantém um tom colaborativo e construtivo.</span>
              <button 
                type="submit" 
                disabled={!newComment.trim() || submittingComment} 
                className="btn-primary py-2.5 px-7 text-xs"
              >
                {submittingComment ? 'A enviar...' : 'Publicar Comentário'}
              </button>
            </div>
          </form>

          {/* Threaded Comments & Replies List */}
          <div className="space-y-4">
            {loadingComments && comments.length === 0 ? (
              <div className="py-10 flex justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-konecta-navy"></div>
              </div>
            ) : (
              <ThreadedCommentsList
                comments={comments}
                user={user}
                onRequireAuth={onRequireAuth}
                onSelectUser={onSelectUser}
                onAddReply={handleReplyComment}
                loading={loadingComments}
                emptyText="Ainda não existem comentários para esta iniciativa. Sê o primeiro a contribuir com sugestões."
              />
            )}
          </div>
        </section>

      </div>

      {/* Report Modal */}
      <AnimatePresence>
        {showReportModal && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-konecta-navy/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <h3 className="text-lg font-bold text-konecta-navy">Denunciar Conteúdo</h3>
                <button onClick={() => setShowReportModal(false)} className="w-10 h-10 flex items-center justify-center rounded-full text-gray-400 hover:text-konecta-navy hover:bg-gray-100" aria-label="Fechar">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {reportSuccess ? (
                <div className="py-6 text-center text-green-600 font-bold text-sm">
                  ✓ Denúncia registada com sucesso na moderação. Obrigado pela colaboração!
                </div>
              ) : (
                <form onSubmit={handleSubmitReport} className="space-y-4">
                  <p className="text-xs text-gray-500">
                    Por favor, indica o motivo pelo qual este conteúdo viola os termos de utilização da KONECTA:
                  </p>
                  <textarea
                    required
                    rows={4}
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Ex: Spam, conteúdo ofensivo, dados falsos ou violação de direitos autorais..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm resize-none"
                  />
                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowReportModal(false)}
                      className="px-4 py-2 text-xs font-bold text-gray-500 hover:text-konecta-navy"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={submittingReport || !reportReason.trim()}
                      className="btn-primary py-2 px-5 text-xs bg-red-600 hover:bg-red-700"
                    >
                      {submittingReport ? 'A enviar...' : 'Confirmar Denúncia'}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Share Modal */}
      <AnimatePresence>
        {showShareModal && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-konecta-navy/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-6"
            >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <h3 className="text-lg font-bold text-konecta-navy">Partilhar Iniciativa</h3>
                <button onClick={() => setShowShareModal(false)} className="w-10 h-10 flex items-center justify-center rounded-full text-gray-400 hover:text-konecta-navy hover:bg-gray-100" aria-label="Fechar">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <p className="text-xs text-gray-500">
                  Copia o link direto ou partilha esta iniciativa nas redes sociais:
                </p>

                <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-2xl p-2">
                  <input 
                    type="text" 
                    readOnly 
                    value={`${getPublicAppUrl()}/p/${idea.id}`} 
                    className="w-full bg-transparent text-xs text-gray-700 px-3 outline-none select-all"
                  />
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(`${getPublicAppUrl()}/p/${idea.id}`);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2000);
                      } catch (e) {}
                    }}
                    className="btn-primary py-2 px-4 text-xs font-bold shrink-0"
                  >
                    {copiedLink ? 'Copiado!' : 'Copiar'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <a
                    href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Confere esta iniciativa no KONECTA: ${idea.title} - ${getPublicAppUrl()}/p/${idea.id}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 bg-green-500 hover:bg-green-600 text-white rounded-2xl py-3 text-xs font-bold transition-all shadow-sm"
                  >
                    <MessageCircle className="w-[18px] h-[18px]" />
                    WhatsApp
                  </a>
                  <a
                    href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`${getPublicAppUrl()}/p/${idea.id}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 bg-blue-700 hover:bg-blue-800 text-white rounded-2xl py-3 text-xs font-bold transition-all shadow-sm"
                  >
                    <Briefcase className="w-[18px] h-[18px]" />
                    LinkedIn
                  </a>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Modal */}
      {showEditModal && (
        <EditPostModal
          post={currentPost}
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          onSaved={(updated) => setCurrentPost(updated)}
        />
      )}

    </div>
    </SwipeBackContainer>
  );
};
