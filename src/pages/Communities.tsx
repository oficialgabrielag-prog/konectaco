import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Community, CommunityMember } from '../types';
import { supabase } from '../lib/supabaseClient';
import { useT } from '../context/LanguageContext';
import { useUI } from '../context/UIContext';
import { Users, Check, X, Search, Plus } from 'lucide-react';
import { ModernPublishProgressModal } from '../components/ModernPublishProgressModal';

interface CommunitiesProps {
  user: any;
  onOpenAuth: () => void;
  onNavigateTab: (tab: string) => void;
  setActiveCommunitySlug: (slug: string) => void;
  setActiveCommunityId: (id: string) => void;
}

export const Communities: React.FC<CommunitiesProps> = ({
  user,
  onOpenAuth,
  onNavigateTab,
  setActiveCommunitySlug,
  setActiveCommunityId
}) => {
  const { t } = useT();
  const { showToast } = useUI();
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Local Search & Filter
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'joined' | 'popular'>('all');

  // User membership tracking
  const [joinedMap, setJoinedMap] = useState<Record<string, boolean>>({});
  const [memberCounts, setMemberCounts] = useState<Record<string, number>>({});
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});

  // Community Details Modal
  const [selectedCommunity, setSelectedCommunity] = useState<Community | null>(null);
  const [communityMembers] = useState<CommunityMember[]>([]);
  const [loadingMembers] = useState(false);

  // Create Community Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    fetchCommunities();
  }, [user]);

  const fetchCommunities = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('communities')
        .select('*, community_members(user_id)')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const joined: Record<string, boolean> = {};
      const counts: Record<string, number> = {};

      const comList = (data || []).map((c: any) => {
        const membersArr = Array.isArray(c.community_members) ? c.community_members : [];
        const isUserMember = Boolean(
          user?.id &&
            (c.owner_id === user.id || membersArr.some((m: any) => m.user_id === user.id))
        );
        joined[c.id] = isUserMember;
        counts[c.id] = membersArr.length;
        return {
          ...c,
          member_count: membersArr.length
        };
      });

      setCommunities(comList);
      setJoinedMap(joined);
      setMemberCounts(counts);
      setError(null);
    } catch (err: any) {
      console.warn('Aviso ao carregar comunidades:', err?.message || err);
      setError(t('error.general'));
    } finally {
      setLoading(false);
    }
  };

  const handleToggleMembership = async (e: React.MouseEvent, communityId: string) => {
    e.stopPropagation();
    if (!user) {
      onOpenAuth();
      return;
    }

    const targetComm = communities.find((c) => c.id === communityId);
    if (targetComm && targetComm.owner_id === user.id) {
      setActiveCommunityId(communityId);
      if (targetComm.slug) setActiveCommunitySlug(targetComm.slug);
      onNavigateTab('community-detail');
      return;
    }

    const isMember = Boolean(joinedMap[communityId]);
    setActionLoading(prev => ({ ...prev, [communityId]: true }));

    setJoinedMap(prev => ({ ...prev, [communityId]: !isMember }));
    setMemberCounts(prev => ({
      ...prev,
      [communityId]: isMember 
        ? Math.max(0, (prev[communityId] || 1) - 1) 
        : (prev[communityId] || 0) + 1
    }));

    try {
      if (isMember) {
        const { error: delErr } = await supabase
          .from('community_members')
          .delete()
          .match({ community_id: communityId, user_id: user.id });
        if (delErr) throw delErr;
      } else {
        const { error: insErr } = await supabase
          .from('community_members')
          .insert({ community_id: communityId, user_id: user.id, joined_at: new Date().toISOString() });
        if (insErr && insErr.code !== '23505') throw insErr;
      }
    } catch (err: any) {
      console.warn('Aviso ao aderir/sair da comunidade:', err?.message || err);
      setJoinedMap(prev => ({ ...prev, [communityId]: isMember }));
      setMemberCounts(prev => ({
        ...prev,
        [communityId]: isMember
          ? (prev[communityId] || 0) + 1
          : Math.max(0, (prev[communityId] || 1) - 1)
      }));
    } finally {
      setActionLoading(prev => ({ ...prev, [communityId]: false }));
    }
  };

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!name.trim() || !description.trim() || creating) return;

    setCreating(true);
    try {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString().slice(-4);
      const { data, error } = await supabase
        .from('communities')
        .insert({
          name: name.trim(),
          description: description.trim(),
          owner_id: user.id,
          slug,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();
        
      if (error) throw error;
      
      await supabase.from('community_members').insert({
        community_id: data.id,
        user_id: user.id,
        joined_at: new Date().toISOString()
      });

      setShowCreateModal(false);
      setName('');
      setDescription('');
      fetchCommunities();
    } catch (err: any) {
      console.warn('Aviso ao criar comunidade:', err?.message || err);
      showToast(err?.message || t('error.general'), 'error');
    } finally {
      setCreating(false);
    }
  };

  const filteredCommunities = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    let list = communities.filter((c) => {
      const matchesSearch =
        !query ||
        (c.name || '').toLowerCase().includes(query) ||
        (c.description || '').toLowerCase().includes(query);

      if (!matchesSearch) return false;

      if (activeFilter === 'joined') {
        const isOwner = c.owner_id === user?.id;
        return Boolean(joinedMap[c.id] || isOwner);
      }
      return true;
    });

    if (activeFilter === 'popular') {
      list = [...list].sort((a, b) => (memberCounts[b.id] || 0) - (memberCounts[a.id] || 0));
    }

    return list;
  }, [communities, searchTerm, activeFilter, joinedMap, memberCounts, user?.id]);

  return (
    <div className="communities-page">
      <div className="communities-content">
        {/* Heading Card */}
        <header className="communities-heading">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <h1>{t('communities.title')}</h1>
              <p className="mb-0 md:mb-0">
                {t('communities.desc')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!user) onOpenAuth();
                else setShowCreateModal(true);
              }}
              className="community-primary whitespace-nowrap inline-flex items-center justify-center gap-2 text-sm self-start md:self-auto shrink-0"
            >
              <Plus size={18} strokeWidth={2.5} />
              <span>{t('communities.create_btn')}</span>
            </button>
          </div>
        </header>

        {/* Search Bar */}
        <div className="community-search">
          <Search size={18} className="text-[#65676B] shrink-0" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Pesquisar comunidades por nome ou tema..."
            aria-label="Pesquisar comunidades"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="text-[#65676B] hover:text-[#1C1E21] p-1"
              aria-label="Limpar pesquisa"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div className="community-categories">
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`community-category ${activeFilter === 'all' ? 'active' : ''}`}
          >
            Todas ({communities.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('joined')}
            className={`community-category ${activeFilter === 'joined' ? 'active' : ''}`}
          >
            As minhas comunidades
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('popular')}
            className={`community-category ${activeFilter === 'popular' ? 'active' : ''}`}
          >
            Mais populares
          </button>
        </div>

        {/* Content States */}
        {loading ? (
          <div className="flex justify-center py-24">
            <div className="animate-spin rounded-full h-11 w-11 border-t-2 border-b-2 border-[#1877F2]"></div>
          </div>
        ) : error ? (
          <div className="bg-white border border-[#E4E6EB] p-8 rounded-[14px] text-center max-w-lg mx-auto">
            <p className="font-bold text-[#1C1E21]">{t('common.error')}</p>
            <p className="text-sm text-[#65676B] mt-2">{error}</p>
            <button onClick={fetchCommunities} className="mt-4 community-primary text-xs">
              {t('create.retry')}
            </button>
          </div>
        ) : filteredCommunities.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-[14px] border border-[#E4E6EB] px-4">
            <Users className="w-12 h-12 text-[#65676B]/40 mx-auto mb-3" />
            <p className="text-[#1C1E21] font-bold text-base">
              {searchTerm || activeFilter !== 'all'
                ? 'Nenhuma comunidade encontrada para este filtro'
                : t('communities.empty')}
            </p>
            <p className="text-xs text-[#65676B] mt-1">
              {searchTerm || activeFilter !== 'all'
                ? 'Tenta outro termo de pesquisa ou muda a categoria selecionada.'
                : t('communities.empty_hint')}
            </p>
            {!searchTerm && activeFilter === 'all' && (
              <button
                onClick={() => (user ? setShowCreateModal(true) : onOpenAuth())}
                className="mt-5 community-primary text-xs"
              >
                {t('communities.publish_first')}
              </button>
            )}
          </div>
        ) : (
          <div className="communities-grid">
            {filteredCommunities.map((community) => {
              const isOwner = community.owner_id === user?.id;
              const isMember = Boolean(joinedMap[community.id] || isOwner);
              const membersTotal = memberCounts[community.id] || 0;
              const isLoading = actionLoading[community.id];
              const coverImg = community.cover_url || community.avatar_url;

              return (
                <motion.div
                  key={community.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => {
                    setActiveCommunityId(community.id);
                    if (community.slug) setActiveCommunitySlug(community.slug);
                    onNavigateTab('community-detail');
                  }}
                  className="community-card cursor-pointer"
                >
                  {/* Cover */}
                  <div className="community-cover">
                    {coverImg ? (
                      <img src={coverImg} alt={community.name} />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#E6EFFB] text-[#173F7D]">
                        <Users size={42} strokeWidth={1.7} />
                      </div>
                    )}
                  </div>

                  {/* Details & Actions */}
                  <div className="community-details">
                    <div>
                      <h3 className="community-name line-clamp-1">{community.name}</h3>
                      <p className="community-description line-clamp-2">
                        {community.description}
                      </p>
                      <div className="community-members tabular-nums">
                        {membersTotal} {membersTotal === 1 ? t('communities.member') : t('communities.members')}
                      </div>
                    </div>

                    <div className="community-actions">
                      {isOwner ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveCommunitySlug(community.slug || '');
                            setActiveCommunityId(community.id);
                            onNavigateTab('community-settings');
                          }}
                          className="community-secondary text-xs py-2 px-3"
                        >
                          {t('communities.setup')}
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-[#65676B]">
                          {isMember ? 'Já és membro' : 'Comunidade aberta'}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={(e) => handleToggleMembership(e, community.id)}
                        disabled={isLoading}
                        className={
                          isOwner || isMember
                            ? 'community-joined'
                            : 'community-primary text-xs py-2.5 px-4'
                        }
                      >
                        {isLoading ? (
                          '...'
                        ) : isOwner ? (
                          <>
                            <Check size={14} strokeWidth={2.5} />
                            <span>Membro</span>
                          </>
                        ) : isMember ? (
                          <>
                            <Check size={14} strokeWidth={2.5} />
                            <span>{t('communities.joined').replace(' ✓', '')}</span>
                          </>
                        ) : (
                          <span>{t('communities.join')}</span>
                        )}
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Community Details Modal */}
        <AnimatePresence>
          {selectedCommunity && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="community-modal shadow-2xl max-h-[90vh] overflow-y-auto space-y-5"
              >
                <div className="flex items-start justify-between border-b border-[#E4E6EB] pb-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#1877F2]">Comunidade</span>
                    <h3 className="text-xl font-bold text-[#1C1E21] mt-1">{selectedCommunity.name}</h3>
                  </div>
                  <button
                    onClick={() => setSelectedCommunity(null)}
                    className="text-[#65676B] hover:text-[#1C1E21] p-2 rounded-full"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#65676B] mb-2">{t('communities.about')}</h4>
                  <p className="text-sm text-[#1C1E21] leading-relaxed whitespace-pre-wrap">
                    {selectedCommunity.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#E4E6EB]">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#65676B]">
                      {t('communities.active_members')} ({communityMembers.length})
                    </h4>
                    <button
                      onClick={(e) => handleToggleMembership(e, selectedCommunity.id)}
                      className="community-primary text-xs py-2 px-4"
                    >
                      {joinedMap[selectedCommunity.id] ? t('communities.leave') : t('communities.join')}
                    </button>
                  </div>

                  {loadingMembers ? (
                    <div className="py-8 flex justify-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-[#1877F2]"></div>
                    </div>
                  ) : communityMembers.length === 0 ? (
                    <p className="text-xs text-[#65676B] italic py-4">{t('communities.no_members')}</p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {communityMembers.map((m) => (
                        <div key={m.id} className="community-member">
                          <div className="w-10 h-10 rounded-full bg-[#E4E6EB] overflow-hidden shrink-0">
                            {m.profiles?.avatar_url ? (
                              <img src={m.profiles.avatar_url} alt="" className="community-member-avatar" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center font-bold text-xs text-[#173F7D]">
                                {m.profiles?.full_name?.charAt(0) || 'U'}
                              </div>
                            )}
                          </div>
                          <div className="truncate">
                            <p className="text-xs font-bold text-[#1C1E21] truncate">
                              {m.profiles?.full_name || 'Membro Konecta'}
                            </p>
                            <p className="text-[11px] text-[#65676B]">
                              {m.profiles?.province || 'Angola'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Create Community Modal */}
        <AnimatePresence>
          {showCreateModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="community-modal shadow-2xl space-y-5"
              >
                <div className="flex items-center justify-between border-b border-[#E4E6EB] pb-4">
                  <h3 className="text-lg font-bold text-[#1C1E21]">{t('communities.new_community_title')}</h3>
                  <button
                    onClick={() => setShowCreateModal(false)}
                    className="text-[#65676B] hover:text-[#1C1E21] p-2 rounded-full"
                  >
                    <X size={20} />
                  </button>
                </div>

                <form onSubmit={handleCreateCommunity} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#1C1E21] uppercase tracking-wider mb-1.5">
                      {t('communities.community_name')}
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t('communities.community_name_placeholder')}
                      className="w-full bg-[#F0F2F5] border border-[#E4E6EB] rounded-lg px-4 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1C1E21] uppercase tracking-wider mb-1.5">
                      {t('communities.mission')}
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder={t('communities.mission_placeholder')}
                      className="w-full bg-[#F0F2F5] border border-[#E4E6EB] rounded-lg p-3.5 text-sm resize-none"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-4 border-t border-[#E4E6EB]">
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(false)}
                      className="community-secondary text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={creating || !name.trim() || !description.trim()}
                      className="community-primary text-xs"
                    >
                      {creating ? t('communities.creating') : 'Criar Comunidade'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>

      <ModernPublishProgressModal
        isOpen={creating}
        subtitle="A criar e publicar a tua comunidade."
      />
    </div>
  );
};
