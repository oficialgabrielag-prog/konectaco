import React, { useState, useEffect } from 'react';
import { Post } from '../types';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Globe, MessageCircle, Pencil, Share2, Trash2, Heart } from 'lucide-react';
import { RealBookmarkIcon } from './RealisticIcons';
import { UserBadge } from './UserBadges';
import { cldAvatar, cldImage } from '../lib/cloudinary';
import { PinchZoomImage } from './PinchZoomImage';
import { FollowButton } from './FollowButton';
import { d1Client } from '../lib/d1Client';
import { subscribeShareRecorded } from '../lib/engagement';
import { PostAudioPlayer } from './PostAudioPlayer';
import { StoryRingAvatar } from './StoryRingAvatar';
import { PostMusicSoundOverlay } from './PostMusicSoundOverlay';
import { supabase } from '../lib/supabaseClient';
import { PromotePostButton } from './PromotePostButton';
import { LinkifiedText, DetectedLinkCards } from './LinkifiedText';

interface PostCardProps {
  post: Post;
  currentUserId?: string | null;
  isLiked?: boolean;
  isBookmarked?: boolean;
  isFollowingAuthor?: boolean;
  onToggleLike?: (postId: string) => void;
  onToggleBookmark?: (postId: string) => void;
  onToggleFollow?: (authorId: string) => void;
  onOpenComments?: (post: Post) => void;
  onOpenLikes?: (post: Post) => void;
  onShare?: (post: Post) => void;
  onSelectUser?: (userId: string) => void;
  onSelectCommunity?: (communityId: string, slug?: string) => void;
  onOpenFullscreenPost?: (post: Post) => void;
  onImageClick?: (url: string) => void;
  onEdit?: (post: Post) => void;
  onDelete?: (postId: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  currentUserId,
  isLiked: controlledLiked,
  isBookmarked: controlledBookmarked,
  isFollowingAuthor,
  onToggleLike,
  onToggleBookmark,
  onToggleFollow,
  onOpenComments,
  onOpenLikes,
  onShare,
  onSelectUser,
  onSelectCommunity,
  onOpenFullscreenPost,
  onImageClick,
  onEdit,
  onDelete
}) => {
  const [localLiked, setLocalLiked] = useState(Boolean(post.is_liked));
  const [localLikesCount, setLocalLikesCount] = useState(post.likes_count || 0);
  const [localBookmarked, setLocalBookmarked] = useState(false);
  const [sharesCount, setSharesCount] = useState(post.shares_count || 0);

  useEffect(() => {
    setSharesCount(post.shares_count || 0);
  }, [post.id, post.shares_count]);

  useEffect(() => {
    return subscribeShareRecorded(({ targetId, delta }) => {
      if (targetId === post.id) {
        setSharesCount((prev) => Math.max(0, prev + delta));
      }
    });
  }, [post.id]);

  const isLiked = controlledLiked !== undefined ? controlledLiked : localLiked;
  const likesCount = controlledLiked !== undefined ? post.likes_count || 0 : localLikesCount;
  const isBookmarked = controlledBookmarked !== undefined ? controlledBookmarked : localBookmarked;
  const authorId = post.user_id || (post as any).author_id;
  const authorName = post.profiles?.full_name || post.profiles?.display_name || 'Membro Konecta';
  const timeLabel = formatDistanceToNow(new Date(post.created_at), {
    addSuffix: true,
    locale: ptBR
  });

  const handleLikeClick = async () => {
    if (post.status && post.status !== 'published') return;
    if (onToggleLike) {
      onToggleLike(post.id);
      return;
    }
    const prev = localLiked;
    setLocalLiked(!prev);
    setLocalLikesCount((c) => (prev ? Math.max(0, c - 1) : c + 1));
    try {
      await d1Client.posts.toggleLike(post.id, prev);
    } catch {}
  };

  const handleBookmarkClick = async () => {
    try {
      navigator.vibrate?.(8);
    } catch {}
    if (onToggleBookmark) {
      onToggleBookmark(post.id);
      return;
    }
    const prev = localBookmarked;
    setLocalBookmarked(!prev);
    try {
      await d1Client.posts.toggleBookmark(post.id, prev);
    } catch {}
  };

  const commentsCount = post.comments_count || 0;

  return (
    <article className="k-modern-post-card bg-white border-y sm:border border-[#E4E6EB] sm:rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.05)] overflow-hidden">
      {/* Header */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
        <div
          onClick={() => authorId && onSelectUser?.(authorId)}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer group/author"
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
              <h3 className="font-bold text-[#1C1E21] text-[15px] leading-tight truncate group-hover/author:underline">
                {authorName}
              </h3>
              <UserBadge profile={post.profiles} size="xs" showPlan={false} />
              {post.communities && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[#65676B]" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectCommunity?.(post.communities!.id, post.communities!.slug);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1877F2] hover:underline transition-colors"
                  >
                    {post.communities.avatar_url ? (
                      <img src={cldAvatar(post.communities.avatar_url, 32)} alt="" referrerPolicy="no-referrer" className="w-3.5 h-3.5 rounded-full object-cover shrink-0" />
                    ) : null}
                    <span className="truncate max-w-[160px]">{post.communities.name}</span>
                  </button>
                </div>
              )}
            </div>
            <p className="text-xs text-[#65676B] flex items-center gap-1 flex-wrap mt-0.5">
              <span>{timeLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{post.profiles?.province || 'Angola'}</span>
              <span aria-hidden="true">·</span>
              <Globe size={11} className="text-[#65676B]" />
              {post.status === 'review' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-600 font-semibold">Em revisão</span>
                </>
              )}
              {post.status === 'removed' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-red-600 font-semibold">Removido</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleFollow &&
            authorId &&
            currentUserId !== authorId &&
            isFollowingAuthor !== undefined && (
              <FollowButton
                variant="inline"
                isFollowing={isFollowingAuthor}
                onToggle={() => onToggleFollow(authorId)}
              />
            )}

          {currentUserId && authorId && currentUserId === authorId && (
            <PromotePostButton postId={post.id} supabase={supabase} />
          )}

          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(post)}
              className="w-9 h-9 flex items-center justify-center text-[#65676B] hover:text-[#1C1E21] hover:bg-[#F0F2F5] rounded-full transition-colors"
              title="Editar"
              aria-label="Editar publicação"
            >
              <Pencil size={17} />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(post.id)}
              className="w-9 h-9 flex items-center justify-center text-red-500 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
              title="Eliminar"
              aria-label="Eliminar publicação"
            >
              <Trash2 size={17} />
            </button>
          )}
        </div>
      </div>

      {/* Text Content */}
      {post.content && (
        <>
          <p
            onClick={() => onOpenFullscreenPost?.(post)}
            className="px-4 pb-3 text-[#1C1E21] text-[15px] leading-[1.45] whitespace-pre-wrap cursor-pointer"
          >
            <LinkifiedText text={post.content} />
          </p>
          <DetectedLinkCards text={post.content} maxCards={1} className="px-4 pb-3" />
        </>
      )}

      {/* Vídeo ligado à publicação */}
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
          {(post as any).video_status === 'review' && currentUserId === authorId && (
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

      {/* Full-Width Media */}
      {post.image_url && (
        <div className="relative overflow-hidden max-h-[540px] bg-[#F0F2F5]">
          <PinchZoomImage
            src={cldImage(post.image_url, { w: 1000 }) || post.image_url}
            fallbackSrc={post.image_url}
            alt="Post media"
            mode="inline"
            loading="eager"
            onClick={() =>
              onOpenFullscreenPost ? onOpenFullscreenPost(post) : onImageClick?.(post.image_url!)
            }
            className="overflow-hidden max-h-[540px] bg-[#F0F2F5] cursor-pointer relative block w-full"
            imgClassName="w-full h-auto max-h-[540px] object-cover block"
          />
          {(post.music_track || post.audio_url) && (
            <PostMusicSoundOverlay postId={post.id} />
          )}
        </div>
      )}

      {/* Reaction & Count Row */}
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
                onClick={() =>
                  onOpenComments ? onOpenComments(post) : onOpenFullscreenPost?.(post)
                }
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

      {/* Action Bar */}
      <div className="mx-3 border-t border-[#E4E6EB] py-1 flex items-center justify-between">
        <div className="grid grid-cols-3 flex-1 gap-1">
          <button
            type="button"
            onClick={handleLikeClick}
            aria-label="Adoro"
            disabled={Boolean(post.status && post.status !== 'published')}
            title={post.status && post.status !== 'published' ? 'Aguarda aprovação para curtir' : 'Adoro'}
            className={`h-10 rounded-lg flex items-center justify-center transition-colors active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
              isLiked
                ? 'text-[#E41E3F] bg-red-50/70'
                : 'text-[#65676B] hover:bg-[#F0F2F5]'
            }`}
          >
            <Heart size={20} strokeWidth={2} fill={isLiked ? '#E41E3F' : 'none'} className={isLiked ? 'text-[#E41E3F]' : ''} />
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenComments ? onOpenComments(post) : onOpenFullscreenPost?.(post)
            }
            aria-label="Comentar"
            title="Comentar"
            className="h-10 rounded-lg flex items-center justify-center text-[#65676B] hover:bg-[#F0F2F5] transition-colors active:scale-95"
          >
            <MessageCircle size={20} strokeWidth={2} />
          </button>

          <button
            type="button"
            onClick={() => (onShare ? onShare(post) : onOpenFullscreenPost?.(post))}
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
          onClick={handleBookmarkClick}
          aria-label={isBookmarked ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
          aria-pressed={isBookmarked}
          className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
            isBookmarked
              ? 'text-[#1877F2] bg-[#E7F3FF]/70'
              : 'text-[#65676B] hover:bg-[#F0F2F5]'
          }`}
        >
          <RealBookmarkIcon size={19} active={isBookmarked} />
        </button>
      </div>
    </article>
  );
};
