import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  X,
  Heart,
  MessageCircle,
  Share2,
  Send,
  Pencil,
  Trash2,
  Globe,
  CornerDownRight,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { PinchZoomImage } from './PinchZoomImage';
import { Post, Idea, CommentItem } from '../types';
import { d1Client } from '../lib/d1Client';
import { supabase } from '../lib/supabaseClient';
import { PromotePostButton } from './PromotePostButton';
import { useUI, useHideBottomNav } from '../context/UIContext';
import { cldAvatar, cldImage } from '../lib/cloudinary';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ContentMenu, PinnedFooterIndicator } from './ContentMenu';
import { dispatchCommentRecorded, subscribeShareRecorded } from '../lib/engagement';
import { PostAudioPlayer } from './PostAudioPlayer';
import { StoryRingAvatar } from './StoryRingAvatar';
import { PostMusicSoundOverlay } from './PostMusicSoundOverlay';
import { useSwipeBackGesture } from '../hooks/useSwipeBackGesture';
import { CommentRepliesModal } from './CommentRepliesModal';
import { PostLikesModal } from './PostLikesModal';
import { LinkifiedText, DetectedLinkCards } from './LinkifiedText';
import './KonectaComments.css';

interface FullscreenPostModalProps {
  post: (Post | Idea | any) | null;
  currentUser: any;
  isOpen: boolean;
  onClose: () => void;
  onEdit?: (post: any) => void;
  onDelete?: (postId: string) => void;
  onRequireAuth?: () => void;
  onSelectUser?: (userId: string) => void;
}

