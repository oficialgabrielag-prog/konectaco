import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Community, Post, CommunityMember, CommunityAnnouncement, CommunityRule, CommentItem } from '../types';
import { d1Client } from '../lib/d1Client';
import { uploadToCloudinary } from '../lib/cloudinary';
import { KonectaRealtimeService } from '../lib/realtime';
import { useToast, useUI } from '../context/UIContext';
import { ContentMenu, PinnedFooterIndicator } from '../components/ContentMenu';
import { PinchZoomImage } from '../components/PinchZoomImage';
import { ModernPublishProgressModal } from '../components/ModernPublishProgressModal';
import { SwipeBackContainer } from '../components/SwipeBackContainer';
import { StoryRingAvatar } from '../components/StoryRingAvatar';
import { PostAudioPlayer } from '../components/PostAudioPlayer';
import { PostMusicSoundOverlay } from '../components/PostMusicSoundOverlay';
import { ThreadedCommentsList } from '../components/ThreadedCommentsList';
import { supabase } from '../lib/supabaseClient';
import { PromotePostButton } from '../components/PromotePostButton';
import { LinkifiedText, DetectedLinkCards } from '../components/LinkifiedText';
import {
  ArrowLeft,
  Home as HomeIcon,
  Rss,
  Info,
  LayoutGrid,
  Users,
  Megaphone,
  Scale,
  Settings as SettingsIcon,
  SlidersHorizontal,
  Image as ImageIcon,
  MessageSquare,
  Heart,
  MessageCircle,
  Trash2,
  Send
} from 'lucide-react';

interface CommunityDetailProps {
  communityId: string;
  user: any;
  onOpenAuth: () => void;
  onBack: () => void;
  onSelectUser: (userId: string) => void;
  onImageClick: (url: string) => void;
  onOpenFullscreenPost?: (post: any) => void;
}

