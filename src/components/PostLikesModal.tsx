import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Heart, MapPin, X } from 'lucide-react';
import { d1Client } from '../lib/d1Client';
import { useHideBottomNav } from '../context/UIContext';
import { StoryRingAvatar } from './StoryRingAvatar';
import { UserBadge } from './UserBadges';
import { FollowButton } from './FollowButton';

interface PostLikesModalProps {
  isOpen: boolean;
  postId: string | null;
  targetType?: 'post' | 'idea';
  currentUser: any;
  onClose: () => void;
  onSelectUser?: (userId: string) => void;
  onRequireAuth?: () => void;
}

export const PostLikesModal: React.FC<PostLikesModalProps> = ({
  isOpen,
  postId,
  targetType = 'post',
  currentUser,
  onClose,
  onSelectUser,
  onRequireAuth
}) => {
  useHideBottomNav('post-likes-modal', isOpen && Boolean(postId));

  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [followingIds, setFollowingIds] = useState<Record<string, boolean>>({});
  const [followLoadingIds, setFollowLoadingIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isOpen || !postId) return;
    let active = true;
    setLoading(true);

    Promise.all([
      d1Client.posts.getLikes(postId, targetType),
      currentUser?.id ? d1Client.profiles.getFollowing(currentUser.id) : Promise.resolve({ data: [] })
    ])
      .then(([likesRes, followingRes]: any) => {
        if (!active) return;
        const rows = likesRes?.data?.data || likesRes?.data || [];
        setUsers(Array.isArray(rows) ? rows : []);

        const followingList = followingRes?.data?.data || followingRes?.data || [];
        const map: Record<string, boolean> = {};
        if (Array.isArray(followingList)) {
          followingList.forEach((f: any) => {
            const fid = f.following_id || f.user_id || f.id;
            if (fid) map[fid] = true;
          });
        }
        setFollowingIds(map);
      })
      .catch(() => {
        if (active) setUsers([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, postId, targetType, currentUser?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !postId) return null;

  const handleToggleFollow = async (targetUserId: string) => {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    const isCurrentlyFollowing = Boolean(followingIds[targetUserId]);
    setFollowLoadingIds((prev) => ({ ...prev, [targetUserId]: true }));
    setFollowingIds((prev) => ({ ...prev, [targetUserId]: !isCurrentlyFollowing }));
    try {
      await d1Client.profiles.toggleFollow(targetUserId, isCurrentlyFollowing);
    } catch {
      setFollowingIds((prev) => ({ ...prev, [targetUserId]: isCurrentlyFollowing }));
    } finally {
      setFollowLoadingIds((prev) => ({ ...prev, [targetUserId]: false }));
    }
  };

  const content = (
    <div
      className="fixed inset-0 z-[10010] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quem curtiu esta publicação"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-[#E4E6EB] overflow-hidden flex flex-col max-h-[82vh]"
      >
        <div className="px-4 py-3 border-b border-[#E4E6EB] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-full bg-[#FFEBEE] text-[#E41E3F] flex items-center justify-center">
              <Heart size={15} fill="#E41E3F" />
            </span>
            <div>
              <h3 className="text-[15px] font-bold text-[#0B1F44] leading-tight">
                Quem curtiu
              </h3>
              <p className="text-[11px] text-[#65676B] tabular-nums">
                {loading
                  ? 'A carregar...'
                  : `${users.length} ${users.length === 1 ? 'pessoa adorou' : 'pessoas adoraram'}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-full hover:bg-[#F0F2F5] text-[#65676B] flex items-center justify-center transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#F0F2F5]">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2">
              <div className="w-7 h-7 rounded-full border-2 border-[#0B1F44] border-t-transparent animate-spin" />
              <span className="text-xs text-[#65676B]">A carregar adoros...</span>
            </div>
          ) : users.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <Heart size={28} className="mx-auto text-[#BCC0C4] mb-2" />
              <p className="text-sm font-semibold text-[#0B1F44]">
                Ainda ninguém adorou esta publicação
              </p>
              <p className="text-xs text-[#65676B] mt-1">
                As pessoas que curtirem aparecerão aqui.
              </p>
            </div>
          ) : (
            users.map((person) => {
              const uid = String(person.user_id || person.id);
              const name = person.full_name || person.display_name || 'Membro Konecta';
              const isSelf = currentUser?.id === uid;
              return (
                <div
                  key={uid}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F7F9FC] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectUser?.(uid);
                      onClose();
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <StoryRingAvatar
                      userId={uid}
                      avatarUrl={person.avatar_url}
                      name={name}
                      sizeClass="w-11 h-11"
                      imageSize={44}
                      openStoryOnClick={false}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[14px] font-bold text-[#0B1F44] truncate">
                          {name}
                        </span>
                        <UserBadge profile={person} size="xs" showPlan={false} />
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-[#65676B] truncate">
                        {person.username && <span>@{person.username}</span>}
                        {person.username && person.province && <span>·</span>}
                        {person.province && (
                          <span className="inline-flex items-center gap-0.5 truncate">
                            <MapPin size={11} />
                            {person.province}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {!isSelf && (
                    <FollowButton
                      isFollowing={Boolean(followingIds[uid])}
                      loading={Boolean(followLoadingIds[uid])}
                      onToggle={() => handleToggleFollow(uid)}
                      variant="inline"
                      followLabel="Seguir"
                      followingLabel="A seguir"
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