export const FullscreenPostModal: React.FC<FullscreenPostModalProps> = ({
  post,
  currentUser,
  isOpen,
  onClose,
  onEdit,
  onDelete,
  onRequireAuth,
  onSelectUser
}) => {
  const { showToast, openShareSheet, keyboardHeight } = useUI();
  useHideBottomNav('fullscreen-post', isOpen && Boolean(post));

  const [isLiked, setIsLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sharesCount, setSharesCount] = useState<number>(post?.shares_count || 0);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [showLikesModal, setShowLikesModal] = useState(false);
  const [commentAdoros, setCommentAdoros] = useState<Record<string, boolean>>({});

  const mainInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const {
    gestureHandlers,
    gestureStyle,
    direction: swipeDirection,
    progress: swipeProgress,
    isDragging: isSwipingBack
  } = useSwipeBackGesture({
    enabled: isOpen && Boolean(post) && !confirmDelete,
    onBack: onClose
  });

  useEffect(() => {
    let active = true;
    d1Client.isAdmin().then((res: any) => {
      if (active) setIsAdminUser(Boolean(res));
    }).catch(() => {});
    return () => { active = false; };
  }, [currentUser]);

  useEffect(() => {
    if (!post) return;
    setConfirmDelete(false);
    setIsLiked(Boolean(post.is_liked));
    setLikesCount(post.likes_count ?? post.votes_count ?? 0);
    setSharesCount(post.shares_count || 0);
    setReplyTo(null);
    setReplyText('');
    setActiveThreadId(null);
    setShowLikesModal(false);
    loadComments();
  }, [post?.id]);

  useEffect(() => {
    return subscribeShareRecorded(({ targetId, delta }) => {
      if (post && targetId === post.id) {
        setSharesCount(prev => Math.max(0, prev + delta));
      }
    });
  }, [post?.id]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('konecta-silence-all-audio'));
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (isOpen) {
        window.dispatchEvent(new CustomEvent('konecta-silence-all-audio'));
      }
    };
  }, [isOpen, onClose]);

  const loadComments = async () => {
    if (!post) return;
    setLoadingComments(true);
    try {
      let res;
      if (post.title !== undefined) {
        res = await d1Client.ideas.getComments(post.id);
      } else {
        res = await d1Client.posts.getComments(post.id);
      }
      if (res?.data?.data) {
        setComments(res.data.data);
      }
    } catch (e) {
      console.warn('Erro ao carregar comentários do post:', e);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleToggleAdoro = async () => {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    if (!post) return;

    const nextState = !isLiked;
    setIsLiked(nextState);
    setLikesCount(prev => nextState ? prev + 1 : Math.max(0, prev - 1));

    try {
      if (post.title !== undefined) {
        await d1Client.ideas.toggleVote(post.id, !nextState);
      } else {
        await d1Client.posts.toggleLike(post.id, !nextState);
      }
    } catch (e) {
      console.warn('Erro ao adorar post:', e);
    }
  };

  const handleToggleCommentAdoro = (commentId: string) => {
    setCommentAdoros(prev => ({
      ...prev,
      [commentId]: !prev[commentId]
    }));
  };

  const handleSendComment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    if (!post || !newComment.trim() || submittingComment) return;

    const commentText = newComment.trim();
    setSubmittingComment(true);

    const tempComment: CommentItem = {
      id: crypto.randomUUID(),
      post_id: post.id,
      user_id: currentUser.id,
      parent_comment_id: replyTo?.id || null,
      content: commentText,
      created_at: new Date().toISOString(),
      profiles: {
        id: currentUser.id,
        full_name: currentUser.user_metadata?.full_name || currentUser.display_name || 'Utilizador',
        avatar_url: currentUser.user_metadata?.avatar_url,
        province: currentUser.user_metadata?.province || 'Angola'
      }
    };

    let nextCount = comments.length + 1;
    setComments(prev => {
      const next = [...prev, tempComment];
      nextCount = next.length;
      return next;
    });

    if (replyTo?.id) {
      setActiveThreadId(replyTo.id);
    }

    setNewComment('');
    const replyingTargetId = replyTo?.id;
    setReplyTo(null);

    dispatchCommentRecorded(
      post.title !== undefined ? 'idea' : 'post',
      post.id,
      nextCount,
      1
    );

    try {
      if (post.title !== undefined) {
        await d1Client.ideas.addComment(post.id, commentText);
      } else {
        await d1Client.posts.addComment(post.id, commentText, replyingTargetId);
      }
    } catch (err) {
      console.warn('Erro ao guardar comentário:', err);
    } finally {
      setSubmittingComment(false);
    }
  };

  const submitReplyDirect = async (parentCommentId: string, commentText: string) => {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    const trimmed = commentText.trim();
    if (!post || !trimmed) return;

    const tempReply: CommentItem = {
      id: crypto.randomUUID(),
      post_id: post.id,
      user_id: currentUser.id,
      parent_comment_id: parentCommentId,
      content: trimmed,
      created_at: new Date().toISOString(),
      profiles: {
        id: currentUser.id,
        full_name: currentUser.user_metadata?.full_name || currentUser.display_name || 'Utilizador',
        avatar_url: currentUser.user_metadata?.avatar_url,
        province: currentUser.user_metadata?.province || 'Angola'
      }
    };

    setComments(prev => [...prev, tempReply]);
    dispatchCommentRecorded(
      post.title !== undefined ? 'idea' : 'post',
      post.id,
      comments.length + 1,
      1
    );

    try {
      if (post.title !== undefined) {
        await d1Client.ideas.addComment(post.id, trimmed);
      } else {
        await d1Client.posts.addComment(post.id, trimmed, parentCommentId);
      }
    } catch (err) {
      console.warn('Erro ao enviar resposta:', err);
    }
  };

  const handleSendReply = async (parentCommentId: string, _authorName: string) => {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    if (!post || !replyText.trim() || submittingComment) return;

    const commentText = replyText.trim();
    setSubmittingComment(true);
    setReplyText('');
    setReplyTo(null);
    setActiveThreadId(parentCommentId);

    try {
      await submitReplyDirect(parentCommentId, commentText);
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleShareClick = () => {
    if (!post) return;
    openShareSheet({
      targetId: post.id,
      targetType: post.title !== undefined ? 'idea' : 'post',
      title: post.title || contentText.substring(0, 50) || 'Publicação Konecta',
      authorName,
      thumbnail: post.image_url || undefined,
    });
  };

  if (!isOpen || !post) return null;

  const isOwner = Boolean(
    currentUser && (
      currentUser.id === post.user_id ||
      currentUser.id === post.author_id ||
      currentUser.id === (post as any).profiles?.user_id
    )
  );
  const canDelete = isOwner || isAdminUser;
  const authorName = post.profiles?.full_name || post.profiles?.display_name || 'Membro Konecta';
  const authorAvatar = post.profiles?.avatar_url;
  const authorId = post.user_id || post.author_id || post.profiles?.user_id;
  const contentText = post.content || post.body || post.description || '';
  const postDate = post.created_at
    ? formatDistanceToNow(new Date(post.created_at), { addSuffix: true, locale: ptBR })
    : '';

  const currentUserName = currentUser?.user_metadata?.full_name || currentUser?.display_name || 'Tu';
  const currentUserAvatar = currentUser?.user_metadata?.avatar_url;

  // Separate root comments and active thread parent
  const rootComments = comments.filter((c: any) => !c.parent_comment_id);
  const activeParentComment = activeThreadId
    ? comments.find((c: any) => c.id === activeThreadId) || null
    : null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[95] bg-[#F0F2F5] overflow-y-auto"
        ref={scrollContainerRef}
        style={gestureStyle}
        {...gestureHandlers}
      >
        {isSwipingBack && swipeProgress > 0.22 && swipeDirection !== null && (
          <div
            aria-hidden="true"
            className={`fixed top-1/2 -translate-y-1/2 z-[120] pointer-events-none flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#1C1E21]/85 text-white text-xs font-bold shadow-lg backdrop-blur-md transition-opacity ${
              swipeDirection === 'right' ? 'left-3' : 'right-3'
            }`}
            style={{ opacity: Math.min(1, swipeProgress * 1.25) }}
          >
            {swipeDirection === 'right' ? <ChevronLeft size={16} /> : null}
            <span>Voltar</span>
            {swipeDirection === 'left' ? <ChevronRight size={16} /> : null}
          </div>
        )}
        {/* Sticky Facebook Header */}
        <header className="kc-header">
          <button
            type="button"
            onClick={onClose}
            className="kc-back"
            aria-label="Voltar"
          >
            <ArrowLeft size={20} />
            <span>Publicação</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#1C1E21] flex items-center justify-center transition-colors"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </header>

        {/* Facebook Centered Container */}
        <main className="kc-container">
          {/* Post Card */}
          <article className="kc-post">
            {/* Header: Author + Meta */}
            <div className="p-4 flex items-center justify-between">
              <div
                className="flex items-center gap-3 cursor-pointer group"
                onClick={() => {
                  if (authorId) {
                    onSelectUser?.(authorId);
                    onClose();
                  }
                }}
              >
                <StoryRingAvatar
                  userId={authorId}
                  avatarUrl={authorAvatar}
                  name={authorName}
                  sizeClass="w-11 h-11"
                  imageSize={44}
                  openStoryOnClick={false}
                />
                <div>
                  <h3 className="font-bold text-[15px] text-[#1C1E21] group-hover:underline leading-tight">
                    {authorName}
                  </h3>
                  <div className="text-xs text-[#65676B] flex items-center gap-1.5 mt-0.5">
                    <span>{postDate}</span>
                    <span>·</span>
                    <Globe size={13} className="text-[#65676B]" />
                    {post.communities && (
                      <>
                        <span>·</span>
                        <span className="text-[#1877F2] font-semibold">{post.communities.name}</span>
                      </>
                    )}
                    <PinnedFooterIndicator
                      targetType={post.title !== undefined ? 'idea' : 'post'}
                      targetId={post.id}
                      variant="default"
                    />
                  </div>
                </div>
              </div>

              {/* Post Menu Actions */}
              <div className="flex items-center gap-1">
                {isOwner && post.title === undefined && (
                  <PromotePostButton postId={post.id} supabase={supabase} />
                )}
                {isOwner && onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(post)}
                    className="w-9 h-9 flex items-center justify-center text-[#65676B] hover:bg-[#F0F2F5] rounded-full transition-colors"
                    title="Editar publicação"
                  >
                    <Pencil size={17} />
                  </button>
                )}
                {canDelete && onDelete && (
                  confirmDelete ? (
                    <div className="flex items-center gap-1 bg-red-50 p-1 rounded-xl border border-red-200">
                      <button
                        type="button"
                        onClick={() => {
                          onDelete(post.id);
                          onClose();
                        }}
                        className="px-2.5 py-1 text-xs font-bold rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors"
                      >
                        Eliminar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2 py-1 text-xs font-medium text-gray-600 hover:text-gray-900"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="w-9 h-9 flex items-center justify-center text-red-500 hover:bg-red-50 rounded-full transition-colors"
                      title="Eliminar publicação"
                    >
                      <Trash2 size={17} />
                    </button>
                  )
                )}
                <ContentMenu
                  targetId={post.id}
                  targetType={post.title !== undefined ? 'idea' : 'post'}
                  isOwner={canDelete}
                  isAdmin={isAdminUser}
                  variant="default"
                  postData={{
                    title: post.title,
                    content: post.content,
                    description: post.description,
                    image_url: post.image_url,
                  }}
                  onEdit={isOwner && onEdit ? () => onEdit(post) : undefined}
                  onDelete={canDelete && onDelete ? () => {
                    onDelete(post.id);
                    onClose();
                  } : undefined}
                  onShare={handleShareClick}
                />
              </div>
            </div>

            {/* Post Title (for Idea) */}
            {post.title && (
              <h2 className="px-4 pb-2 font-bold text-lg text-[#1C1E21] leading-snug">
                {post.title}
              </h2>
            )}

            {/* Post Text */}
            {contentText && (
              <>
                <p className="px-4 pb-3 text-[15px] text-[#1C1E21] leading-[1.45] whitespace-pre-wrap">
                  <LinkifiedText text={contentText} />
                </p>
                <DetectedLinkCards text={contentText} maxCards={2} className="px-4 pb-3" />
              </>
            )}

            {/* Full-width Media */}
            {post.image_url && (
              <div className="bg-[#F0F2F5] overflow-hidden relative">
                <PinchZoomImage
                  src={cldImage(post.image_url, { w: 1200 }) || post.image_url}
                  fallbackSrc={post.image_url}
                  alt="Publicação"
                  mode="inline"
                  loading="eager"
                  className="w-full max-h-[620px] overflow-hidden block"
                  imgClassName="w-full h-auto max-h-[620px] object-contain block mx-auto"
                />
                {(post.music_track || post.audio_url) && (
                  <PostMusicSoundOverlay postId={post.id} />
                )}
              </div>
            )}

            {/* Attached Music Indicator (♫ Nome da música · Artista) */}
            {(post.music_track || post.audio_url) && (
              <div className="px-4 py-2">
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

            {/* Reaction & Counts Bar */}
            <div className="kc-counts">
              <div className="flex items-center gap-1.5">
                {likesCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowLikesModal(true)}
                    className="inline-flex items-center gap-1.5 hover:underline cursor-pointer text-left"
                  >
                    <span className="w-[18px] h-[18px] rounded-full bg-[#E41E3F] text-white flex items-center justify-center ring-1 ring-white shadow-xs">
                      <Heart size={10} fill="currentColor" />
                    </span>
                    <span className="tabular-nums font-medium">{likesCount}</span>
                    <span className="text-xs text-[#65676B] font-semibold">· Ver curtidas</span>
                  </button>
                ) : (
                  <span className="text-[#65676B] text-xs">Sê o primeiro a adorar</span>
                )}
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <span>{comments.length} {comments.length === 1 ? 'comentário' : 'comentários'}</span>
                {sharesCount > 0 && (
                  <span>· {sharesCount} {sharesCount === 1 ? 'partilha' : 'partilhas'}</span>
                )}
              </div>
            </div>

            {/* Action Buttons Row */}
            <div className="kc-actions">
              <button
                type="button"
                onClick={handleToggleAdoro}
                className={`kc-action-btn ${isLiked ? 'active-adoro' : ''}`}
                aria-pressed={isLiked}
                aria-label="Adoro"
                title="Adoro"
              >
                <Heart
                  size={20}
                  strokeWidth={2}
                  fill={isLiked ? '#E41E3F' : 'none'}
                  className={isLiked ? 'text-[#E41E3F]' : ''}
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  mainInputRef.current?.focus();
                }}
                className="kc-action-btn"
                aria-label="Comentar"
                title="Comentar"
              >
                <MessageCircle size={20} strokeWidth={2} />
              </button>

              <button
                type="button"
                onClick={handleShareClick}
                className="kc-action-btn"
              >
                <Share2 size={19} strokeWidth={2} />
                <span>Partilhar</span>
              </button>
            </div>
          </article>

          {/* Comments & Replies Feed */}
          <section className="kc-comments-section">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E4E6EB]">
              <h4 className="font-bold text-[15px] text-[#1C1E21] flex items-center gap-2">
                <MessageCircle size={18} className="text-[#1877F2]" />
                <span>Comentários ({comments.length})</span>
              </h4>
              {loadingComments && (
                <span className="text-xs text-[#65676B] animate-pulse">A carregar...</span>
              )}
            </div>

            {comments.length === 0 && !loadingComments ? (
              <div className="text-center py-8">
                <p className="text-sm text-[#65676B]">Ainda não há comentários nesta publicação.</p>
                <p className="text-xs text-[#65676B] mt-1">Sê o primeiro a partilhar uma opinião!</p>
              </div>
            ) : (
              <div className="space-y-4">
                {rootComments.map((comment: any) => {
                  const commentAuthor = comment.profiles?.full_name || comment.profiles?.display_name || 'Membro Konecta';
                  const commentAvatar = comment.profiles?.avatar_url;
                  const commentDate = comment.created_at
                    ? formatDistanceToNow(new Date(comment.created_at), { addSuffix: true, locale: ptBR })
                    : '';
                  const replies = comments.filter((c: any) => c.parent_comment_id === comment.id);
                  const isAdorado = Boolean(commentAdoros[comment.id]);
                  const isReplyingThis = replyTo?.id === comment.id;

                  return (
                    <div key={comment.id} className="space-y-2">
                      {/* Parent Comment */}
                      <div className="flex items-start gap-2.5">
                        <StoryRingAvatar
                          userId={comment.user_id || comment.author_id}
                          avatarUrl={commentAvatar}
                          name={commentAuthor}
                          sizeClass="w-[38px] h-[38px]"
                          imageSize={38}
                          openStoryOnClick={false}
                          onClick={() => {
                            if (comment.user_id || comment.author_id) {
                              onSelectUser?.(comment.user_id || comment.author_id);
                              onClose();
                            }
                          }}
                        />

                        <div className="min-w-0 flex-1">
                          {/* Bubble */}
                          <div className="kc-bubble">
                            <span
                              className="kc-author"
                              onClick={() => {
                                if (comment.user_id || comment.author_id) {
                                  onSelectUser?.(comment.user_id || comment.author_id);
                                  onClose();
                                }
                              }}
                            >
                              {commentAuthor}
                            </span>
                            <div className="kc-comment-text">
                              {comment.content || comment.body}
                            </div>
                          </div>

                          {/* Actions: Time · Adoro · Responder */}
                          <div className="kc-comment-actions">
                            <span>{commentDate}</span>

                            <button
                              type="button"
                              onClick={() => handleToggleCommentAdoro(comment.id)}
                              aria-label="Adoro"
                              title="Adoro"
                              className={`kc-adoro-link ${isAdorado ? 'active' : ''}`}
                            >
                              <Heart
                                size={13}
                                fill={isAdorado ? '#E41E3F' : 'none'}
                                strokeWidth={2}
                                className={isAdorado ? 'text-[#E41E3F]' : ''}
                              />
                              {isAdorado && <span className="tabular-nums font-bold">1</span>}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (!currentUser) {
                                  onRequireAuth?.();
                                  return;
                                }
                                setReplyTo(isReplyingThis ? null : { id: comment.id, name: commentAuthor });
                                setReplyText('');
                              }}
                              className="kc-link"
                            >
                              Responder
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Single-screen Replies Feed Trigger */}
                      {replies.length > 0 && (
                        <div className="ml-11">
                          <button
                            type="button"
                            onClick={() => setActiveThreadId(comment.id)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-bold text-[#0B1F44] hover:text-[#1877F2] py-1 transition-colors"
                          >
                            <CornerDownRight size={14} />
                            <span>
                              {replies.length === 1
                                ? 'Ver 1 resposta'
                                : `Ver ${replies.length} respostas`}
                            </span>
                            <ChevronRight size={14} />
                          </button>
                        </div>
                      )}

                      {/* In-place reply input box */}
                      {isReplyingThis && (
                        <div className="kc-reply-box ml-10">
                          <div className="kc-avatar" style={{ width: 28, height: 28, minWidth: 28 }}>
                            {currentUserAvatar ? (
                              <img src={cldAvatar(currentUserAvatar, 28)} alt={currentUserName} />
                            ) : (
                              currentUserName.charAt(0).toUpperCase()
                            )}
                          </div>
                          <input
                            type="text"
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSendReply(comment.id, commentAuthor);
                              }
                            }}
                            autoFocus
                            placeholder={`Responder a @${replyTo?.name || commentAuthor}...`}
                          />
                          <button
                            type="button"
                            onClick={() => handleSendReply(comment.id, commentAuthor)}
                            disabled={!replyText.trim() || submittingComment}
                            className="w-8 h-8 rounded-full bg-[#1877F2] hover:bg-[#0866D1] text-white flex items-center justify-center disabled:opacity-40 shrink-0"
                            title="Enviar resposta"
                          >
                            <Send size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo(null);
                              setReplyText('');
                            }}
                            className="w-8 h-8 rounded-full hover:bg-gray-200 text-gray-500 flex items-center justify-center shrink-0"
                            title="Cancelar"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </main>

        {/* Fixed Bottom Composer (Facebook Style) */}
        <div
          style={keyboardHeight > 0 ? { bottom: `${keyboardHeight}px` } : undefined}
          className="kc-composer pb-[max(8px,env(safe-area-inset-bottom,0px))]"
        >
          <div className="kc-composer-inner">
            {replyTo && (
              <div className="absolute -top-8 left-4 bg-white border border-[#E4E6EB] px-3 py-1 rounded-full text-xs text-[#1877F2] font-semibold flex items-center gap-1.5 shadow-sm">
                <span>A responder a <strong>@{replyTo.name}</strong></span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="text-gray-400 hover:text-red-500"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            <div className="kc-avatar" style={{ width: 36, height: 36, minWidth: 36 }}>
              {currentUserAvatar ? (
                <img src={cldAvatar(currentUserAvatar, 36)} alt={currentUserName} />
              ) : (
                currentUserName.charAt(0).toUpperCase()
              )}
            </div>

            <input
              ref={mainInputRef}
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendComment();
                }
              }}
              placeholder={replyTo ? `Responder a @${replyTo.name}...` : "Escreve um comentário..."}
              className="kc-input"
            />

            <button
              type="button"
              onClick={() => handleSendComment()}
              disabled={!newComment.trim() || submittingComment}
              className="kc-send"
              title="Publicar comentário"
            >
              <Send size={18} />
            </button>
          </div>
        </div>
      </div>

      <CommentRepliesModal
        isOpen={Boolean(activeParentComment)}
        parentComment={activeParentComment}
        allComments={comments}
        currentUser={currentUser}
        onClose={() => setActiveThreadId(null)}
        onAddReply={submitReplyDirect}
        onRequireAuth={onRequireAuth}
        onSelectUser={(uid) => {
          onSelectUser?.(uid);
          onClose();
        }}
      />

      <PostLikesModal
        isOpen={showLikesModal}
        postId={post?.id || null}
        targetType={post?.title !== undefined ? 'idea' : 'post'}
        currentUser={currentUser}
        onClose={() => setShowLikesModal(false)}
        onSelectUser={(uid) => {
          onSelectUser?.(uid);
          onClose();
        }}
        onRequireAuth={onRequireAuth}
      />
    </AnimatePresence>
  );
};