export const CommunityDetail: React.FC<CommunityDetailProps> = ({
  communityId,
  user,
  onOpenAuth,
  onBack,
  onSelectUser,
  onImageClick,
  onOpenFullscreenPost,
}) => {
  const { showToast } = useToast();
  const { openShareSheet } = useUI();
  const [community, setCommunity] = useState<Community | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>('inicio');

  // Sub-data states
  const [posts, setPosts] = useState<Post[]>([]);
  const [visiblePostsCount, setVisiblePostsCount] = useState(15);
  const [hasMorePosts, setHasMorePosts] = useState(false);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [announcements, setAnnouncements] = useState<CommunityAnnouncement[]>([]);
  const [rules, setRules] = useState<CommunityRule[]>([]);
  const [isMember, setIsMember] = useState(false);
  const [joining, setJoining] = useState(false);

  // New Post State inside community
  const [postContent, setPostContent] = useState('');
  const [postImageFile, setPostImageFile] = useState<File | null>(null);
  const [postImagePreview, setPostImagePreview] = useState<string | null>(null);
  const [publishingPost, setPublishingPost] = useState(false);
  const [postSuccess, setPostSuccess] = useState(false);
  const [postUploadProgress, setPostUploadProgress] = useState(0);
  const postFileRef = useRef<HTMLInputElement>(null);

  // User likes tracking
  const [userLikes, setUserLikes] = useState<Record<string, boolean>>({});

  // Comments for Posts
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [postComments, setPostComments] = useState<Record<string, CommentItem[]>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});

  // Announcements Form (for owner/admin)
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [publishingAnn, setPublishingAnn] = useState(false);

  // Rules Form (for owner/admin)
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleBody, setRuleBody] = useState('');
  const [publishingRule, setPublishingRule] = useState(false);

  // Settings State (for owner/admin)
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editCover, setEditCover] = useState('');
  const [editVisibility, setEditVisibility] = useState('public');
  const [savingSettings, setSavingSettings] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const coverFileRef = useRef<HTMLInputElement>(null);

  const isOwner = community?.owner_id === user?.id;

  useEffect(() => {
    loadCommunityData();

    // Subscribe to realtime changes on community tables
    const unsub1 = KonectaRealtimeService.subscribe('posts', () => loadPosts());
    const unsub2 = KonectaRealtimeService.subscribe('community_members', () => loadMembers());
    const unsub3 = KonectaRealtimeService.subscribe('community_announcements', () => loadAnnouncements());
    const unsub4 = KonectaRealtimeService.subscribe('community_rules', () => loadRules());

    return () => {
      unsub1();
      unsub2();
      unsub3();
      unsub4();
    };
  }, [communityId, user]);

  const loadCommunityData = async () => {
    setLoading(true);
    try {
      const commRes = await d1Client.communities.getById(communityId);
      const commData = commRes.data?.data || commRes.data;
      if (commData) {
        setCommunity(commData);
        setEditName(commData.name);
        setEditDesc(commData.description || '');
        setEditAvatar(commData.avatar_url || '');
        setEditCover(commData.cover_url || '');
        setEditVisibility(commData.visibility || 'public');
      }

      await Promise.all([
        loadPosts(),
        loadMembers(commData?.owner_id),
        loadAnnouncements(),
        loadRules()
      ]);
    } catch (err) {
      console.warn('Erro ao carregar comunidade:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadPosts = async () => {
    try {
      const res = await d1Client.posts.list(50, undefined, communityId, 0);
      const items = res.data?.data || res.data || [];
      setPosts(items);
      setHasMorePosts(items.length >= 50);

      if (user) {
        const likesMap: Record<string, boolean> = {};
        items.forEach((p: any) => {
          if (p.post_reactions && Array.isArray(p.post_reactions)) {
            if (p.post_reactions.some((r: any) => r.user_id === user.id)) {
              likesMap[p.id] = true;
            }
          }
        });
        setUserLikes(prev => ({ ...prev, ...likesMap }));
      }
    } catch (e) {}
  };

  const handleLoadMoreCommunityPosts = async () => {
    if (visiblePostsCount < posts.length) {
      setVisiblePostsCount(prev => prev + 15);
      return;
    }
    if (loadingMorePosts || !hasMorePosts) return;
    setLoadingMorePosts(true);
    try {
      const res = await d1Client.posts.list(30, undefined, communityId, posts.length);
      const more = res.data?.data || res.data || [];
      if (more.length < 30) setHasMorePosts(false);
      if (more.length > 0) {
        setPosts(prev => {
          const existingIds = new Set(prev.map(p => p.id));
          const merged = [...prev, ...more.filter((p: Post) => !existingIds.has(p.id))];
          return merged;
        });
        setVisiblePostsCount(prev => prev + 15);
      } else {
        setHasMorePosts(false);
      }
    } catch (e) {}
    finally {
      setLoadingMorePosts(false);
    }
  };

  const loadMembers = async (resolvedOwnerId?: string) => {
    try {
      const res = await d1Client.communities.getMembers(communityId);
      const items = res.data?.data || res.data || [];
      setMembers(items);
      if (user) {
        const ownerId = resolvedOwnerId || community?.owner_id;
        setIsMember(items.some((m: any) => m.user_id === user.id) || ownerId === user.id);
      }
    } catch (e) {}
  };

  const loadAnnouncements = async () => {
    try {
      const res = await d1Client.communities.getAnnouncements(communityId);
      setAnnouncements(res.data?.data || res.data || []);
    } catch (e) {}
  };

  const loadRules = async () => {
    try {
      const res = await d1Client.communities.getRules(communityId);
      setRules(res.data?.data || res.data || []);
    } catch (e) {}
  };

  const handleToggleMembership = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (joining) return;

    setJoining(true);
    try {
      if (isMember && !isOwner) {
        await d1Client.communities.leave(communityId);
        setIsMember(false);
        setMembers(prev => prev.filter(m => m.user_id !== user.id));
      } else if (!isMember) {
        await d1Client.communities.join(communityId);
        setIsMember(true);
        setMembers(prev => [...prev, {
          id: `${communityId}_${user.id}`,
          community_id: communityId,
          user_id: user.id,
          joined_at: new Date().toISOString(),
          profiles: {
            id: user.id,
            full_name: user.user_metadata?.full_name || 'Membro Konecta',
            avatar_url: user.user_metadata?.avatar_url
          }
        }]);
      }
    } catch (err) {
      console.warn('Erro na adesão à comunidade:', err);
    } finally {
      setJoining(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!postContent.trim() && !postImageFile) return;

    setPublishingPost(true);
    try {
      let imageUrl = '';
      if (postImageFile) {
        imageUrl = await uploadToCloudinary(postImageFile, (p) => setPostUploadProgress(p), { kind: 'post', userId: user?.id });
      }

      const res = await d1Client.posts.create({
        content: postContent.trim(),
        image_url: imageUrl || undefined,
        community_id: communityId
      });

      if (res.data) {
        const newPost = res.data?.data || res.data;
        setPosts(prev => [newPost, ...prev]);
        setPostContent('');
        setPostImageFile(null);
        if (postImagePreview) URL.revokeObjectURL(postImagePreview);
        setPostImagePreview(null);
        setPostUploadProgress(0);
        setPostSuccess(true);
        await new Promise((r) => setTimeout(r, 900));
      }
    } catch (err: any) {
      console.error('Erro ao publicar no feed da comunidade:', err);
      showToast(err.message || 'Erro ao publicar no feed da comunidade.', 'error');
    } finally {
      setPublishingPost(false);
      setPostSuccess(false);
    }
  };

  const handleLikePost = async (postId: string) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const currentlyLiked = !!userLikes[postId];
    const newLiked = !currentlyLiked;

    // Optimistic UI update
    setUserLikes(prev => ({ ...prev, [postId]: newLiked }));
    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        const count = p.likes_count || 0;
        return { ...p, likes_count: newLiked ? count + 1 : Math.max(0, count - 1) };
      }
      return p;
    }));

    const result = await d1Client.posts.toggleLike(postId, currentlyLiked);
    if (result && typeof result.liked === 'boolean') {
      setUserLikes(prev => ({ ...prev, [postId]: result.liked }));
    }
  };

  const toggleComments = async (postId: string) => {
    const next = !expandedComments[postId];
    setExpandedComments(prev => ({ ...prev, [postId]: next }));
    if (next && !postComments[postId]) {
      const res = await d1Client.posts.getComments(postId);
      setPostComments(prev => ({ ...prev, [postId]: res.data?.data || res.data || [] }));
    }
  };

  const handleAddComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const text = commentInputs[postId]?.trim();
    if (!text) return;

    setCommentInputs(prev => ({ ...prev, [postId]: '' }));

    const opt: CommentItem = {
      id: crypto.randomUUID(),
      post_id: postId,
      user_id: user.id,
      content: text,
      created_at: new Date().toISOString(),
      profiles: {
        id: user.id,
        full_name: user.user_metadata?.full_name || 'Membro Konecta'
      }
    };

    setPostComments(prev => ({ ...prev, [postId]: [...(prev[postId] || []), opt] }));
    setPosts(prev => prev.map(p => p.id === postId ? { ...p, comments_count: (p.comments_count || 0) + 1 } : p));

    await d1Client.posts.addComment(postId, text);
  };

  const handleReplyComment = async (postId: string, parentCommentId: string, text: string) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const cleanText = text.trim();
    if (!cleanText) return;

    const opt: CommentItem = {
      id: crypto.randomUUID(),
      post_id: postId,
      user_id: user.id,
      parent_comment_id: parentCommentId,
      content: cleanText,
      created_at: new Date().toISOString(),
      profiles: {
        id: user.id,
        full_name: user.user_metadata?.full_name || 'Membro Konecta',
        avatar_url: user.user_metadata?.avatar_url
      }
    };

    setPostComments(prev => ({ ...prev, [postId]: [...(prev[postId] || []), opt] }));
    setPosts(prev => prev.map(p => p.id === postId ? { ...p, comments_count: (p.comments_count || 0) + 1 } : p));

    await d1Client.posts.addComment(postId, cleanText, parentCommentId);
  };

  const handleDeletePost = async (postId: string) => {
    try {
      const res = await d1Client.posts.delete(postId);
      if (res?.error) throw new Error(typeof res.error === 'string' ? res.error : res.error.message || 'Erro ao eliminar');
      setPosts(prev => prev.filter(p => p.id !== postId));
      showToast('Publicação eliminada com sucesso.', 'success');
    } catch (err: any) {
      console.error('Erro ao eliminar publicação:', err);
      showToast(err?.message || 'Não foi possível eliminar a publicação.', 'error');
    }
  };

  const handleReportPost = async (postId: string) => {
    const reason = window.prompt('Motivo da denúncia (ex: Conteúdo impróprio, spam, assédio):');
    if (!reason || !reason.trim()) return;
    try {
      const res = await d1Client.reports.create({
        target_id: postId,
        target_type: 'post',
        reason: reason.trim()
      });
      if (res.error) throw new Error(res.error);
      showToast('Denúncia enviada. Obrigado.', 'success');
    } catch (err: any) {
      console.error('Erro ao submeter denúncia:', err);
      showToast('Erro ao submeter denúncia.', 'error');
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !annTitle.trim() || !annBody.trim()) return;

    setPublishingAnn(true);
    try {
      const res = await d1Client.communities.createAnnouncement(communityId, annTitle, annBody);
      if (res.data) {
        setAnnouncements(prev => [res.data?.data || res.data, ...prev]);
        setAnnTitle('');
        setAnnBody('');
      }
    } catch (e: any) {
      console.error('Erro ao publicar anúncio:', e);
      showToast('Erro ao publicar anúncio.', 'error');
    } finally {
      setPublishingAnn(false);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !ruleTitle.trim() || !ruleBody.trim()) return;

    setPublishingRule(true);
    try {
      const res = await d1Client.communities.createRule(communityId, ruleTitle, ruleBody, rules.length + 1);
      if (res.data) {
        setRules(prev => [...prev, res.data?.data || res.data]);
        setRuleTitle('');
        setRuleBody('');
      }
    } catch (e: any) {
      console.error('Erro ao adicionar regra:', e);
      showToast('Erro ao adicionar regra.', 'error');
    } finally {
      setPublishingRule(false);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!isOwner) return;
    setRules(prev => prev.filter(r => r.id !== ruleId));
    await d1Client.communities.deleteRule(ruleId);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;

    setSavingSettings(true);
    try {
      await d1Client.communities.update(communityId, {
        name: editName.trim(),
        description: editDesc.trim(),
        avatar_url: editAvatar,
        cover_url: editCover,
        visibility: editVisibility
      });

      setCommunity(prev => prev ? {
        ...prev,
        name: editName.trim(),
        description: editDesc.trim(),
        avatar_url: editAvatar,
        cover_url: editCover,
        visibility: editVisibility
      } : null);

      showToast('Configurações da comunidade guardadas com sucesso!', 'success');
    } catch (err: any) {
      console.error('Erro ao guardar configurações:', err);
      showToast(err.message || 'Erro ao guardar configurações.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUploadImage = async (file: File, type: 'avatar' | 'cover') => {
    try {
      const url = await uploadToCloudinary(file, undefined, { kind: type, userId: user?.id });
      if (type === 'avatar') setEditAvatar(url);
      else setEditCover(url);
    } catch (err: any) {
      console.error('Erro ao carregar imagem:', err);
      showToast(err?.message || 'Erro ao carregar imagem.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-konecta-navy"></div>
      </div>
    );
  }

  if (!community) {
    return (
      <div className="max-w-xl mx-auto py-24 text-center px-4">
        <h2 className="text-xl font-bold text-konecta-navy mb-2">Comunidade não encontrada</h2>
        <button onClick={onBack} className="btn-primary py-2 px-6 text-xs mt-4">
          Voltar às Comunidades
        </button>
      </div>
    );
  }

  const tabs = [
    { id: 'inicio', label: 'Início', Icon: HomeIcon },
    { id: 'feed', label: 'Feed', Icon: Rss, badge: posts.length },
    { id: 'sobre', label: 'Sobre', Icon: Info },
    { id: 'publicacoes', label: 'Publicações', Icon: LayoutGrid },
    { id: 'membros', label: 'Membros', Icon: Users, badge: members.length },
    { id: 'anuncios', label: 'Anúncios', Icon: Megaphone, badge: announcements.length },
    { id: 'regras', label: 'Regras', Icon: Scale, badge: rules.length },
    ...(isOwner ? [{ id: 'configuracoes', label: 'Configurações e Gestão', Icon: SettingsIcon }] : [])
  ];

  return (
    <SwipeBackContainer onBack={onBack} enabled={!publishingPost}>
    <div className="communities-page">
      <div className="communities-content space-y-4">
        {/* Back button */}
        <button
          onClick={onBack}
          className="community-secondary inline-flex items-center gap-2 text-xs"
        >
          <ArrowLeft size={16} />
          <span>Voltar às Comunidades</span>
        </button>

        {/* Community Profile Banner */}
        <div className="community-profile">
          <div className="community-profile-cover">
            {community.cover_url ? (
              <img src={community.cover_url} alt={community.name} />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#DCE8F8] text-[#173F7D]/30">
                <Users size={72} />
              </div>
            )}
          </div>

          <div className="community-profile-info flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white p-1 overflow-hidden border border-[#E4E6EB] shadow-xs shrink-0">
                {community.avatar_url ? (
                  <img src={community.avatar_url} alt={community.name} className="w-full h-full object-cover rounded-xl" />
                ) : (
                  <div className="w-full h-full bg-[#173F7D] rounded-xl flex items-center justify-center font-bold text-white text-xl">
                    {community.name.charAt(0)}
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <h1 className="community-profile-title truncate">{community.name}</h1>
                <div className="community-profile-meta flex items-center gap-2 flex-wrap">
                  <span>{community.visibility === 'private' ? 'Privada' : 'Comunidade pública'}</span>
                  <span>·</span>
                  <span>{members.length} {members.length === 1 ? 'Membro' : 'Membros'}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {isOwner ? (
                <button
                  onClick={() => setActiveTab('configuracoes')}
                  className="community-primary text-xs inline-flex items-center gap-1.5"
                >
                  <SlidersHorizontal size={15} />
                  <span>Gerir Comunidade</span>
                </button>
              ) : (
                <button
                  onClick={handleToggleMembership}
                  disabled={joining}
                  className={isMember ? 'community-joined' : 'community-primary text-xs'}
                >
                  {joining ? 'A processar...' : isMember ? 'Membro Ativo ✓' : 'Aderir à Comunidade'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tabs Navigation Bar */}
        <div className="community-tabs">
          {tabs.map(tab => {
            const TabIcon = tab.Icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`community-tab ${activeTab === tab.id ? 'active' : ''}`}
              >
                <TabIcon size={15} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${
                    activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-white text-[#65676B]'
                  }`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Contents */}
        <div className="space-y-4">
          {/* TAB 1: INÍCIO */}
          {activeTab === 'inicio' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 space-y-4">
                {/* Quick Post Box */}
                {isMember && (
                  <div className="community-composer space-y-3">
                    <div className="flex gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#F0F2F5] overflow-hidden shrink-0 border border-[#E4E6EB]">
                        {user?.user_metadata?.avatar_url ? (
                          <img src={user.user_metadata.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center font-bold text-[#1877F2] text-xs">
                            {user?.user_metadata?.full_name?.charAt(0) || 'U'}
                          </div>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={postContent}
                        onChange={e => setPostContent(e.target.value)}
                        placeholder={`Publicar algo em ${community.name}...`}
                      />
                    </div>

                  {postImagePreview && (
                    <div className="relative inline-block ml-13">
                      <img src={postImagePreview} alt="" className="w-24 h-24 object-cover rounded-xl border border-gray-200" />
                      <button
                        onClick={() => { setPostImageFile(null); setPostImagePreview(null); }}
                        className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
                      >
                        ×
                      </button>
                    </div>
                  )}

                  <div className="flex justify-between items-center pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => postFileRef.current?.click()}
                      className="flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-konecta-navy"
                    >
                      <ImageIcon size={17} className="text-konecta-gold" />
                      Foto / Anexo
                    </button>
                    <input
                      type="file"
                      ref={postFileRef}
                      className="hidden"
                      accept="image/*"
                      onChange={e => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setPostImageFile(f);
                          setPostImagePreview(URL.createObjectURL(f));
                        }
                      }}
                    />
                    <button
                      onClick={handleCreatePost}
                      disabled={publishingPost || (!postContent.trim() && !postImageFile)}
                      className="community-primary py-2 px-6 text-xs"
                    >
                      {publishingPost ? 'A publicar...' : 'Publicar'}
                    </button>
                  </div>
                </div>
              )}

              {/* Feed preview */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-konecta-navy">
                  Publicações Recentes no Feed ({posts.length})
                </h3>
                {posts.length === 0 ? (
                  <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-gray-200">
                    <MessageSquare size={34} className="text-gray-300 mx-auto mb-2" />
                    <p className="text-xs text-gray-400">Ainda não existem publicações nesta comunidade.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {posts.slice(0, visiblePostsCount).map(post => (
                      <div key={post.id} className="community-post space-y-3 overflow-hidden">
                        <div className="community-post-header">
                          <div 
                            onClick={() => (post.user_id || (post as any).author_id) && onSelectUser?.(post.user_id || (post as any).author_id)}
                            className="flex items-center gap-2.5 cursor-pointer group/author"
                          >
                            <StoryRingAvatar
                              userId={post.user_id || (post as any).author_id}
                              avatarUrl={post.profiles?.avatar_url}
                              name={post.profiles?.full_name || 'Membro Konecta'}
                              sizeClass="w-10 h-10"
                              imageSize={44}
                              fallbackTextClass="text-xs font-bold text-[#173F7D] bg-[#F0F2F5]"
                            />
                            <div>
                              <h4 className="text-sm font-bold text-[#1C1E21] group-hover/author:underline">{post.profiles?.full_name || 'Membro Konecta'}</h4>
                              <span className="text-xs text-[#65676B]">{new Date(post.created_at).toLocaleDateString('pt-AO')}</span>
                            </div>
                          </div>
                          {user?.id && (user.id === post.user_id || user.id === (post as any).author_id) && (
                            <PromotePostButton postId={post.id} supabase={supabase} />
                          )}
                        </div>
                      <p
                        onClick={() => onOpenFullscreenPost?.(post)}
                        className="text-sm text-[#1C1E21] leading-relaxed whitespace-pre-wrap cursor-pointer"
                      >
                        <LinkifiedText text={post.content} />
                      </p>
                      <DetectedLinkCards text={post.content} maxCards={1} compact className="my-2" />
                      {(post.music_track || post.audio_url) && (
                        <div className="my-2">
                          <PostAudioPlayer
                            postId={post.id}
                            track={post.music_track}
                            audioUrl={post.audio_url}
                            startMs={post.music_start_ms}
                            endMs={post.music_end_ms}
                            volume={post.music_volume}
                          />
                        </div>
                      )}
                      {post.image_url && (
                        <div className="relative rounded-lg max-h-96 w-full overflow-hidden">
                          <PinchZoomImage
                            src={post.image_url}
                            fallbackSrc={post.image_url}
                            alt=""
                            mode="inline"
                            loading="eager"
                            onClick={() => onOpenFullscreenPost ? onOpenFullscreenPost(post) : onImageClick(post.image_url!)}
                            className="rounded-lg max-h-96 w-full overflow-hidden cursor-pointer relative block"
                            imgClassName="rounded-lg max-h-96 w-full h-auto object-cover block"
                          />
                          {(post.music_track || post.audio_url) && (
                            <PostMusicSoundOverlay postId={post.id} />
                          )}
                        </div>
                      )}
                      <div className="flex items-center gap-4 pt-2 border-t border-[#E4E6EB] text-xs">
                        <button
                          onClick={() => handleLikePost(post.id)}
                          aria-label="Adoro"
                          title="Adoro"
                          className={`flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg font-semibold transition-colors ${
                            userLikes[post.id] ? 'text-[#E41E3F] bg-red-50' : 'text-[#65676B] hover:bg-[#F0F2F5]'
                          }`}
                        >
                          <Heart size={19} className={userLikes[post.id] ? 'fill-[#E41E3F] text-[#E41E3F]' : ''} />
                          {(post.likes_count || 0) > 0 && <span className="tabular-nums font-bold">{post.likes_count}</span>}
                        </button>
                        <button
                          onClick={() => onOpenFullscreenPost ? onOpenFullscreenPost(post) : toggleComments(post.id)}
                          aria-label="Comentar"
                          title="Comentar"
                          className="flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-[#65676B] hover:bg-[#F0F2F5] font-semibold"
                        >
                          <MessageCircle size={19} />
                          {(post.comments_count || 0) > 0 && <span className="tabular-nums font-bold">{post.comments_count}</span>}
                        </button>
                      </div>

                      {/* Comments Drawer */}
                      {expandedComments[post.id] && (
                        <div className="pt-3 border-t border-[#E4E6EB] space-y-3">
                          <ThreadedCommentsList
                            comments={postComments[post.id] || []}
                            user={user}
                            onRequireAuth={onOpenAuth}
                            onSelectUser={onSelectUser}
                            onAddReply={(parentId, text) => handleReplyComment(post.id, parentId, text)}
                            emptyText="Ainda sem comentários. Sê o primeiro a comentar!"
                            maxHeightClass="max-h-96 overflow-y-auto pr-1"
                          />
                          <form onSubmit={e => handleAddComment(post.id, e)} className="flex gap-2 pt-1">
                            <input
                              type="text"
                              value={commentInputs[post.id] || ''}
                              onChange={e => setCommentInputs(prev => ({ ...prev, [post.id]: e.target.value }))}
                              placeholder="Escreve um comentário..."
                              className="flex-1 bg-[#F0F2F5] border border-[#E4E6EB] rounded-full px-4 py-2 text-xs"
                            />
                            <button
                              type="submit"
                              aria-label="Enviar comentário"
                              title="Enviar comentário"
                              className="w-9 h-9 rounded-full bg-[#1877F2] hover:bg-[#0866D1] text-white flex items-center justify-center shrink-0"
                            >
                              <Send size={15} />
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                    ))}
                    {(posts.length > visiblePostsCount || hasMorePosts) && (
                      <div className="pt-4 flex justify-center">
                        <button
                          type="button"
                          onClick={handleLoadMoreCommunityPosts}
                          disabled={loadingMorePosts}
                          className="px-6 py-2 rounded-full bg-white border border-gray-200 hover:border-konecta-navy text-xs font-bold text-konecta-navy shadow-xs transition-all disabled:opacity-50"
                        >
                          {loadingMorePosts ? 'A carregar...' : 'Carregar mais publicações'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Sidebar info */}
            <div className="space-y-4">
              {/* About Box */}
              <div className="community-post space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#173F7D]">Sobre a Comunidade</h3>
                <p className="text-xs text-[#65676B] leading-relaxed whitespace-pre-wrap">{community.description}</p>
                <div className="pt-3 border-t border-[#E4E6EB] text-[11px] text-[#65676B] space-y-1">
                  <p>Criada em {new Date(community.created_at).toLocaleDateString('pt-AO')}</p>
                  <p>Visibilidade: {community.visibility === 'private' ? 'Apenas para Membros' : 'Pública para todos'}</p>
                </div>
              </div>

              {/* Rules preview */}
              <div className="community-post space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#173F7D]">Regras Principais</h3>
                  <button onClick={() => setActiveTab('regras')} className="text-xs text-[#1877F2] font-bold">Ver todas</button>
                </div>
                {rules.length === 0 ? (
                  <p className="text-xs text-[#65676B] italic">Nenhuma regra definida ainda.</p>
                ) : (
                  <div className="space-y-2">
                    {rules.slice(0, 3).map((r, i) => (
                      <div key={r.id} className="text-xs bg-[#F0F2F5] p-2.5 rounded-xl">
                        <span className="font-bold text-[#1C1E21]">{i + 1}. {r.title}</span>
                        <p className="text-[#65676B] text-[11px] mt-0.5">{r.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Announcements preview */}
              <div className="community-post space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#173F7D]">Anúncios Oficiais</h3>
                  <button onClick={() => setActiveTab('anuncios')} className="text-xs text-[#1877F2] font-bold">Ver todos</button>
                </div>
                {announcements.length === 0 ? (
                  <p className="text-xs text-[#65676B] italic">Sem anúncios no momento.</p>
                ) : (
                  <div className="space-y-2">
                    {announcements.slice(0, 2).map(a => (
                      <div key={a.id} className="p-3 bg-[#E6EFFB]/60 border border-[#DCE8F8] rounded-xl space-y-1">
                        <span className="font-bold text-xs text-[#173F7D]">{a.title}</span>
                        <p className="text-[11px] text-[#65676B] line-clamp-2">{a.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: FEED COMPLETO DA COMUNIDADE */}
        {activeTab === 'feed' && (
          <div className="max-w-5xl mx-auto space-y-4">
            {isMember && (
              <div className="community-composer space-y-3">
                <textarea
                  rows={3}
                  value={postContent}
                  onChange={e => setPostContent(e.target.value)}
                  placeholder={`Publicar no feed de ${community.name}...`}
                />
                <div className="flex justify-between items-center pt-1">
                  <button
                    type="button"
                    onClick={() => postFileRef.current?.click()}
                    className="community-secondary flex items-center gap-2 text-xs py-2 px-3"
                  >
                    <ImageIcon size={18} className="text-[#1877F2]" />
                    <span>Anexar Fotografia</span>
                  </button>
                  <button
                    onClick={handleCreatePost}
                    disabled={publishingPost || (!postContent.trim() && !postImageFile)}
                    className="community-primary text-xs py-2.5 px-6"
                  >
                    {publishingPost ? 'A publicar...' : 'Publicar'}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {posts.map(post => {
                const isPostOwner = user?.id === post.user_id || user?.id === (post as any).author_id;
                const commentsList = postComments[post.id] || [];

                return (
                  <div key={post.id} className="community-post space-y-3 overflow-hidden">
                    <div className="community-post-header">
                      <div 
                        onClick={() => (post.user_id || (post as any).author_id) && onSelectUser?.(post.user_id || (post as any).author_id)}
                        className="flex items-center gap-3 cursor-pointer group/author"
                      >
                        <StoryRingAvatar
                          userId={post.user_id || (post as any).author_id}
                          avatarUrl={post.profiles?.avatar_url}
                          name={post.profiles?.full_name || 'Membro'}
                          sizeClass="w-10 h-10"
                          imageSize={44}
                          fallbackTextClass="text-xs font-bold text-[#173F7D] bg-[#F0F2F5]"
                        />
                        <div>
                          <h4 className="text-sm font-bold text-[#1C1E21] group-hover/author:underline">{post.profiles?.full_name || 'Membro'}</h4>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs text-[#65676B]">{new Date(post.created_at).toLocaleDateString('pt-AO')}</span>
                            <PinnedFooterIndicator targetType="post" targetId={post.id} />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isPostOwner && (
                          <PromotePostButton postId={post.id} supabase={supabase} />
                        )}
                        <ContentMenu
                          targetId={post.id}
                          targetType="post"
                          isOwner={isPostOwner}
                          postData={{
                            content: post.content,
                            image_url: post.image_url,
                          }}
                          onDelete={() => handleDeletePost(post.id)}
                          onReport={() => handleReportPost(post.id)}
                          onShare={() => openShareSheet({
                            targetId: post.id,
                            targetType: 'post',
                            title: post.content ? post.content.substring(0, 50) : 'Publicação Konecta',
                            authorName: post.profiles?.full_name || 'Membro Konecta',
                            thumbnail: post.image_url || undefined
                          })}
                        />
                      </div>
                    </div>

                    <div 
                      onClick={() => onOpenFullscreenPost?.(post)}
                      className="cursor-pointer space-y-3"
                    >
                      <p className="text-sm text-[#1C1E21] leading-relaxed whitespace-pre-wrap"><LinkifiedText text={post.content} /></p>
                      <DetectedLinkCards text={post.content} maxCards={1} compact className="my-2" />
                      {post.image_url && (
                        <img
                          src={post.image_url}
                          alt=""
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenFullscreenPost ? onOpenFullscreenPost(post) : onImageClick(post.image_url!);
                          }}
                          className="rounded-lg max-h-96 w-full object-cover hover:opacity-95 transition-opacity"
                        />
                      )}
                    </div>

                    <div className="flex items-center gap-4 pt-2 border-t border-[#E4E6EB] text-xs">
                      <button 
                        onClick={() => handleLikePost(post.id)} 
                        aria-label="Adoro"
                        title="Adoro"
                        className={`flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg font-semibold transition-colors ${
                          userLikes[post.id] ? 'text-[#E41E3F] bg-red-50' : 'text-[#65676B] hover:bg-[#F0F2F5]'
                        }`}
                      >
                        <Heart size={19} className={userLikes[post.id] ? 'fill-[#E41E3F] text-[#E41E3F]' : ''} />
                        {(post.likes_count || 0) > 0 && <span className="tabular-nums font-bold">{post.likes_count}</span>}
                      </button>
                      <button
                        onClick={() => onOpenFullscreenPost ? onOpenFullscreenPost(post) : toggleComments(post.id)}
                        aria-label="Comentar"
                        title="Comentar"
                        className="flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-[#65676B] hover:bg-[#F0F2F5] font-semibold"
                      >
                        <MessageCircle size={19} />
                        {(post.comments_count || 0) > 0 && <span className="tabular-nums font-bold">{post.comments_count}</span>}
                      </button>
                    </div>

                    {/* Accordion Comments Section */}
                    {expandedComments[post.id] && (
                      <div className="pt-3 border-t border-[#E4E6EB] space-y-3">
                        <ThreadedCommentsList
                          comments={commentsList}
                          user={user}
                          onRequireAuth={onOpenAuth}
                          onSelectUser={onSelectUser}
                          onAddReply={(parentId, text) => handleReplyComment(post.id, parentId, text)}
                          emptyText="Ainda sem comentários. Sê o primeiro a comentar!"
                          maxHeightClass="max-h-96 overflow-y-auto pr-1"
                        />

                        <form onSubmit={(e) => handleAddComment(post.id, e)} className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={commentInputs[post.id] || ''}
                            onChange={(e) => setCommentInputs(prev => ({ ...prev, [post.id]: e.target.value }))}
                            placeholder="Escreve um comentário..."
                            className="flex-1 bg-[#F0F2F5] border border-[#E4E6EB] rounded-full px-4 py-2 text-xs text-[#1C1E21] focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!commentInputs[post.id]?.trim()}
                            aria-label="Enviar comentário"
                            title="Enviar comentário"
                            className="w-9 h-9 rounded-full bg-[#1877F2] hover:bg-[#0866D1] text-white flex items-center justify-center shrink-0 disabled:opacity-40"
                          >
                            <Send size={15} />
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: SOBRE */}
        {activeTab === 'sobre' && (
          <div className="max-w-2xl mx-auto community-post p-6 space-y-5">
            <h3 className="text-lg font-bold text-[#1C1E21]">Sobre {community.name}</h3>
            <p className="text-sm text-[#65676B] leading-relaxed whitespace-pre-wrap">{community.description}</p>
            <div className="grid grid-cols-2 gap-4 pt-5 border-t border-[#E4E6EB] text-xs">
              <div>
                <span className="font-bold text-[#65676B] uppercase text-[10px] block">Membros Registados</span>
                <span className="text-base font-bold text-[#173F7D]">{members.length}</span>
              </div>
              <div>
                <span className="font-bold text-[#65676B] uppercase text-[10px] block">Total de Publicações</span>
                <span className="text-base font-bold text-[#173F7D]">{posts.length}</span>
              </div>
              <div>
                <span className="font-bold text-[#65676B] uppercase text-[10px] block">Visibilidade</span>
                <span className="text-base font-bold text-[#173F7D]">{community.visibility === 'private' ? 'Privada' : 'Pública'}</span>
              </div>
              <div>
                <span className="font-bold text-[#65676B] uppercase text-[10px] block">Data de Criação</span>
                <span className="text-base font-bold text-[#173F7D]">{new Date(community.created_at).toLocaleDateString('pt-AO')}</span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: PUBLICAÇÕES & FOTOGRAFIAS */}
        {(activeTab === 'publicacoes' || activeTab === 'fotografias') && (
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-konecta-navy mb-4">Galeria de Mídia da Comunidade</h3>
            {posts.filter(p => p.image_url).length === 0 ? (
              <div className="p-16 text-center bg-white rounded-3xl border border-dashed border-gray-200">
                <ImageIcon size={34} className="text-gray-300 mx-auto mb-2" />
                <p className="text-xs text-gray-400">Nenhuma fotografia partilhada nesta comunidade ainda.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {posts.filter(p => p.image_url).map(p => (
                  <div
                    key={p.id}
                    onClick={() => onImageClick(p.image_url!)}
                    className="h-44 rounded-2xl overflow-hidden bg-gray-100 cursor-pointer hover:opacity-90 border border-gray-100 shadow-xs"
                  >
                    <img src={p.image_url!} alt="" className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: MEMBROS */}
        {activeTab === 'membros' && (
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#173F7D]">Membros da Comunidade ({members.length})</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {members.map(m => (
                <div
                  key={m.id}
                  onClick={() => m.user_id && onSelectUser(m.user_id)}
                  className="community-member cursor-pointer hover:shadow-sm transition-shadow"
                >
                  <StoryRingAvatar
                    userId={m.user_id}
                    avatarUrl={m.profiles?.avatar_url}
                    name={m.profiles?.full_name || 'Membro Konecta'}
                    sizeClass="w-11 h-11"
                    imageSize={48}
                    fallbackTextClass="font-bold text-[#173F7D] text-sm bg-[#E6EFFB]"
                  />
                  <div className="truncate">
                    <h4 className="font-bold text-sm text-[#1C1E21] truncate">{m.profiles?.full_name || 'Membro Konecta'}</h4>
                    <span className="text-xs text-[#65676B] block">
                      Aderiu a {new Date(m.joined_at).toLocaleDateString('pt-AO')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 6: ANÚNCIOS */}
        {activeTab === 'anuncios' && (
          <div className="max-w-3xl mx-auto space-y-4">
            {isOwner && (
              <form onSubmit={handleCreateAnnouncement} className="community-post space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#173F7D]">Publicar Novo Anúncio Oficial</h4>
                <input
                  type="text"
                  required
                  placeholder="Título do anúncio..."
                  value={annTitle}
                  onChange={e => setAnnTitle(e.target.value)}
                  className="w-full bg-[#F0F2F5] border border-[#E4E6EB] rounded-xl px-4 py-2.5 text-xs text-[#1C1E21]"
                />
                <textarea
                  rows={3}
                  required
                  placeholder="Mensagem do anúncio para todos os membros..."
                  value={annBody}
                  onChange={e => setAnnBody(e.target.value)}
                  className="w-full bg-[#F0F2F5] border border-[#E4E6EB] rounded-xl p-3 text-xs text-[#1C1E21] resize-none"
                />
                <button
                  type="submit"
                  disabled={publishingAnn || !annTitle.trim() || !annBody.trim()}
                  className="community-primary py-2 px-6 text-xs"
                >
                  {publishingAnn ? 'A publicar...' : 'Lançar Anúncio'}
                </button>
              </form>
            )}

            <div className="space-y-3">
              {announcements.length === 0 ? (
                <div className="community-post p-12 text-center">
                  <Megaphone size={34} className="text-[#65676B]/40 mx-auto mb-2" />
                  <p className="text-xs text-[#65676B]">Nenhum anúncio oficial publicado ainda.</p>
                </div>
              ) : (
                announcements.map(ann => (
                  <div key={ann.id} className="community-post border-l-4 border-l-[#1877F2] space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-[#1C1E21]">{ann.title}</h4>
                      <span className="text-xs text-[#65676B]">{new Date(ann.created_at).toLocaleDateString('pt-AO')}</span>
                    </div>
                    <p className="text-xs text-[#65676B] leading-relaxed whitespace-pre-wrap">{ann.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 7: REGRAS */}
        {activeTab === 'regras' && (
          <div className="max-w-3xl mx-auto space-y-4">
            {isOwner && (
              <form onSubmit={handleCreateRule} className="community-post space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#173F7D]">Adicionar Regra de Convivência</h4>
                <input
                  type="text"
                  required
                  placeholder="Título da regra (ex: Seja respeitoso nos comentários)..."
                  value={ruleTitle}
                  onChange={e => setRuleTitle(e.target.value)}
                  className="w-full bg-[#F0F2F5] border border-[#E4E6EB] rounded-xl px-4 py-2.5 text-xs text-[#1C1E21]"
                />
                <textarea
                  rows={2}
                  required
                  placeholder="Explicação detalhada da regra..."
                  value={ruleBody}
                  onChange={e => setRuleBody(e.target.value)}
                  className="w-full bg-[#F0F2F5] border border-[#E4E6EB] rounded-xl p-3 text-xs text-[#1C1E21] resize-none"
                />
                <button
                  type="submit"
                  disabled={publishingRule || !ruleTitle.trim() || !ruleBody.trim()}
                  className="community-primary py-2 px-6 text-xs"
                >
                  {publishingRule ? 'A adicionar...' : 'Gravar Regra'}
                </button>
              </form>
            )}

            <div className="space-y-3">
              {rules.length === 0 ? (
                <div className="community-post p-12 text-center">
                  <Scale size={34} className="text-[#65676B]/40 mx-auto mb-2" />
                  <p className="text-xs text-[#65676B]">Nenhuma regra definida ainda.</p>
                </div>
              ) : (
                rules.map((rule, idx) => (
                  <div key={rule.id} className="community-post flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <h4 className="text-sm font-bold text-[#1C1E21]">
                        {idx + 1}. {rule.title}
                      </h4>
                      <p className="text-xs text-[#65676B] leading-relaxed">{rule.body}</p>
                    </div>
                    {isOwner && (
                      <button
                        onClick={() => handleDeleteRule(rule.id)}
                        className="text-[#65676B] hover:text-red-500 p-1"
                        title="Eliminar regra"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 8: CONFIGURAÇÕES E GESTÃO (PARA OWNER) */}
        {activeTab === 'configuracoes' && isOwner && (
          <div className="max-w-2xl mx-auto community-post p-6 space-y-5">
            <h3 className="text-lg font-bold text-[#1C1E21]">Gestão e Configurações da Comunidade</h3>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#1C1E21] mb-1.5">
                  Nome da Comunidade
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  className="w-full bg-[#F0F2F5] border border-[#E4E6EB] rounded-xl px-4 py-2.5 text-xs text-[#1C1E21]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#1C1E21] mb-1.5">
                  Descrição e Propósito
                </label>
                <textarea
                  rows={4}
                  required
                  value={editDesc}
                  onChange={e => setEditDesc(e.target.value)}
                  className="w-full bg-[#F0F2F5] border border-[#E4E6EB] rounded-xl p-3 text-xs text-[#1C1E21] resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#1C1E21] mb-1.5">
                    Avatar da Comunidade
                  </label>
                  <div
                    onClick={() => avatarFileRef.current?.click()}
                    className="h-28 bg-[#F0F2F5] border-2 border-dashed border-[#E4E6EB] rounded-xl flex items-center justify-center cursor-pointer overflow-hidden relative"
                  >
                    {editAvatar ? (
                      <img src={editAvatar} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-[11px] font-bold text-[#65676B]">Carregar Avatar</span>
                    )}
                  </div>
                  <input
                    type="file"
                    ref={avatarFileRef}
                    className="hidden"
                    accept="image/*"
                    onChange={e => e.target.files?.[0] && handleUploadImage(e.target.files[0], 'avatar')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#1C1E21] mb-1.5">
                    Capa da Comunidade
                  </label>
                  <div
                    onClick={() => coverFileRef.current?.click()}
                    className="h-28 bg-[#F0F2F5] border-2 border-dashed border-[#E4E6EB] rounded-xl flex items-center justify-center cursor-pointer overflow-hidden relative"
                  >
                    {editCover ? (
                      <img src={editCover} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-[11px] font-bold text-[#65676B]">Carregar Capa</span>
                    )}
                  </div>
                  <input
                    type="file"
                    ref={coverFileRef}
                    className="hidden"
                    accept="image/*"
                    onChange={e => e.target.files?.[0] && handleUploadImage(e.target.files[0], 'cover')}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#1C1E21] mb-1.5">
                  Privacidade
                </label>
                <select
                  value={editVisibility}
                  onChange={e => setEditVisibility(e.target.value)}
                  className="w-full bg-[#F0F2F5] border border-[#E4E6EB] rounded-xl px-3 py-2 text-xs text-[#1C1E21]"
                >
                  <option value="public">Pública (visível para todos os utilizadores)</option>
                  <option value="private">Privada (apenas membros aprovados)</option>
                </select>
              </div>

              <div className="pt-4 border-t border-[#E4E6EB] flex justify-end">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="community-primary py-2.5 px-8 text-xs"
                >
                  {savingSettings ? 'A guardar...' : 'Guardar Alterações'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>

    <ModernPublishProgressModal
      isOpen={publishingPost || publishingAnn}
      progress={postUploadProgress > 0 ? postUploadProgress : undefined}
      isDone={postSuccess}
      subtitle="A preparar e publicar o teu conteúdo para a comunidade."
    />
    </div>
    </SwipeBackContainer>
  );
};
