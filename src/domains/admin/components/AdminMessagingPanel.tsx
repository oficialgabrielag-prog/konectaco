import React, { useState, useEffect } from 'react';
import {
  Send,
  Users,
  User,
  Globe,
  Megaphone,
  CheckCheck,
  Eye,
  Loader2,
  X,
  RefreshCw,
  Bell
} from 'lucide-react';
import { d1Client } from '../../../lib/d1Client';
import { useToast } from '../../../context/UIContext';

interface AdminMessagingPanelProps {
  refreshSignal?: number;
}

export const AdminMessagingPanel: React.FC<AdminMessagingPanelProps> = ({ refreshSignal = 0 }) => {
  const { showToast } = useToast();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [messageType, setMessageType] = useState<'official_notice' | 'platform_update' | 'individual' | 'group' | 'broadcast'>('official_notice');
  const [targetScope, setTargetScope] = useState<'all' | 'group' | 'individual'>('all');
  const [groupSegment, setGroupSegment] = useState<'all' | 'verified' | 'unverified' | 'organizations'>('verified');
  const [groupProvince, setGroupProvince] = useState('');
  const [actionUrl, setActionUrl] = useState('');
  const [sendPush, setSendPush] = useState(true);

  const [userSearch, setUserSearch] = useState('');
  const [candidateUsers, setCandidateUsers] = useState<any[]>([]);
  const [selectedRecipients, setSelectedRecipients] = useState<any[]>([]);

  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [messages, setMessages] = useState<any[]>([]);

  const [inspectMessage, setInspectMessage] = useState<any | null>(null);
  const [recipientsList, setRecipientsList] = useState<any[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);

  const loadMessages = async () => {
    setLoadingHistory(true);
    try {
      const list = await d1Client.admin.listAdminMessages();
      setMessages(list);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadMessages();
  }, [refreshSignal]);

  useEffect(() => {
    if (targetScope !== 'individual') return;
    const timer = setTimeout(async () => {
      const res = await d1Client.admin.listUsers({ q: userSearch.trim() || undefined, limit: 20 });
      setCandidateUsers(res.users || []);
    }, 220);
    return () => clearTimeout(timer);
  }, [userSearch, targetScope]);

  const handleToggleRecipient = (u: any) => {
    const uid = u.user_id || u.id;
    setSelectedRecipients((prev) => {
      if (prev.some((p) => (p.user_id || p.id) === uid)) {
        return prev.filter((p) => (p.user_id || p.id) !== uid);
      }
      return [...prev, u];
    });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      showToast('Preenche o título e a mensagem.', 'error');
      return;
    }
    if (targetScope === 'individual' && selectedRecipients.length === 0) {
      showToast('Seleciona pelo menos um destinatário individual.', 'error');
      return;
    }
    if (sending) return;

    setSending(true);
    try {
      const effectiveType =
        targetScope === 'individual' && messageType === 'broadcast'
          ? 'individual'
          : targetScope === 'group' && messageType === 'broadcast'
            ? 'group'
            : messageType;

      const res = await d1Client.admin.sendAdminMessage({
        title: title.trim(),
        body: body.trim(),
        messageType: effectiveType,
        targetScope,
        recipientIds: selectedRecipients.map((u) => u.user_id || u.id),
        groupFilter: targetScope === 'group' ? { segment: groupSegment, province: groupProvince.trim() || undefined } : undefined,
        actionUrl: actionUrl.trim() || null,
        sendPush
      });

      showToast(
        `Comunicado enviado para ${res?.recipientCount || res?.recipient_count || 0} destinatário(s)!`,
        'success'
      );
      setTitle('');
      setBody('');
      setActionUrl('');
      setSelectedRecipients([]);
      await loadMessages();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao enviar mensagem administrativa.', 'error');
    } finally {
      setSending(false);
    }
  };

  const openRecipientsModal = async (msg: any) => {
    setInspectMessage(msg);
    setLoadingRecipients(true);
    try {
      const list = await d1Client.admin.getAdminMessageRecipients(msg.id);
      setRecipientsList(list);
    } finally {
      setLoadingRecipients(false);
    }
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Compose Admin Message */}
      <form
        onSubmit={handleSend}
        className="lg:col-span-5 bg-white p-6 rounded-3xl border border-gray-100 shadow-xs space-y-4"
      >
        <div className="border-b border-gray-100 pb-3">
          <h3 className="text-base font-bold text-konecta-navy flex items-center gap-2">
            <Megaphone size={17} className="text-konecta-gold" />
            Comunicação Oficial do Administrador
          </h3>
          <p className="text-xs text-gray-500">
            Envia avisos oficiais, atualizações ou mensagens diretas via Supabase e Edge Function `admin-send-message`.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Tipo</label>
            <select
              value={messageType}
              onChange={(e) => setMessageType(e.target.value as any)}
              className="input-konecta w-full text-xs"
            >
              <option value="official_notice">Aviso Oficial</option>
              <option value="platform_update">Atualização da Plataforma</option>
              <option value="broadcast">Comunicado Geral</option>
              <option value="group">Mensagem de Grupo</option>
              <option value="individual">Mensagem Individual</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Alcance</label>
            <select
              value={targetScope}
              onChange={(e) => setTargetScope(e.target.value as any)}
              className="input-konecta w-full text-xs"
            >
              <option value="all">Todos os Utilizadores</option>
              <option value="group">Grupo de Utilizadores</option>
              <option value="individual">Utilizador(es) Específico(s)</option>
            </select>
          </div>
        </div>

        {targetScope === 'group' && (
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Segmento</label>
              <select
                value={groupSegment}
                onChange={(e) => setGroupSegment(e.target.value as any)}
                className="input-konecta w-full text-xs bg-white"
              >
                <option value="verified">Utilizadores Verificados</option>
                <option value="unverified">Contas Não Verificadas</option>
                <option value="organizations">Donos de Empresas / Organizações</option>
                <option value="all">Todos (por província)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Província (opcional)</label>
              <input
                type="text"
                value={groupProvince}
                onChange={(e) => setGroupProvince(e.target.value)}
                placeholder="Ex: Luanda"
                className="input-konecta w-full text-xs bg-white"
              />
            </div>
          </div>
        )}

        {targetScope === 'individual' && (
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Pesquisar utilizador pelo nome ou @username..."
              className="input-konecta w-full text-xs bg-white"
            />
            {selectedRecipients.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedRecipients.map((u) => (
                  <button
                    key={u.user_id || u.id}
                    type="button"
                    onClick={() => handleToggleRecipient(u)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-konecta-navy text-white text-[11px] font-bold"
                  >
                    <span>{u.full_name || u.display_name}</span>
                    <X size={11} />
                  </button>
                ))}
              </div>
            )}
            <div className="max-h-32 overflow-y-auto space-y-1">
              {candidateUsers.map((u) => {
                const uid = u.user_id || u.id;
                const picked = selectedRecipients.some((p) => (p.user_id || p.id) === uid);
                return (
                  <button
                    key={uid}
                    type="button"
                    onClick={() => handleToggleRecipient(u)}
                    className={`w-full text-left px-3 py-1.5 rounded-xl text-xs flex items-center justify-between ${
                      picked ? 'bg-amber-100 text-konecta-navy font-bold' : 'bg-white hover:bg-gray-100 text-gray-700'
                    }`}
                  >
                    <span className="truncate">{u.full_name} (@{u.username || 'membro'})</span>
                    <span className="text-[10px]">{picked ? 'Selecionado' : '+ Selecionar'}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">Título *</label>
          <input
            type="text"
            required
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Atualização Oficial da Plataforma KONECTA"
            className="input-konecta w-full text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">Mensagem *</label>
          <textarea
            rows={4}
            required
            maxLength={2000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Escreve a mensagem oficial que os utilizadores receberão..."
            className="input-konecta w-full text-xs resize-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">Rota ou Link de Ação (opcional)</label>
          <input
            type="text"
            value={actionUrl}
            onChange={(e) => setActionUrl(e.target.value)}
            placeholder="Ex: /verification ou /reels"
            className="input-konecta w-full text-xs"
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            checked={sendPush}
            onChange={(e) => setSendPush(e.target.checked)}
            className="rounded text-konecta-navy"
          />
          <Bell size={14} className="text-konecta-gold" />
          Enviar também notificação Push para dispositivos registados
        </label>

        <button
          type="submit"
          disabled={sending}
          className="btn-primary w-full py-3 text-xs font-bold flex items-center justify-center gap-2"
        >
          {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          {sending ? 'A enviar comunicado...' : 'Enviar Mensagem Oficial'}
        </button>
      </form>

      {/* Sent Messages History + Read Receipts */}
      <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-gray-100 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-konecta-navy">Mensagens Enviadas & Leituras</h3>
            <p className="text-xs text-gray-500">Consulta histórico de envios e confirma quem já leu cada comunicado.</p>
          </div>
          <button
            type="button"
            onClick={loadMessages}
            disabled={loadingHistory}
            className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-bold text-konecta-navy flex items-center gap-1"
          >
            <RefreshCw size={12} className={loadingHistory ? 'animate-spin' : ''} /> Atualizar
          </button>
        </div>

        {loadingHistory ? (
          <div className="py-12 text-center">
            <Loader2 size={22} className="animate-spin mx-auto text-konecta-navy" />
          </div>
        ) : messages.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-gray-200 rounded-2xl text-xs text-gray-400">
            Nenhuma mensagem administrativa enviada ainda.
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => (
              <div key={msg.id} className="p-4 rounded-2xl border border-gray-200 bg-gray-50/40 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-konecta-navy text-konecta-gold text-[10px] font-black uppercase">
                      {msg.message_type}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500">
                      {msg.target_scope === 'all' ? <Globe size={12} /> : msg.target_scope === 'group' ? <Users size={12} /> : <User size={12} />}
                      {msg.target_scope}
                    </span>
                  </div>
                  <span className="text-[11px] text-gray-400">
                    {new Date(msg.created_at).toLocaleString('pt-AO')}
                  </span>
                </div>

                <h4 className="text-sm font-bold text-konecta-navy">{msg.title}</h4>
                <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">{msg.body}</p>

                <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                  <div className="flex items-center gap-3 text-gray-500 font-semibold">
                    <span>Entregues: <strong className="text-konecta-navy">{msg.delivered_count ?? msg.recipient_count ?? 0}</strong></span>
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <CheckCheck size={13} /> Lidas: <strong>{msg.read_count ?? 0}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openRecipientsModal(msg)}
                    className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-konecta-navy flex items-center gap-1"
                  >
                    <Eye size={13} /> Ver Destinatários
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recipients Read Receipts Modal */}
      {inspectMessage && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-gray-100 space-y-4 my-8 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <span className="text-[10px] font-black uppercase text-konecta-gold tracking-wider">Confirmações de Leitura</span>
                <h4 className="text-base font-bold text-konecta-navy">{inspectMessage.title}</h4>
              </div>
              <button type="button" onClick={() => setInspectMessage(null)} className="p-1.5 rounded-xl hover:bg-gray-100">
                <X size={18} />
              </button>
            </div>

            {loadingRecipients ? (
              <div className="py-10 text-center">
                <Loader2 size={22} className="animate-spin mx-auto text-konecta-navy" />
              </div>
            ) : recipientsList.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-8">Sem destinatários registados.</p>
            ) : (
              <div className="space-y-2">
                {recipientsList.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl border border-gray-100 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center font-bold text-konecta-navy shrink-0 overflow-hidden">
                        {r.profile?.avatar_url ? (
                          <img src={r.profile.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          (r.profile?.display_name || 'M').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-konecta-navy truncate">
                          {r.profile?.display_name || r.profile?.username || r.recipient_id}
                        </p>
                        <p className="text-[10px] text-gray-400">
                          Enviado: {new Date(r.delivered_at || r.created_at).toLocaleString('pt-AO')}
                        </p>
                      </div>
                    </div>

                    {r.read_at ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px] shrink-0">
                        <CheckCheck size={12} /> Lida · {new Date(r.read_at).toLocaleDateString('pt-AO')}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-500 font-bold text-[10px] shrink-0">
                        Não lida
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
