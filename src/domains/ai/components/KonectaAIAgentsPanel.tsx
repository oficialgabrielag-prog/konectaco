import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Bot, CheckCircle2, Clock3, PauseCircle, RefreshCw, Send, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import {
  konectaAiControlCenter,
  type KonectaAIAgent,
  type KonectaAIApproval,
  type KonectaAISnapshot,
  type KonectaAITask,
} from '../services/konectaAiControlCenter';

const AGENT_LABELS: Record<string, string> = {
  analytics: 'Análise e métricas', community: 'Comunidade', core: 'Coordenação central', creator: 'Criadores',
  discovery: 'Descoberta', localization: 'Localização', media: 'Multimédia', partners: 'Parceiros',
  product: 'Produto', security: 'Segurança', support: 'Apoio ao utilizador', cyber_guard: 'Protecção cibernética',
};

export const KonectaAIAgentsPanel: React.FC = () => {
  const [snapshot, setSnapshot] = useState<KonectaAISnapshot | null>(null);
  const [agents, setAgents] = useState<KonectaAIAgent[]>([]);
  const [tasks, setTasks] = useState<KonectaAITask[]>([]);
  const [approvals, setApprovals] = useState<KonectaAIApproval[]>([]);
  const [selectedAgent, setSelectedAgent] = useState('support');
  const [prompt, setPrompt] = useState('Analisa esta necessidade da KONECTA e apresenta uma proposta prática, sem executar alterações: ');
  const [draft, setDraft] = useState<{ text: string; docs: string[]; count: number; model: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statusRes, agentsRes, tasksRes, approvalsRes] = await Promise.all([
        konectaAiControlCenter.status(), konectaAiControlCenter.agents(),
        konectaAiControlCenter.tasks(), konectaAiControlCenter.approvals(),
      ]);
      setSnapshot(statusRes.snapshot);
      setAgents(agentsRes.agents || []);
      setTasks(tasksRes.tasks || []);
      setApprovals(approvalsRes.approvals || []);
      if (!agentsRes.agents?.some((agent) => agent.agent_key === selectedAgent)) {
        setSelectedAgent(agentsRes.agents?.[0]?.agent_key || 'support');
      }
    } catch (e: any) {
      setError(e?.message || 'Não foi possível carregar os agentes.');
    } finally {
      setLoading(false);
    }
  }, [selectedAgent]);

  useEffect(() => { void refresh(); }, [refresh]);

  const runPreview = async () => {
    if (prompt.trim().length < 8) { setError('Escreve uma instrução mais completa.'); return; }
    setPreviewing(true); setError(''); setMessage(''); setDraft(null);
    try {
      const result = await konectaAiControlCenter.preview(selectedAgent, prompt.trim());
      setDraft({ text: result.draft, docs: result.knowledge_document_slugs || [], count: result.knowledge_documents_used || 0, model: result.model });
      setMessage('Pré-visualização concluída. Nenhuma alteração foi executada na KONECTA.');
      await refresh();
    } catch (e: any) { setError(e?.message || 'Falha ao gerar a pré-visualização.'); }
    finally { setPreviewing(false); }
  };

  const addToQueue = async () => {
    if (prompt.trim().length < 8) { setError('Escreve uma instrução mais completa.'); return; }
    setQueueing(true); setError(''); setMessage('');
    try {
      await konectaAiControlCenter.enqueue(selectedAgent, 'Tarefa manual: ' + (AGENT_LABELS[selectedAgent] || selectedAgent), prompt.trim());
      setMessage('Tarefa registada na fila. Ainda não foi executada.');
      await refresh();
    } catch (e: any) { setError(e?.message || 'Não foi possível registar a tarefa.'); }
    finally { setQueueing(false); }
  };

  const cancelTask = async (id: string) => {
    setError('');
    try { await konectaAiControlCenter.cancelTask(id); setMessage('Tarefa cancelada.'); await refresh(); }
    catch (e: any) { setError(e?.message || 'Não foi possível cancelar a tarefa.'); }
  };

  const statCards = snapshot ? [
    { label: 'Agentes registados', value: snapshot.agents_registered, icon: Bot },
    { label: 'Em pausa', value: snapshot.agents_paused, icon: PauseCircle },
    { label: 'Tarefas na fila', value: snapshot.queued_tasks, icon: Clock3 },
    { label: 'Aprovações pendentes', value: snapshot.pending_approvals, icon: ShieldCheck },
  ] : [];

  return (
    <div className="space-y-6 pb-24">
      <section className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-5 sm:p-7 text-white shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-200 text-xs font-bold uppercase tracking-[0.18em]"><Sparkles size={15} /> Inteligência KONECTA</div>
            <h2 className="text-2xl sm:text-3xl font-black mt-2">Centro de Agentes</h2>
            <p className="text-sm text-indigo-100/80 mt-2 max-w-2xl">Gestão e testes controlados dos agentes. Nesta fase, os agentes permanecem em pausa e só podem produzir pré-visualizações ou registar tarefas.</p>
          </div>
          <button onClick={() => void refresh()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 border border-white/20 px-4 py-2.5 text-sm font-bold hover:bg-white/20 disabled:opacity-60">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Atualizar
          </button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6">
          {statCards.map((item) => { const Icon = item.icon; return <div key={item.label} className="rounded-2xl border border-white/10 bg-white/5 p-4"><div className="flex items-center justify-between text-indigo-200"><span className="text-xs">{item.label}</span><Icon size={16} /></div><div className="text-2xl font-black mt-2">{item.value}</div></div>; })}
        </div>
        <div className="flex flex-wrap gap-2 mt-5 text-xs">
          <span className="rounded-full bg-amber-300/15 text-amber-200 border border-amber-200/20 px-3 py-1.5">Sistema {snapshot?.system_enabled ? 'marcado como activo' : 'desativado'}</span>
          <span className="rounded-full bg-emerald-300/15 text-emerald-200 border border-emerald-200/20 px-3 py-1.5">Acções externas bloqueadas</span>
          <span className="rounded-full bg-white/10 text-indigo-100 border border-white/10 px-3 py-1.5">{snapshot?.approved_knowledge_documents ?? '—'} documentos aprovados</span>
        </div>
      </section>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {message && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>}

      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 space-y-4">
        <div><h3 className="text-lg font-black text-slate-900">Testar um agente</h3><p className="text-sm text-gray-500 mt-1">A pré-visualização usa Cloudflare Workers AI. Não publica conteúdos nem altera contas ou dados.</p></div>
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_2fr] gap-3">
          <label className="text-xs font-bold text-gray-600">Agente<select value={selectedAgent} onChange={(e) => setSelectedAgent(e.target.value)} className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-3 text-sm text-slate-900">{agents.map((agent) => <option key={agent.agent_key} value={agent.agent_key}>{AGENT_LABELS[agent.agent_key] || agent.name}</option>)}</select></label>
          <label className="text-xs font-bold text-gray-600">Instrução<textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} maxLength={3000} className="mt-1.5 w-full rounded-xl border border-gray-300 px-3 py-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none" /></label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => void runPreview()} disabled={previewing || queueing || loading} className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-800 disabled:opacity-50"><Sparkles size={16} />{previewing ? 'A gerar...' : 'Testar pré-visualização'}</button>
          <button onClick={() => void addToQueue()} disabled={previewing || queueing || loading} className="inline-flex items-center gap-2 rounded-xl border border-gray-300 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-gray-50 disabled:opacity-50"><Send size={16} />{queueing ? 'A registar...' : 'Registar tarefa na fila'}</button>
        </div>
        {draft && <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 space-y-3"><div className="flex items-center gap-2 text-sm font-bold text-indigo-900"><CheckCircle2 size={17} /> Resultado da pré-visualização</div><p className="text-sm leading-7 text-slate-800 whitespace-pre-wrap">{draft.text}</p><div className="border-t border-indigo-100 pt-3 text-xs text-indigo-900/70"><p>Modelo: {draft.model} · Documentos consultados: {draft.count}</p>{draft.docs.length > 0 && <p className="mt-1">Fontes: {draft.docs.join(', ')}</p>}</div></div>}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4"><Bot size={19} className="text-indigo-700"/><h3 className="text-lg font-black text-slate-900">Agentes registados</h3></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {agents.map((agent) => <div key={agent.agent_key} className="rounded-xl border border-gray-200 p-4"><div className="flex items-start justify-between gap-3"><div><h4 className="font-bold text-slate-900">{AGENT_LABELS[agent.agent_key] || agent.name}</h4><p className="text-xs text-gray-500 mt-1">{agent.agent_key}</p></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${agent.status === 'active' && agent.execution_enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{agent.status === 'paused' || !agent.execution_enabled ? 'Em pausa' : agent.status}</span></div><p className="text-xs text-gray-600 mt-3 leading-relaxed">{agent.description || agent.purpose}</p><p className="text-[11px] text-gray-400 mt-3">Execução automática: desactivada</p></div>)}
          {!agents.length && !loading && <p className="text-sm text-gray-500">Não foi possível obter a lista de agentes.</p>}
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4"><Activity size={19} className="text-indigo-700"/><h3 className="text-lg font-black text-slate-900">Actividade recente</h3></div>
        {tasks.length === 0 ? <p className="text-sm text-gray-500">Ainda não existem tarefas registadas.</p> : <div className="divide-y divide-gray-100">{tasks.slice(0, 12).map((task) => <div key={task.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="text-sm font-bold text-slate-800">{task.title}</p><p className="text-xs text-gray-500 mt-1">{AGENT_LABELS[task.agent_key] || task.agent_key} · {new Date(task.created_at).toLocaleString('pt-AO')}</p></div><div className="flex items-center gap-2"><span className="text-xs rounded-full bg-gray-100 px-2.5 py-1 text-gray-700">{task.status}</span>{['queued','waiting_approval'].includes(task.status) && <button onClick={() => void cancelTask(task.id)} className="text-xs font-bold text-red-600 hover:underline">Cancelar</button>}</div></div>)}</div>}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-3"><ShieldCheck size={19} className="text-indigo-700"/><h3 className="text-lg font-black text-slate-900">Aprovações</h3></div>
        {approvals.length === 0 ? <p className="text-sm text-gray-500">Não há aprovações pendentes.</p> : approvals.map((approval) => <div key={approval.id} className="border-t border-gray-100 py-3"><p className="text-sm font-bold text-slate-800">{approval.description}</p><p className="text-xs text-gray-500 mt-1">{approval.agent_key} · {approval.status}</p></div>)}
        <p className="text-xs text-gray-400 mt-3">As aprovações são apenas consultadas nesta versão. Nenhuma acção externa é executada.</p>
      </section>
      <p className="flex items-center gap-2 text-xs text-gray-500"><XCircle size={14}/> Os agentes ainda não estão ligados à execução automática de tarefas nem às acções da plataforma.</p>
    </div>
  );
};
