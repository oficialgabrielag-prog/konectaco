import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock3,
  Cpu,
  Database,
  Play,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { supabase } from '../../../lib/supabaseClient';

type AgentStatus = 'completed' | 'needs_attention' | 'no_data' | 'failed' | 'not_started' | 'running';

type AgentOutput = {
  id?: string;
  status?: AgentStatus;
  title?: string;
  summary?: string;
  metrics?: Record<string, unknown>;
  recommendations?: string[];
  action_scope?: string;
  action_taken?: boolean;
  action_description?: string | null;
  created_at?: string;
};

type AgentItem = {
  agent_key: string;
  name: string;
  mission: string;
  source_scope: string;
  allowed_action_scope: string;
  active: boolean;
  last_seen_at?: string | null;
  last_status?: AgentStatus;
  outputs_period?: number;
  latest_output?: AgentOutput | null;
};

type OperationsDashboard = {
  generated_at?: string;
  period_hours?: number;
  overview?: Record<string, number | string | null>;
  agents?: AgentItem[];
  recent_outputs?: Array<AgentOutput & { agent_key: string; agent_name?: string }>;
  recent_cycles?: Array<{
    id: string;
    trigger_source: string;
    status: string;
    started_at: string;
    completed_at?: string | null;
    duration_ms?: number | null;
    agents_total: number;
    agents_completed: number;
    agents_needs_attention: number;
    agents_failed: number;
  }>;
};

const STATUS_LABEL: Record<string, string> = {
  completed: 'Concluído',
  needs_attention: 'Atenção necessária',
  no_data: 'Sem dados',
  failed: 'Falhou',
  not_started: 'Ainda não executado',
  running: 'Em execução',
  partial: 'Parcial',
};

const METRIC_LABELS: Record<string, string> = {
  agents_configured: 'Agentes configurados',
  agents_active: 'Agentes ativos',
  agents_without_execution: 'Sem execução habilitada',
  pending_tasks: 'Tarefas pendentes',
  failed_tasks_24h: 'Falhas (24h)',
  tasks_24h: 'Tarefas (24h)',
  posts_24h: 'Publicações (24h)',
  posts_published_24h: 'Publicadas (24h)',
  posts_in_review: 'Publicações em revisão',
  comments_24h: 'Comentários (24h)',
  comments_published_24h: 'Comentários publicados',
  comments_in_review: 'Comentários em revisão',
  moderation_queue_pending: 'Fila de moderação',
  reports_24h: 'Denúncias (24h)',
  reports_pending: 'Denúncias pendentes',
  login_security_events_24h: 'Eventos de segurança',
  audit_events_24h: 'Registos de auditoria',
  tickets_24h: 'Pedidos de apoio',
  tickets_open: 'Pedidos abertos',
  messages_24h: 'Mensagens (24h)',
  videos_24h: 'Vídeos (24h)',
  videos_processing: 'Vídeos a processar',
  videos_failed: 'Vídeos com falha',
  schedules_created_24h: 'Agendamentos (24h)',
  upcoming_schedules: 'Próximos agendamentos',
  failed_schedules: 'Agendamentos com falha',
  events_created_24h: 'Eventos criados',
  upcoming_events: 'Eventos futuros',
  published_events: 'Eventos publicados',
  new_published_posts: 'Novas publicações',
  knowledge_documents_total: 'Documentos',
  knowledge_documents_approved: 'Documentos aprovados',
  app_downloads_24h: 'Instalações',
  book_sales_records_24h: 'Registos de vendas',
  organization_requests_pending: 'Verificações pendentes',
  ideas_created_24h: 'Ideias (24h)',
  ideas_open: 'Ideias abertas',
};

function formatDate(value?: string | null) {
  if (!value) return 'Ainda sem execução';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Data indisponível'
    : date.toLocaleString('pt-AO', { dateStyle: 'short', timeStyle: 'short' });
}

