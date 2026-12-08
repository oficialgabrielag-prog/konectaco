import React, { useState, useEffect } from 'react';
import {
  Search,
  User,
  ShieldCheck,
  AlertTriangle,
  Ban,
  CheckCircle,
  Eye,
  X,
  Loader2,
  Clock,
  FileText,
  Video,
  Flag,
  KeyRound,
  RefreshCw
} from 'lucide-react';
import { d1Client } from '../../../lib/d1Client';
import { useToast } from '../../../context/UIContext';
import { RealContentMediaPreview } from '../../../components/RealContentMediaPreview';
import { RealVerificationSealIcon, RealCommunitiesIcon } from '../../../components/RealisticIcons';

interface AdminUsersPanelProps {
  currentUserId?: string;
  refreshSignal?: number;
  onActionCompleted?: () => void;
}

export const AdminUsersPanel: React.FC<AdminUsersPanelProps> = ({
  currentUserId,
  refreshSignal = 0,
  onActionCompleted
}) => {
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'suspended' | 'verified'>('all');
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [userDetail, setUserDetail] = useState<any | null>(null);

  // Action states inside inspector
  const [actionReason, setActionReason] = useState('');
  const [suspendDays, setSuspendDays] = useState('');
  const [warningSeverity, setWarningSeverity] = useState<'notice' | 'warning' | 'severe'>('warning');
  const [selectedRoles, setSelectedRoles] = useState<string[]>(['member']);
  const [submitting, setSubmitting] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await d1Client.admin.listUsers({
        q: query.trim() || undefined,
        status: statusFilter === 'all' ? undefined : statusFilter,
        limit: 80
      });
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        setUsers(res.users || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao carregar utilizadores.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers();
    }, 220);
    return () => clearTimeout(timer);
  }, [query, statusFilter, refreshSignal]);

  const openUserDetail = async (userId: string) => {
    setSelectedUserId(userId);
    setDetailLoading(true);
    setUserDetail(null);
    setActionReason('');
    setSuspendDays('');
    try {
      const res = await d1Client.admin.getUserDetail(userId);
      if (res.error || !res.user) {
        showToast(res.error || 'Perfil não encontrado.', 'error');
        setSelectedUserId(null);
        return;
      }
      setUserDetail(res.user);
      const rolesArr = Array.isArray(res.user.roles) && res.user.roles.length > 0 ? res.user.roles : ['member'];
      setSelectedRoles(rolesArr);
    } catch (err: any) {
      showToast(err?.message || 'Erro ao carregar detalhes do utilizador.', 'error');
      setSelectedUserId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleSuspend = async (nextStatus: 'suspended' | 'active') => {
    if (!userDetail) return;
    if (nextStatus === 'suspended' && actionReason.trim().length < 3) {
      showToast('Indica a justificação da suspensão (mín. 3 caracteres).', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const daysNum = suspendDays.trim() ? Number(suspendDays) : undefined;
      await d1Client.admin.updateUserStatus(userDetail.user_id || userDetail.id, {
        status: nextStatus,
        reason: actionReason.trim() || (nextStatus === 'active' ? 'Conta reativada pela administração.' : ''),
        durationDays: daysNum && daysNum > 0 ? daysNum : undefined
      });
      showToast(
        nextStatus === 'suspended' ? 'Conta suspensa com registo em auditoria.' : 'Conta reativada com sucesso!',
        'success'
      );
      setActionReason('');
      setSuspendDays('');
      await Promise.all([loadUsers(), openUserDetail(userDetail.user_id || userDetail.id)]);
      onActionCompleted?.();
    } catch (err: any) {
      showToast(err?.message || 'Falha ao atualizar estado da conta.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendWarning = async () => {
    if (!userDetail) return;
    if (actionReason.trim().length < 3) {
      showToast('Indica o motivo da advertência (mín. 3 caracteres).', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await d1Client.admin.warnUser(userDetail.user_id || userDetail.id, {
        reason: actionReason.trim(),
        severity: warningSeverity
      });
      showToast('Advertência registada e utilizador notificado.', 'success');
      setActionReason('');
      await Promise.all([loadUsers(), openUserDetail(userDetail.user_id || userDetail.id)]);
      onActionCompleted?.();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao aplicar advertência.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRoles = async () => {
    if (!userDetail) return;
    setSubmitting(true);
    try {
      const targetId = userDetail.user_id || userDetail.id;
      const cleaned = selectedRoles.length > 0 ? selectedRoles : ['member'];
      const res = await d1Client.admin.updateUserRoles(targetId, cleaned);
      setSelectedRoles(res.roles || cleaned);
      showToast('Permissões atualizadas com sucesso no Supabase.', 'success');
      await loadUsers();
      onActionCompleted?.();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao atualizar permissões.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleRole = (role: string) => {
    setSelectedRoles((prev) => {
      if (prev.includes(role)) {
        const next = prev.filter((r) => r !== role);
        return next.length > 0 ? next : ['member'];
      }
      return Array.from(new Set([...prev, role]));
    });
  };

  return (
    <section className="space-y-6">
      {/* Header + Filters */}
      <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-konecta-navy flex items-center gap-2">
              <RealCommunitiesIcon size={20} />
              Gestão de Utilizadores e Permissões
            </h3>
            <p className="text-xs text-gray-500">
              Pesquisa contas, consulta publicações, denúncias, estado de verificação, advertências e permissões (`user_roles`).
            </p>
          </div>
          <button
            type="button"
            onClick={loadUsers}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-bold text-konecta-navy hover:bg-gray-50 flex items-center gap-1.5 self-start md:self-auto"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Atualizar Lista
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pesquisar por nome, @username ou província..."
              className="input-konecta w-full pl-10 text-xs"
            />
          </div>

          <div className="flex bg-gray-100 p-1 rounded-xl gap-1">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'verified', label: 'Verificados' },
              { id: 'suspended', label: 'Suspensos' }
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id as any)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  statusFilter === f.id ? 'bg-white text-konecta-navy shadow-xs' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* User List */}
      {loading ? (
        <div className="py-16 text-center bg-white rounded-3xl border border-gray-100">
          <Loader2 size={24} className="animate-spin mx-auto text-konecta-navy" />
          <p className="text-xs text-gray-400 mt-2">A carregar utilizadores...</p>
        </div>
      ) : errorMsg ? (
        <div className="p-8 text-center bg-white rounded-3xl border border-red-200 space-y-3">
          <p className="text-xs font-semibold text-red-600">{errorMsg}</p>
          <button type="button" onClick={loadUsers} className="btn-primary px-4 py-2 text-xs">
            Tentar Novamente
          </button>
        </div>
      ) : users.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-3xl border border-dashed border-gray-200">
          <User size={32} className="text-gray-300 mx-auto mb-2" />
          <p className="text-xs text-gray-500">Nenhum utilizador encontrado com estes filtros.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {users.map((u) => {
            const isSuspended = u.account_status === 'suspended';
            const roles: string[] = Array.isArray(u.roles) && u.roles.length ? u.roles : ['member'];
            return (
              <div
                key={u.user_id || u.id}
                className={`p-5 rounded-2xl border bg-white shadow-2xs flex flex-col justify-between gap-4 ${
                  isSuspended ? 'border-red-200 bg-red-50/20' : 'border-gray-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-full bg-konecta-navy/10 text-konecta-navy font-extrabold flex items-center justify-center overflow-hidden shrink-0">
                    {u.avatar_url ? (
                      <img src={u.avatar_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      (u.full_name || 'M').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-sm text-konecta-navy truncate">{u.full_name}</span>
                      {u.is_verified && (
                        <RealVerificationSealIcon size={16} />
                      )}
                      {isSuspended && (
                        <span className="text-[9px] font-black uppercase bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full">
                          Suspenso
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 truncate">
                      @{u.username || 'membro'} {u.province ? `· ${u.province}` : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {roles.map((r) => (
                        <span
                          key={r}
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            r === 'admin'
                              ? 'bg-konecta-navy text-konecta-gold'
                              : r === 'moderator'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {r}
                        </span>
                      ))}
                      {Number(u.warnings_count) > 0 && (
                        <span className="text-[10px] font-bold bg-orange-100 text-orange-800 px-2 py-0.5 rounded-full">
                          {u.warnings_count} advertência(s)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-gray-100 text-[11px] text-gray-400">
                  <span>
                    {u.last_seen_at
                      ? `Visto: ${new Date(u.last_seen_at).toLocaleDateString('pt-AO')}`
                      : `Criado: ${new Date(u.created_at).toLocaleDateString('pt-AO')}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => openUserDetail(u.user_id || u.id)}
                    className="btn-primary py-1.5 px-3 text-xs font-bold flex items-center gap-1"
                  >
                    <Eye size={12} /> Gerir Conta
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* User Inspector Modal */}
      {selectedUserId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-6 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-konecta-gold">
                  Dossier do Utilizador
                </span>
                <h3 className="text-xl font-bold text-konecta-navy">
                  {userDetail?.display_name || userDetail?.username || 'Carregando...'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className="p-2 rounded-xl hover:bg-gray-100 text-gray-500"
              >
                <X size={18} />
              </button>
            </div>

            {detailLoading || !userDetail ? (
              <div className="py-12 text-center">
                <Loader2 size={24} className="animate-spin mx-auto text-konecta-navy" />
              </div>
            ) : (
              <div className="space-y-6 text-xs">
                {/* Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 p-4 rounded-2xl border border-gray-100">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-gray-400 block">Estado Conta</span>
                    <span className={`font-extrabold ${userDetail.account_status === 'suspended' ? 'text-red-600' : 'text-emerald-600'}`}>
                      {userDetail.account_status === 'suspended' ? 'Suspensa' : 'Ativa'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-gray-400 block">Verificação</span>
                    <span className="font-bold text-konecta-navy">
                      {userDetail.is_verified ? 'Verificado (LIVE)' : 'Não verificado'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-gray-400 block">Publicações / Reels</span>
                    <span className="font-bold text-konecta-navy">
                      {(userDetail.posts || []).length} posts · {(userDetail.reels || []).length} reels
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-gray-400 block">Denúncias / Alertas</span>
                    <span className="font-bold text-konecta-navy">
                      {(userDetail.reports || []).length} den. · {(userDetail.warnings || []).length} adv.
                    </span>
                  </div>
                </div>

                {/* Role Permissions (user_roles) */}
                <div className="p-4 rounded-2xl border border-gray-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-konecta-navy flex items-center gap-1.5">
                      <KeyRound size={15} className="text-konecta-gold" />
                      Permissões na Plataforma (`user_roles`)
                    </h4>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSaveRoles}
                      className="btn-primary py-1.5 px-3 text-xs font-bold"
                    >
                      Guardar Permissões
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {['member', 'moderator', 'admin'].map((role) => (
                      <label key={role} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 cursor-pointer font-bold capitalize">
                        <input
                          type="checkbox"
                          checked={selectedRoles.includes(role)}
                          disabled={role === 'admin' && (userDetail.user_id || userDetail.id) === currentUserId}
                          onChange={() => toggleRole(role)}
                          className="rounded text-konecta-navy"
                        />
                        {role}
                      </label>
                    ))}
                  </div>
                </div>

                {/* Moderation Actions: Warn or Suspend/Reactivate */}
                <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/40 space-y-3">
                  <h4 className="font-bold text-konecta-navy flex items-center gap-1.5">
                    <AlertTriangle size={15} className="text-amber-600" />
                    Ações Administrativas (Advertência / Suspensão)
                  </h4>
                  <textarea
                    rows={2}
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    placeholder="Justificação administrativa oficial (registada em moderation_actions e notificada ao utilizador)..."
                    className="input-konecta w-full text-xs bg-white resize-none"
                  />
                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={warningSeverity}
                      onChange={(e) => setWarningSeverity(e.target.value as any)}
                      className="input-konecta text-xs bg-white"
                    >
                      <option value="notice">Aviso Leve</option>
                      <option value="warning">Advertência Formal</option>
                      <option value="severe">Advertência Grave</option>
                    </select>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSendWarning}
                      className="py-2 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-1.5"
                    >
                      <AlertTriangle size={13} /> Aplicar Advertência
                    </button>

                    <div className="flex items-center gap-2 ml-auto">
                      {userDetail.account_status !== 'suspended' ? (
                        <>
                          <input
                            type="number"
                            min="1"
                            max="365"
                            value={suspendDays}
                            onChange={(e) => setSuspendDays(e.target.value)}
                            placeholder="Dias (opcional)"
                            className="input-konecta w-28 text-xs bg-white"
                          />
                          <button
                            type="button"
                            disabled={submitting || (userDetail.user_id || userDetail.id) === currentUserId}
                            onClick={() => handleToggleSuspend('suspended')}
                            className="py-2 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <Ban size={13} /> Suspender Conta
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleToggleSuspend('active')}
                          className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5"
                        >
                          <CheckCircle size={13} /> Reativar Conta
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* History Tabs Grid: Posts, Warnings, Verification, Reports */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl border border-gray-200 space-y-2.5">
                    <h5 className="font-bold text-konecta-navy flex items-center gap-1.5">
                      <FileText size={14} className="text-konecta-gold" /> Publicações Recentes
                    </h5>
                    {(userDetail.posts || []).length === 0 ? (
                      <p className="text-gray-400">Sem publicações.</p>
                    ) : (
                      <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                        {(userDetail.posts || []).slice(0, 8).map((p: any) => (
                          <div key={p.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-gray-700 line-clamp-2">{p.body || 'Publicação multimédia'}</span>
                              <span className="text-[10px] font-bold uppercase text-gray-400 shrink-0">{p.status}</span>
                            </div>
                            {(p.video_url || p.image_url || p.thumbnail_url) && (
                              <RealContentMediaPreview
                                contentType="post"
                                imageUrl={p.image_url}
                                videoUrl={p.video_url}
                                thumbnailUrl={p.thumbnail_url}
                                title={p.body}
                                variant="admin-compact"
                                onOpenImage={(url) => setLightboxUrl(url)}
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl border border-gray-200 space-y-2.5">
                    <h5 className="font-bold text-konecta-navy flex items-center gap-1.5">
                      <Video size={14} className="text-konecta-gold" /> Reels Recentes
                    </h5>
                    {(userDetail.reels || []).length === 0 ? (
                      <p className="text-gray-400">Sem Reels.</p>
                    ) : (
                      <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                        {(userDetail.reels || []).slice(0, 8).map((r: any) => (
                          <div key={r.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-gray-700 line-clamp-2">{r.caption || 'Reel Konecta'}</span>
                              <span className="text-[10px] font-bold uppercase text-gray-400 shrink-0">{r.status}</span>
                            </div>
                            <RealContentMediaPreview
                              contentType="reel"
                              videoUrl={r.video_url}
                              thumbnailUrl={r.thumbnail_url}
                              title={r.caption || 'Reel'}
                              variant="admin-card"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl border border-gray-200 space-y-2">
                    <h5 className="font-bold text-konecta-navy flex items-center gap-1.5">
                      <Clock size={14} className="text-amber-600" /> Histórico de Advertências
                    </h5>
                    {(userDetail.warnings || []).length === 0 ? (
                      <p className="text-gray-400">Nenhuma advertência registada.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {(userDetail.warnings || []).map((w: any) => (
                          <div key={w.id} className="p-2 rounded-xl bg-amber-50/70 border border-amber-100">
                            <div className="flex justify-between text-[10px] font-bold text-amber-800">
                              <span className="uppercase">{w.severity}</span>
                              <span>{new Date(w.created_at).toLocaleDateString('pt-AO')}</span>
                            </div>
                            <p className="text-gray-700 mt-0.5">{w.reason}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl border border-gray-200 space-y-2">
                    <h5 className="font-bold text-konecta-navy flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-blue-600" /> Estado de Verificação & Denúncias
                    </h5>
                    {(userDetail.verificationRequests || []).map((v: any) => (
                      <div key={v.id} className="p-2 rounded-xl bg-blue-50/60 flex justify-between text-[11px]">
                        <span>Pedido KYC ({v.didit_workflow_type || 'BI'})</span>
                        <span className="font-bold uppercase text-blue-800">{v.status}</span>
                      </div>
                    ))}
                    {(userDetail.reports || []).length > 0 && (
                      <div className="space-y-1">
                        {(userDetail.reports || []).slice(0, 3).map((rep: any) => (
                          <div key={rep.id} className="p-2 rounded-xl bg-red-50/50 flex items-center gap-2 text-[11px]">
                            <Flag size={11} className="text-red-500 shrink-0" />
                            <span className="truncate">{rep.reason}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {(userDetail.verificationRequests || []).length === 0 && (userDetail.reports || []).length === 0 && (
                      <p className="text-gray-400">Sem pedidos ou denúncias diretas.</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Fechar imagem"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X size={20} />
          </button>
          <img
            src={lightboxUrl}
            alt="Pré-visualização ampliada"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </section>
  );
};
