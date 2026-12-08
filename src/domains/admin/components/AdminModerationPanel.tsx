import React, { useState, useEffect, useRef } from 'react';
import {
  Flag,
  MessageSquareWarning,
  ShieldCheck,
  Scale,
  History,
  CheckCircle,
  XCircle,
  Ban,
  AlertTriangle,
  Loader2,
  RefreshCw,
  Trash2,
  X,
  Pin
} from 'lucide-react';
import { d1Client } from '../../../lib/d1Client';
import { useToast } from '../../../context/UIContext';
import { RealContentMediaPreview } from '../../../components/RealContentMediaPreview';
import { RealOrgShieldCrestIcon } from '../../../components/RealisticIcons';
import { PinToFooterModal } from '../../../components/PinToFooterModal';

interface AdminModerationPanelProps {
  refreshSignal?: number;
  onActionCompleted?: () => void;
}

export const AdminModerationPanel: React.FC<AdminModerationPanelProps> = ({
  refreshSignal = 0,
  onActionCompleted
}) => {
  const { showToast } = useToast();
  const [subTab, setSubTab] = useState<'reports' | 'comment_reports' | 'queue' | 'appeals' | 'actions'>('reports');
  const [statusFilter, setStatusFilter] = useState<'pending' | 'all'>('pending');
  const [loading, setLoading] = useState(true);

  const [reports, setReports] = useState<any[]>([]);
  const [commentReports, setCommentReports] = useState<any[]>([]);
  const [queue, setQueue] = useState<any[]>([]);
  const [appeals, setAppeals] = useState<any[]>([]);
  const [actions, setActions] = useState<any[]>([]);

  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [queueErrorMap, setQueueErrorMap] = useState<Record<string, string>>({});
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [pinModalItem, setPinModalItem] = useState<any | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const overview = await d1Client.admin.getModerationOverview();
      if (overview?.success) {
        const nextReports = overview.reports || [];
        const nextQueue = overview.queue || [];
        setReports(nextReports);
        setCommentReports(overview.commentReports || []);
        setQueue(nextQueue);
        setAppeals(overview.appeals || []);
        setActions(overview.actions || []);
        const pendingReportsCount = nextReports.filter((r: any) => isPendingStatus(r.status)).length;
        const pendingQueueCount = nextQueue.filter((q: any) => isPendingStatus(q.status)).length;
        if (pendingReportsCount === 0 && pendingQueueCount > 0 && subTab === 'reports') {
          setSubTab('queue');
        }
      } else {
        const [qRes, appRes, actRes, repRes] = await Promise.all([
          d1Client.admin.getModerationQueue(),
          d1Client.admin.listAppeals(),
          d1Client.admin.listActions(),
          d1Client.reports.list()
        ]);
        setQueue(qRes?.data?.data || qRes?.data || []);
        setAppeals(appRes?.data?.data || appRes?.data || []);
        setActions(actRes?.data?.data || actRes?.data || []);
        setReports(repRes?.data?.data || repRes?.data || []);
      }
    } catch (err: any) {
      showToast(err?.message || 'Erro ao carregar dados de moderação.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [refreshSignal]);

  const broadcastModerationUpdates = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('konecta-posts-updated'));
      window.dispatchEvent(new CustomEvent('konecta-reels-updated'));
      window.dispatchEvent(new CustomEvent('konecta-notifications-updated'));
    }
  };

  const handleResolveReport = async (
    reportId: string,
    decision: 'approve_content' | 'remove_content' | 'dismiss_report' | 'suspend_user' | 'warn_user'
  ) => {
    const justification = (noteMap[reportId] || '').trim();
    if (justification.length < 3) {
      showToast('Escreve uma justificação administrativa (mín. 3 caracteres).', 'error');
      return;
    }
    setBusyId(reportId);
    try {
      await d1Client.admin.resolveReport(reportId, { decision, justification });
      showToast('Decisão aplicada e registada no histórico de auditoria.', 'success');
      setNoteMap((prev) => ({ ...prev, [reportId]: '' }));
      await loadData();
      broadcastModerationUpdates();
      onActionCompleted?.();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao processar denúncia.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveCommentReport = async (
    reportId: string,
    decision: 'approve_content' | 'remove_content' | 'dismiss_report' | 'warn_user'
  ) => {
    const justification = (noteMap[`c_${reportId}`] || '').trim();
    if (justification.length < 3) {
      showToast('Escreve uma justificação administrativa (mín. 3 caracteres).', 'error');
      return;
    }
    setBusyId(`c_${reportId}`);
    try {
      await d1Client.admin.resolveCommentReport(reportId, { decision, justification });
      showToast('Denúncia de comentário resolvida.', 'success');
      setNoteMap((prev) => ({ ...prev, [`c_${reportId}`]: '' }));
      await loadData();
      broadcastModerationUpdates();
      onActionCompleted?.();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao resolver denúncia de comentário.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleQueueDecision = async (queueId: string, action: 'approve' | 'reject' | 'escalate') => {
    const busyKey = `q_${queueId}`;
    if (inFlightKeysRef.current.has(busyKey)) return;

    const reason = (noteMap[busyKey] || '').trim();
    if (reason.length < 3) {
      const msg = 'Motivo obrigatório para moderation_decide (mín. 3 caracteres).';
      setQueueErrorMap((prev) => ({ ...prev, [busyKey]: msg }));
      showToast(msg, 'error');
      return;
    }

    inFlightKeysRef.current.add(busyKey);
    setBusyId(busyKey);
    setQueueErrorMap((prev) => {
      if (!prev[busyKey]) return prev;
      const next = { ...prev };
      delete next[busyKey];
      return next;
    });

    try {
      const res = await d1Client.admin.takeModerationAction(queueId, action, reason);
      if (res?.error) {
        throw new Error(res.error.message || 'Erro na fila de moderação');
      }
      if (res?.data && typeof res.data === 'object' && res.data.success === false) {
        throw new Error(res.data.error || 'O servidor não confirmou a decisão de moderação.');
      }
      const actionLabel =
        action === 'approve'
          ? 'Conteúdo aprovado e publicado com sucesso.'
          : action === 'reject'
            ? 'Conteúdo rejeitado e removido com sucesso.'
            : 'Item escalado para revisão prioritária.';
      showToast(actionLabel, 'success');
      setNoteMap((prev) => ({ ...prev, [busyKey]: '' }));
      await loadData();
      broadcastModerationUpdates();
      onActionCompleted?.();
    } catch (err: any) {
      const errMsg = err?.message || 'Falha ao processar item da fila.';
      setQueueErrorMap((prev) => ({ ...prev, [busyKey]: errMsg }));
      showToast(errMsg, 'error');
    } finally {
      inFlightKeysRef.current.delete(busyKey);
      setBusyId(null);
    }
  };

  const handleDecideAppeal = async (appealId: string, accept: boolean) => {
    const note = (noteMap[`a_${appealId}`] || '').trim();
    if (note.length < 3) {
      showToast('Indica a justificação da decisão do recurso (mín. 3 caracteres).', 'error');
      return;
    }
    setBusyId(`a_${appealId}`);
    try {
      const res = await d1Client.admin.decideAppeal(appealId, accept, note);
      if (res?.error) throw new Error(res.error.message || 'Erro ao decidir recurso');
      showToast(accept ? 'Recurso aceite e conteúdo restaurado.' : 'Recurso indeferido.', 'success');
      await loadData();
      broadcastModerationUpdates();
      onActionCompleted?.();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao decidir recurso.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const isPendingStatus = (st?: string) =>
    !st || ['open', 'pending', 'assigned', 'escalated', 'review'].includes(st.toLowerCase());

  const visibleReports = statusFilter === 'pending' ? reports.filter((r) => isPendingStatus(r.status)) : reports;
  const visibleCommentReports =
    statusFilter === 'pending' ? commentReports.filter((r) => isPendingStatus(r.status)) : commentReports;
  const visibleQueue = statusFilter === 'pending' ? queue.filter((q) => isPendingStatus(q.status)) : queue;
  const visibleAppeals = statusFilter === 'pending' ? appeals.filter((a) => isPendingStatus(a.status)) : appeals;

  return (
    <section className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-xs space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-100 pb-4">
        <div>
          <h3 className="text-lg font-bold text-konecta-navy flex items-center gap-2">
            <RealOrgShieldCrestIcon size={21} />
            Central de Denúncias, Moderação e Recursos
          </h3>
          <p className="text-xs text-gray-500">
            Todas as denúncias alimentam automaticamente a fila (`content_moderation_queue`) e gravam auditoria em `moderation_actions`.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex bg-gray-100 p-1 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                statusFilter === 'pending' ? 'bg-konecta-navy text-white' : 'text-gray-600'
              }`}
            >
              Pendentes
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                statusFilter === 'all' ? 'bg-konecta-navy text-white' : 'text-gray-600'
              }`}
            >
              Todos
            </button>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold text-konecta-navy hover:bg-gray-50 flex items-center gap-1.5"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Atualizar
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'reports', label: 'Denúncias', count: reports.filter((r) => isPendingStatus(r.status)).length, Icon: Flag },
          { id: 'comment_reports', label: 'Comentários', count: commentReports.filter((r) => isPendingStatus(r.status)).length, Icon: MessageSquareWarning },
          { id: 'queue', label: 'Fila de Moderação', count: queue.filter((q) => isPendingStatus(q.status)).length, Icon: ShieldCheck },
          { id: 'appeals', label: 'Recursos', count: appeals.filter((a) => isPendingStatus(a.status)).length, Icon: Scale },
          { id: 'actions', label: 'Auditoria', count: actions.length, Icon: History }
        ].map(({ id, label, count, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              subTab === id ? 'bg-konecta-navy text-white shadow-xs' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            <Icon size={14} />
            <span>{label}</span>
            {count > 0 && (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${subTab === id ? 'bg-konecta-gold text-konecta-navy' : 'bg-white text-konecta-navy'}`}>
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center">
          <Loader2 size={24} className="animate-spin mx-auto text-konecta-navy" />
          <p className="text-xs text-gray-400 mt-2">A sincronizar fila em tempo real...</p>
        </div>
      ) : (
        <>
          {/* 1. Reports */}
          {subTab === 'reports' && (
            <div className="space-y-4">
              {visibleReports.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-gray-200 rounded-2xl text-xs text-gray-400">
                  Nenhuma denúncia neste filtro.
                </div>
              ) : (
                visibleReports.map((rep) => {
                  const targetBody =
                    rep.target_content?.body ||
                    rep.target_content?.caption ||
                    rep.target_content?.title ||
                    rep.target_content?.description ||
                    '';
                  return (
                    <div key={rep.id} className="p-5 rounded-2xl border border-gray-200 bg-gray-50/50 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 font-black uppercase text-[10px]">
                            {rep.target_type}
                          </span>
                          <span className="font-bold text-konecta-navy">
                            Autor: {rep.target_author?.display_name || rep.target_author?.username || rep.target_author?.user_id || 'N/D'}
                          </span>
                          <span className="text-gray-400">·</span>
                          <span className="text-gray-600">
                            Denunciante: {rep.reporter?.display_name || rep.reporter?.username || rep.reporter_id || 'Membro'}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold uppercase text-gray-400">
                          {rep.status} · {new Date(rep.created_at).toLocaleString('pt-AO')}
                        </span>
                      </div>

                      <div className="bg-white p-3.5 rounded-xl border border-gray-100 text-xs space-y-2.5">
                        <p className="font-bold text-red-700">Motivo: {rep.reason}</p>
                        {targetBody && (
                          <p className="text-gray-700 italic">"{targetBody}"</p>
                        )}
                        {(rep.target_content?.video_url ||
                          rep.target_content?.image_url ||
                          rep.target_content?.thumbnail_url ||
                          rep.target_type === 'reel') && (
                          <div className="pt-1">
                            <RealContentMediaPreview
                              contentType={rep.target_type}
                              imageUrl={rep.target_content?.image_url}
                              videoUrl={rep.target_content?.video_url}
                              thumbnailUrl={rep.target_content?.thumbnail_url}
                              title={targetBody || rep.target_type}
                              variant="admin-card"
                              onOpenImage={(url) => setLightboxUrl(url)}
                            />
                            {Array.isArray(rep.target_content?.media_items) &&
                              rep.target_content.media_items.length > 1 && (
                                <div className="flex flex-wrap gap-2 mt-2">
                                  {rep.target_content.media_items.slice(1, 5).map((m: any, idx: number) => (
                                    <RealContentMediaPreview
                                      key={idx}
                                      contentType={m.media_type}
                                      imageUrl={m.media_type !== 'video' ? m.url : null}
                                      videoUrl={m.media_type === 'video' ? m.url : null}
                                      variant="admin-compact"
                                      onOpenImage={(url) => setLightboxUrl(url)}
                                    />
                                  ))}
                                </div>
                              )}
                          </div>
                        )}
                        {(rep.target_content?.storage_provider || rep.target_content?.upload_incomplete) && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            {rep.target_content?.storage_provider && (
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold ${
                                  rep.target_content.storage_provider === 'r2'
                                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                    : 'bg-gray-100 text-gray-600 border border-gray-200'
                                }`}
                              >
                                {rep.target_content.storage_provider === 'r2'
                                  ? 'Cloudflare R2'
                                  : 'Cloudinary Legado'}
                              </span>
                            )}
                            {rep.target_content?.format && (
                              <span className="text-gray-500 uppercase font-mono">
                                {rep.target_content.format}
                              </span>
                            )}
                            {typeof rep.target_content?.bytes === 'number' && rep.target_content.bytes > 0 && (
                              <span className="text-gray-500">
                                {(rep.target_content.bytes / (1024 * 1024)).toFixed(2)} MB
                              </span>
                            )}
                            {rep.target_content?.upload_incomplete && (
                              <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 font-bold">
                                Ficheiro de vídeo ausente/incompleto
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {isPendingStatus(rep.status) && (
                        <div className="space-y-2.5 pt-2 border-t border-gray-100">
                          <input
                            type="text"
                            value={noteMap[rep.id] || ''}
                            onChange={(e) => setNoteMap((prev) => ({ ...prev, [rep.id]: e.target.value }))}
                            placeholder="Justificação administrativa obrigatória (mín. 3 caracteres)..."
                            className="input-konecta w-full text-xs bg-white"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busyId === rep.id}
                              onClick={() => handleResolveReport(rep.id, 'approve_content')}
                              className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1"
                            >
                              <CheckCircle size={13} /> Aprovar Conteúdo
                            </button>
                            <button
                              type="button"
                              disabled={busyId === rep.id}
                              onClick={() => handleResolveReport(rep.id, 'dismiss_report')}
                              className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold flex items-center gap-1"
                            >
                              <XCircle size={13} /> Rejeitar Denúncia
                            </button>
                            <button
                              type="button"
                              disabled={busyId === rep.id}
                              onClick={() => handleResolveReport(rep.id, 'remove_content')}
                              className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold flex items-center gap-1"
                            >
                              <Trash2 size={13} /> Remover Conteúdo
                            </button>
                            <button
                              type="button"
                              disabled={busyId === rep.id}
                              onClick={() => handleResolveReport(rep.id, 'warn_user')}
                              className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold flex items-center gap-1"
                            >
                              <AlertTriangle size={13} /> Advertir Autor
                            </button>
                            <button
                              type="button"
                              disabled={busyId === rep.id}
                              onClick={() => handleResolveReport(rep.id, 'suspend_user')}
                              className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1"
                            >
                              <Ban size={13} /> Suspender Autor
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 2. Comment Reports */}
          {subTab === 'comment_reports' && (
            <div className="space-y-4">
              {visibleCommentReports.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-gray-200 rounded-2xl text-xs text-gray-400">
                  Nenhuma denúncia de comentário neste filtro.
                </div>
              ) : (
                visibleCommentReports.map((cr) => (
                  <div key={cr.id} className="p-5 rounded-2xl border border-gray-200 bg-gray-50/50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-konecta-navy">
                        Autor do Comentário: {cr.target_author?.display_name || cr.target_author?.username || 'Membro'}
                      </span>
                      <span className="text-gray-500">
                        Denunciante: {cr.reporter?.display_name || cr.reporter?.username || cr.reporter_id || 'Membro'}
                      </span>
                    </div>
                    <div className="bg-white p-3.5 rounded-xl border border-gray-100 text-xs space-y-2">
                      <p className="font-bold text-red-700">Motivo: {cr.reason}</p>
                      <p className="text-gray-700 italic">"{cr.comment?.body || 'Comentário indisponível'}"</p>
                      {(cr.comment?.video_url || cr.comment?.image_url || cr.comment?.thumbnail_url) && (
                        <div className="pt-1">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                            Média da publicação comentada
                          </span>
                          <RealContentMediaPreview
                            contentType="post"
                            imageUrl={cr.comment?.image_url}
                            videoUrl={cr.comment?.video_url}
                            thumbnailUrl={cr.comment?.thumbnail_url}
                            variant="admin-compact"
                            onOpenImage={(url) => setLightboxUrl(url)}
                          />
                        </div>
                      )}
                    </div>
                    {isPendingStatus(cr.status) && (
                      <div className="space-y-2 pt-2 border-t border-gray-100">
                        <input
                          type="text"
                          value={noteMap[`c_${cr.id}`] || ''}
                          onChange={(e) => setNoteMap((prev) => ({ ...prev, [`c_${cr.id}`]: e.target.value }))}
                          placeholder="Justificação administrativa obrigatória..."
                          className="input-konecta w-full text-xs bg-white"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyId === `c_${cr.id}`}
                            onClick={() => handleResolveCommentReport(cr.id, 'approve_content')}
                            className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold"
                          >
                            Aprovar Comentário
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `c_${cr.id}`}
                            onClick={() => handleResolveCommentReport(cr.id, 'dismiss_report')}
                            className="px-3 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-bold"
                          >
                            Rejeitar Denúncia
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `c_${cr.id}`}
                            onClick={() => handleResolveCommentReport(cr.id, 'remove_content')}
                            className="px-3 py-2 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-bold"
                          >
                            Remover Comentário
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `c_${cr.id}`}
                            onClick={() => handleResolveCommentReport(cr.id, 'warn_user')}
                            className="px-3 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold"
                          >
                            Advertir Autor
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* 3. Moderation Queue */}
          {subTab === 'queue' && (
            <div className="space-y-4">
              {visibleQueue.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-gray-200 rounded-2xl text-xs text-gray-400">
                  Fila de moderação vazia neste filtro.
                </div>
              ) : (
                visibleQueue.map((item) => (
                  <div key={item.id} className="p-5 rounded-2xl border border-gray-200 bg-gray-50/50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-konecta-navy text-white text-[10px] font-black uppercase">
                          {item.content_type || 'conteúdo'}
                        </span>
                        <span className="text-[11px] font-bold text-amber-700">Prioridade {item.priority || 1}</span>
                        <span className="text-[11px] text-gray-400">{new Date(item.created_at).toLocaleString('pt-AO')}</span>
                      </div>
                      <span className="text-[10px] font-mono text-gray-400">{item.content_id || item.id}</span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-start gap-3 bg-white p-3.5 rounded-xl border border-gray-100">
                      {(item.target_content?.video_url ||
                        item.target_content?.image_url ||
                        item.target_content?.thumbnail_url ||
                        item.content_type === 'reel') && (
                        <RealContentMediaPreview
                          contentType={item.content_type}
                          imageUrl={item.target_content?.image_url}
                          videoUrl={item.target_content?.video_url}
                          thumbnailUrl={item.target_content?.thumbnail_url}
                          title={item.content_excerpt || item.target_content?.title}
                          variant={item.content_type === 'reel' || item.target_content?.video_url ? 'admin-card' : 'admin-compact'}
                          onOpenImage={(url) => setLightboxUrl(url)}
                        />
                      )}
                      <div className="flex-1 min-w-0 space-y-1 text-xs">
                        {item.target_content?.organization_name && (
                          <p className="text-[11px] font-bold text-konecta-gold">
                            Organização: {item.target_content.organization_name}
                          </p>
                        )}
                        {item.target_author && (
                          <p className="font-bold text-konecta-navy">
                            Autor: {item.target_author.display_name || item.target_author.username || item.target_author.user_id}
                          </p>
                        )}
                        <p className="text-gray-800">
                          "{item.content_excerpt ||
                            item.target_content?.body ||
                            item.target_content?.caption ||
                            item.target_content?.title ||
                            item.target_content?.description ||
                            'Sem texto de pré-visualização'}"
                        </p>
                        {(item.target_content?.storage_provider || item.target_content?.upload_incomplete) && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                            {item.target_content?.storage_provider && (
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold ${
                                  item.target_content.storage_provider === 'r2'
                                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                    : 'bg-gray-100 text-gray-600 border border-gray-200'
                                }`}
                              >
                                {item.target_content.storage_provider === 'r2'
                                  ? 'Cloudflare R2'
                                  : 'Cloudinary Legado'}
                              </span>
                            )}
                            {item.target_content?.format && (
                              <span className="text-gray-500 uppercase font-mono">
                                {item.target_content.format}
                              </span>
                            )}
                            {typeof item.target_content?.bytes === 'number' && item.target_content.bytes > 0 && (
                              <span className="text-gray-500">
                                {(item.target_content.bytes / (1024 * 1024)).toFixed(2)} MB
                              </span>
                            )}
                            {item.target_content?.storage_key && (
                              <span className="text-gray-400 font-mono truncate max-w-[260px]" title={item.target_content.storage_key}>
                                {item.target_content.storage_key}
                              </span>
                            )}
                            {item.target_content?.upload_incomplete && (
                              <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 font-bold">
                                Upload incompleto (sem URL de vídeo)
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    {isPendingStatus(item.status) ? (
                      <div className="space-y-2 pt-2 border-t border-gray-100">
                        <div className="flex flex-col md:flex-row gap-2">
                          <input
                            type="text"
                            value={noteMap[`q_${item.id}`] || ''}
                            onChange={(e) => setNoteMap((prev) => ({ ...prev, [`q_${item.id}`]: e.target.value }))}
                            placeholder="Motivo da decisão (moderation_decide)..."
                            className="input-konecta flex-1 text-xs bg-white"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busyId === `q_${item.id}`}
                              onClick={() => handleQueueDecision(item.id, 'approve')}
                              className="btn-primary py-2 px-3.5 text-xs font-bold disabled:opacity-60"
                            >
                              {busyId === `q_${item.id}` ? 'A processar...' : 'Aprovar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPinModalItem(item)}
                              className="py-2 px-3.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold inline-flex items-center gap-1"
                            >
                              <Pin size={13} />
                              <span>Afixar</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === `q_${item.id}`}
                              onClick={() => handleQueueDecision(item.id, 'reject')}
                              className="py-2 px-3.5 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-bold disabled:opacity-60"
                            >
                              Remover
                            </button>
                            <button
                              type="button"
                              disabled={busyId === `q_${item.id}`}
                              onClick={() => handleQueueDecision(item.id, 'escalate')}
                              className="py-2 px-3.5 rounded-xl bg-gray-100 text-gray-800 border border-gray-200 text-xs font-bold disabled:opacity-60"
                            >
                              Escalar
                            </button>
                          </div>
                        </div>
                        {queueErrorMap[`q_${item.id}`] && (
                          <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
                            {queueErrorMap[`q_${item.id}`]}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-end pt-2 border-t border-gray-100">
                        <button
                          type="button"
                          onClick={() => setPinModalItem(item)}
                          className="py-1.5 px-3 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Pin size={13} />
                          <span>Afixar nos Destaques</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* 4. Appeals */}
          {subTab === 'appeals' && (
            <div className="space-y-4">
              {visibleAppeals.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-gray-200 rounded-2xl text-xs text-gray-400">
                  Nenhum recurso pendente no momento.
                </div>
              ) : (
                visibleAppeals.map((ap) => (
                  <div key={ap.id} className="p-5 rounded-2xl border border-gray-200 bg-gray-50/50 space-y-3">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-konecta-navy">
                        Recorrente: {ap.appellant?.display_name || ap.appellant?.username || ap.appellant_id}
                      </span>
                      <span className="uppercase font-bold text-[10px] text-amber-700">{ap.status}</span>
                    </div>
                    <div className="bg-white p-3.5 rounded-xl border border-gray-100 space-y-2.5">
                      <p className="text-xs text-gray-700">{ap.explanation}</p>
                      {(ap.target_content?.video_url ||
                        ap.target_content?.image_url ||
                        ap.target_content?.thumbnail_url) && (
                        <RealContentMediaPreview
                          contentType={ap.target_content?.content_type}
                          imageUrl={ap.target_content?.image_url}
                          videoUrl={ap.target_content?.video_url}
                          thumbnailUrl={ap.target_content?.thumbnail_url}
                          variant="admin-card"
                          onOpenImage={(url) => setLightboxUrl(url)}
                        />
                      )}
                    </div>
                    {isPendingStatus(ap.status) && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-gray-100">
                        <input
                          type="text"
                          value={noteMap[`a_${ap.id}`] || ''}
                          onChange={(e) => setNoteMap((prev) => ({ ...prev, [`a_${ap.id}`]: e.target.value }))}
                          placeholder="Justificação da decisão do recurso..."
                          className="input-konecta flex-1 text-xs bg-white"
                        />
                        <button
                          type="button"
                          disabled={busyId === `a_${ap.id}`}
                          onClick={() => handleDecideAppeal(ap.id, true)}
                          className="py-2 px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                        >
                          Aceitar Recurso
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `a_${ap.id}`}
                          onClick={() => handleDecideAppeal(ap.id, false)}
                          className="py-2 px-4 rounded-xl bg-red-600 text-white text-xs font-bold"
                        >
                          Indeferir
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* 5. Audit History */}
          {subTab === 'actions' && (
            <div className="space-y-2.5">
              {actions.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-gray-200 rounded-2xl text-xs text-gray-400">
                  Ainda sem decisões registadas em `moderation_actions`.
                </div>
              ) : (
                actions.map((act) => (
                  <div key={act.id} className="p-4 rounded-2xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      {(act.target_content?.video_url ||
                        act.target_content?.image_url ||
                        act.target_content?.thumbnail_url) && (
                        <RealContentMediaPreview
                          contentType={act.target_content?.content_type || act.target_type}
                          imageUrl={act.target_content?.image_url}
                          videoUrl={act.target_content?.video_url}
                          thumbnailUrl={act.target_content?.thumbnail_url}
                          variant="admin-compact"
                          onOpenImage={(url) => setLightboxUrl(url)}
                        />
                      )}
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-konecta-navy text-white text-[10px] font-bold uppercase">
                            {act.action}
                          </span>
                          <span className="font-bold text-konecta-navy">
                            {act.moderator?.display_name || act.moderator?.username || 'Administrador'}
                          </span>
                          <span className="text-gray-400">→ {act.target_type} ({act.target_id})</span>
                        </div>
                        <p className="text-gray-600">{act.reason}</p>
                      </div>
                    </div>
                    <span className="text-[11px] text-gray-400 shrink-0 tabular-nums">
                      {new Date(act.created_at).toLocaleString('pt-AO')}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </>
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
      <PinToFooterModal
        isOpen={Boolean(pinModalItem)}
        onClose={() => setPinModalItem(null)}
        targetId={pinModalItem?.content_id || pinModalItem?.id || ''}
        targetType={pinModalItem?.content_type || 'post'}
        postData={
          pinModalItem
            ? {
                title:
                  pinModalItem.target_content?.title ||
                  pinModalItem.target_content?.organization_name ||
                  undefined,
                body:
                  pinModalItem.content_excerpt ||
                  pinModalItem.target_content?.body ||
                  pinModalItem.target_content?.content ||
                  undefined,
                image_url: pinModalItem.target_content?.image_url || null,
                video_url: pinModalItem.target_content?.video_url || null,
                thumbnail_url: pinModalItem.target_content?.thumbnail_url || null
              }
            : undefined
        }
      />
    </section>
  );
};