function StatusPill({ status }: { status?: string }) {
  const tone = status === 'completed'
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : status === 'failed'
      ? 'bg-red-50 text-red-700 border-red-200'
      : status === 'needs_attention'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-slate-50 text-slate-600 border-slate-200';
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-bold ${tone}`}>{STATUS_LABEL[status || ''] || status || 'Sem estado'}</span>;
}

export const AgentOperationsCenter: React.FC = () => {
  const [dashboard, setDashboard] = useState<OperationsDashboard | null>(null);
  const [period, setPeriod] = useState(168);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const loadDashboard = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('konecta-ai-operations', {
        body: { action: 'dashboard', hours: period },
      });
      if (invokeError) throw new Error(data?.error || invokeError.message || 'Não foi possível carregar os resultados dos agentes.');
      if (!data?.ok || !data?.dashboard) throw new Error(data?.error || 'O servidor não devolveu o painel operacional.');
      setDashboard(data.dashboard as OperationsDashboard);
      setLastRefresh(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar o Centro de Operações.');
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    void loadDashboard(true);
    const timer = window.setInterval(() => void loadDashboard(false), 60_000);
    return () => window.clearInterval(timer);
  }, [loadDashboard]);

  const runCycle = async () => {
    setRunning(true);
    setError(null);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('konecta-ai-operations', {
        body: { action: 'run_now' },
      });
      if (invokeError) throw new Error(data?.error || invokeError.message || 'Não foi possível iniciar o ciclo.');
      if (!data?.ok) throw new Error(data?.error || 'O ciclo não foi concluído.');
      await loadDashboard(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao executar o ciclo.');
    } finally {
      setRunning(false);
    }
  };

  const overview = dashboard?.overview || {};
  const agents = dashboard?.agents || [];
  const counts = useMemo(() => ({
    needsAttention: agents.filter((agent) => (agent.latest_output?.status || agent.last_status) === 'needs_attention').length,
    failed: agents.filter((agent) => (agent.latest_output?.status || agent.last_status) === 'failed').length,
    withoutOutput: agents.filter((agent) => !agent.latest_output).length,
  }), [agents]);

  if (loading && !dashboard) {
    return <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center"><RefreshCw className="mx-auto mb-3 animate-spin text-konecta-navy" /><p className="text-sm text-slate-500">A carregar resultados dos agentes…</p></div>;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-5 sm:p-7 text-white shadow-lg">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-[.2em] text-blue-200"><Cpu size={14} /> Inteligência operacional KONECTA</div>
            <h2 className="text-2xl font-black sm:text-3xl">Centro de Operações dos Agentes</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">Acompanha o trabalho de cada agente através de resultados gravados no banco de dados, métricas verificáveis e alertas operacionais.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void loadDashboard(true)} disabled={loading || running} className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15 disabled:opacity-50"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Atualizar</button>
            <button type="button" onClick={() => void runCycle()} disabled={running || loading} className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-xs font-black text-white hover:bg-blue-400 disabled:opacity-50"><Play size={14} /> {running ? 'A executar ciclo…' : 'Executar ciclo agora'}</button>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Ligado ao Supabase</span>
          <span>•</span><span>Atualização automática a cada 60 segundos</span>
          {lastRefresh && <><span>•</span><span>Atualizado às {lastRefresh.toLocaleTimeString('pt-AO')}</span></>}
        </div>
      </div>

      {error && <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><AlertTriangle size={18} className="mt-0.5 shrink-0" /><span>{error}</span></div>}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><h3 className="text-lg font-black text-konecta-navy">Indicadores do sistema</h3><p className="text-xs text-slate-500">Resumo do período selecionado, calculado no banco de dados.</p></div>
        <select value={period} onChange={(event) => setPeriod(Number(event.target.value))} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-konecta-navy"><option value={24}>Últimas 24 horas</option><option value={168}>Últimos 7 dias</option><option value={720}>Últimos 30 dias</option></select>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: 'Agentes registados', value: overview.agents_total ?? '—', icon: Cpu },
          { label: 'Com atividade recente', value: overview.agents_seen ?? 0, icon: Activity },
          { label: 'Ciclos realizados', value: overview.cycles_period ?? 0, icon: Clock3 },
          { label: 'Relatórios guardados', value: overview.outputs_period ?? 0, icon: Database },
          { label: 'Precisam de atenção', value: overview.outputs_needing_attention ?? 0, icon: AlertTriangle },
        ].map((item) => {
          const Icon = item.icon;
          return <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between gap-2"><span className="text-[11px] font-semibold text-slate-500">{item.label}</span><Icon size={16} className="text-slate-400" /></div><div className="mt-2 text-2xl font-black tabular-nums text-konecta-navy">{item.value}</div></div>;
        })}
      </div>

      <div className="flex items-end justify-between gap-3"><div><h3 className="text-lg font-black text-konecta-navy">Agentes acompanhados</h3><p className="text-xs text-slate-500">Cada cartão mostra a última entrega real guardada.</p></div><div className="flex flex-wrap gap-2 text-[11px]"><span className="rounded-full bg-amber-50 px-2.5 py-1 font-bold text-amber-800">{counts.needsAttention} atenção</span><span className="rounded-full bg-red-50 px-2.5 py-1 font-bold text-red-700">{counts.failed} falhas</span><span className="rounded-full bg-slate-100 px-2.5 py-1 font-bold text-slate-600">{counts.withoutOutput} sem entrega</span></div></div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {agents.map((agent) => {
          const output = agent.latest_output;
          const status = output?.status || agent.last_status || 'not_started';
          const metrics = Object.entries(output?.metrics || {}).filter(([, value]) => ['number', 'string'].includes(typeof value)).slice(0, 7);
          const recommendations = (output?.recommendations || []).slice(0, 3);
          return <article key={agent.agent_key} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h4 className="font-black text-konecta-navy">{agent.name}</h4><p className="mt-1 text-xs text-slate-500">{agent.mission}</p></div><StatusPill status={status} /></div>
            <div className="mt-4 rounded-xl bg-slate-50 p-3"><div className="text-xs font-extrabold text-slate-700">{output?.title || 'À espera do primeiro relatório'}</div><p className="mt-1 text-xs leading-relaxed text-slate-600">{output?.summary || 'Ainda não existe uma entrega guardada para este agente.'}</p></div>
            {metrics.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{metrics.map(([key, value]) => <span key={key} className="rounded-lg border border-slate-100 bg-white px-2.5 py-1.5 text-[10px] text-slate-600">{METRIC_LABELS[key] || key}: <b className="text-slate-900">{Array.isArray(value) ? value.join(', ') : String(value)}</b></span>)}</div>}
            {recommendations.length > 0 && <div className="mt-3"><div className="mb-1 text-[10px] font-black uppercase tracking-wider text-slate-500">Próximos passos recomendados</div><ul className="space-y-1 pl-4 text-xs text-slate-600">{recommendations.map((recommendation, index) => <li key={index} className="list-disc">{recommendation}</li>)}</ul></div>}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[10px] text-slate-400"><span>Último ciclo: {formatDate(agent.last_seen_at || output?.created_at)}</span><span>{agent.outputs_period ?? 0} entregas neste período</span></div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500"><span>Permissões: {output?.action_scope || agent.allowed_action_scope}</span><span className={output?.action_taken ? 'font-bold text-emerald-700' : ''}>{output?.action_taken ? `Ação: ${output.action_description || 'registada'}` : 'Relatório; sem alteração direta à aplicação'}</span></div>
          </article>;
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="mb-4 font-black text-konecta-navy">Resultados recentes</h3><div className="space-y-3">{(dashboard?.recent_outputs || []).slice(0, 10).map((output, index) => <div key={output.id || `${output.agent_key}-${index}`} className="flex gap-3 border-b border-slate-100 pb-3 last:border-0"><span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${output.status === 'completed' ? 'bg-emerald-500' : output.status === 'failed' ? 'bg-red-500' : 'bg-amber-500'}`} /><div className="min-w-0"><div className="text-xs font-bold text-slate-800">{output.agent_name || output.agent_key} · {output.title}</div><p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{output.summary}</p><p className="mt-1 text-[10px] text-slate-400">{formatDate(output.created_at)} · {STATUS_LABEL[output.status || ''] || output.status}</p></div></div>)}{!dashboard?.recent_outputs?.length && <p className="text-xs text-slate-500">Ainda não existem resultados registados.</p>}</div></section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="mb-4 font-black text-konecta-navy">Histórico dos ciclos</h3><div className="space-y-3">{(dashboard?.recent_cycles || []).slice(0, 10).map((cycle) => <div key={cycle.id} className="flex gap-3 border-b border-slate-100 pb-3 last:border-0"><Clock3 size={16} className="mt-0.5 shrink-0 text-slate-400" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-bold text-slate-800">Ciclo {cycle.id.slice(0, 8)}</span><StatusPill status={cycle.status} /></div><p className="mt-1 text-[11px] text-slate-500">{formatDate(cycle.started_at)} · {cycle.agents_total} agentes · {cycle.agents_completed} concluídos · {cycle.agents_needs_attention} atenção · {cycle.agents_failed} falhas</p></div></div>)}{!dashboard?.recent_cycles?.length && <p className="text-xs text-slate-500">Ainda não existem ciclos registados.</p>}</div></section>
      </div>

      <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-xs leading-relaxed text-blue-950"><div className="mb-1 flex items-center gap-2 font-black"><ShieldCheck size={15} /> Segurança e limites de execução</div>Este centro apresenta relatórios e métricas agregadas. Não concede aos agentes permissão para alterar perfis, pagamentos, verificações, permissões, mensagens ou código. A moderação de publicações e comentários permanece no processo específico já autorizado, limitado à alteração do estado desses conteúdos. As tarefas que exigem decisão humana continuam protegidas.</div>
      <div className="flex items-center justify-between text-[10px] text-slate-400"><span>Último ciclo registado: {formatDate(String(overview.last_cycle || ''))}</span><span>Atualização automática: 60 segundos</span></div>
    </div>
  );
};

export default AgentOperationsCenter;
