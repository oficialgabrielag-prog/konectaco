import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Bot, CheckCircle2, ClipboardCheck, Code2, Download,
  FileCode2, FileText, LockKeyhole, Plus, RefreshCw, ShieldCheck, Trash2, Upload,
} from 'lucide-react';
import { supabase } from '../../../lib/supabaseClient';

type SourceFile = { name: string; path: string; size: number; content: string };
type Proposal = {
  id: string;
  agent_key: string;
  objective: string;
  source_manifest: Array<{ path: string; bytes: number; sha256: string }>;
  patch?: string;
  risk_flags: string[];
  model: string;
  status: 'pending_review' | 'approved' | 'rejected' | string;
  created_at: string;
  reviewed_at?: string | null;
  review_note?: string | null;
};
type WorkbenchStatus = {
  model: string;
  max_files: number;
  max_file_bytes: number;
  max_total_source_bytes: number;
  sandbox_execution_enabled: boolean;
  production_apply_enabled: boolean;
  note: string;
};

const AGENTS = [
  ['core', 'CORE'], ['community', 'COMMUNITY'], ['security', 'SECURITY'],
  ['creator', 'CREATOR'], ['discovery', 'DISCOVERY'], ['localization', 'LOCALIZATION'],
  ['media', 'MEDIA'], ['partners', 'PARTNERS'], ['product', 'PRODUCT'],
  ['support', 'SUPPORT'], ['analytics', 'ANALYTICS'], ['cyber_guard', 'CYBER GUARD — pausado'],
] as const;
const MAX_FILES = 8;
const MAX_FILE_BYTES = 60_000;
const MAX_TOTAL_BYTES = 200_000;
const ALLOWED_EXTENSIONS = /\.(tsx?|jsx?|css|scss|json|md|html)$/i;
const BLOCKED_NAMES = /(^|\/)(\.env(?:\..*)?|.*secret.*|.*credential.*|.*private.*|id_rsa|.*\.pem)$/i;

async function invokeWorkbench<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('konecta-agent-workbench', { body });
  if (error) throw new Error(error.message || 'Não foi possível contactar a oficina dos agentes.');
  if (!data?.ok) throw new Error(data?.error || 'O serviço devolveu uma resposta inválida.');
  return data as T;
}

export const AgentWorkspacePanel: React.FC = () => {
  const [agent, setAgent] = useState<string>('core');
  const [objective, setObjective] = useState('');
  const [files, setFiles] = useState<SourceFile[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [selectedProposal, setSelectedProposal] = useState<Proposal | null>(null);
  const [serverStatus, setServerStatus] = useState<WorkbenchStatus | null>(null);
  const [taskBusy, setTaskBusy] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [taskMessage, setTaskMessage] = useState('');
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const totalBytes = useMemo(() => files.reduce((sum, file) => sum + file.size, 0), [files]);
  const warnings = selectedProposal?.risk_flags || [];

  const loadProposals = useCallback(async () => {
    const result = await invokeWorkbench<{ proposals: Proposal[] }>({ action: 'list_proposals' });
    setProposals(result.proposals || []);
  }, []);

  const loadStatus = useCallback(async () => {
    const result = await invokeWorkbench<WorkbenchStatus>({ action: 'status' });
    setServerStatus(result);
  }, []);

  useEffect(() => {
    void Promise.all([loadStatus(), loadProposals()]).catch((e: any) => setError(e?.message || 'Não foi possível carregar o serviço.'));
  }, [loadStatus, loadProposals]);

  const addFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []) as (File & { webkitRelativePath?: string })[];
    setError('');
    const accepted: SourceFile[] = [];
    let currentBytes = totalBytes;
    for (const file of selected) {
      const path = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
      if (BLOCKED_NAMES.test(path) || !path.startsWith('src/')) { setError(`Indica um caminho relativo dentro de src/: ${file.name}`); continue; }
      if (!ALLOWED_EXTENSIONS.test(path)) { setError(`Formato não permitido: ${file.name}`); continue; }
      if (file.size > MAX_FILE_BYTES) { setError(`${file.name} excede o limite de 60 KB.`); continue; }
      if (files.length + accepted.length >= MAX_FILES) { setError(`O limite é de ${MAX_FILES} ficheiros por proposta.`); break; }
      if (currentBytes + file.size > MAX_TOTAL_BYTES) { setError('O conjunto de ficheiros excede 200 KB.'); break; }
      accepted.push({ name: file.name, path, size: file.size, content: await file.text() });
      currentBytes += file.size;
    }
    if (accepted.length) setFiles((current) => [...current, ...accepted]);
    if (fileInput.current) fileInput.current.value = '';
  };

  const createProposal = async () => {
    if (objective.trim().length < 12) { setError('Descreve a tarefa com pelo menos 12 caracteres.'); return; }
    if (!files.length) { setError('Adiciona pelo menos um ficheiro de código para o agente analisar.'); return; }
    if (files.some((file) => !file.path.trim() || file.path.startsWith('/') || file.path.split('/').includes('..'))) { setError('Corrige os caminhos relativos dos ficheiros antes de continuar.'); return; }
    setTaskBusy(true); setError(''); setTaskMessage('');
    try {
      const result = await invokeWorkbench<{ proposal: Proposal; note: string }>({
        action: 'create_proposal', agent_key: agent, objective: objective.trim(),
        files: files.map(({ path, content }) => ({ path: path.trim(), content })),
      });
      setSelectedProposal(result.proposal);
      setTaskMessage(`Proposta ${result.proposal.id.slice(0, 8)} criada e guardada para revisão administrativa. ${result.note}`);
      setFiles([]); setObjective('');
      await loadProposals();
    } catch (e: any) {
      setError(e?.message || 'Não foi possível criar a proposta.');
    } finally { setTaskBusy(false); }
  };

  const openProposal = async (id: string) => {
    setError('');
    try {
      const result = await invokeWorkbench<{ proposal: Proposal }>({ action: 'get_proposal', id });
      setSelectedProposal(result.proposal);
    } catch (e: any) { setError(e?.message || 'Não foi possível abrir a proposta.'); }
  };

  const decideProposal = async (decision: 'approved' | 'rejected') => {
    if (!selectedProposal) return;
    setReviewBusy(true); setError('');
    try {
      const result = await invokeWorkbench<{ proposal: Proposal; note: string }>({
        action: 'review_proposal', id: selectedProposal.id, decision,
        note: decision === 'approved' ? 'Revisão administrativa concluída.' : 'Proposta rejeitada na revisão administrativa.',
      });
      setSelectedProposal((current) => current ? { ...current, ...result.proposal } : current);
      setTaskMessage(result.note);
      await loadProposals();
    } catch (e: any) { setError(e?.message || 'Não foi possível registar a decisão.'); }
    finally { setReviewBusy(false); }
  };

  const exportApprovedPatch = async () => {
    if (!selectedProposal) return;
    setReviewBusy(true); setError('');
    try {
      const result = await invokeWorkbench<{ patch: string; note: string }>({ action: 'export_patch', id: selectedProposal.id });
      const blob = new Blob([result.patch.endsWith('\n') ? result.patch : result.patch + '\n'], { type: 'text/x-diff;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `konecta-agent-proposal-${selectedProposal.id.slice(0, 8)}.patch`;
      anchor.click();
      URL.revokeObjectURL(url);
      setTaskMessage(result.note);
    } catch (e: any) { setError(e?.message || 'Não foi possível exportar o patch.'); }
    finally { setReviewBusy(false); }
  };

  return (
    <div className="space-y-6 pb-24">
      <section className="rounded-3xl border border-slate-800 bg-slate-950 p-5 text-white sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2 text-cyan-300 text-xs font-bold uppercase tracking-[0.16em]"><Code2 size={15}/> Oficina de trabalho dos agentes</div>
            <h2 className="mt-2 text-2xl font-black sm:text-3xl">Motor seguro de propostas de código</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">Os agentes recebem ficheiros seleccionados, analisam o código e propõem patches. As propostas ficam guardadas no servidor e exigem revisão administrativa antes da exportação.</p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-emerald-300/10 px-3 py-2 text-xs font-bold text-emerald-200"><ShieldCheck size={14}/> Serviço servidor protegido</span>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Ficheiros por proposta', String(serverStatus?.max_files ?? MAX_FILES)],
            ['Máximo por ficheiro', `${Math.round((serverStatus?.max_file_bytes ?? MAX_FILE_BYTES) / 1024)} KB`],
            ['Propostas guardadas', String(proposals.length)],
            ['Aplicação em produção', 'Bloqueada'],
          ].map(([label, value]) => <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-3"><p className="text-[11px] text-slate-400">{label}</p><p className="mt-1 text-lg font-black">{value}</p></div>)}
        </div>
        {serverStatus && <p className="mt-4 text-xs text-slate-400">Modelo: {serverStatus.model}. {serverStatus.note}</p>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2"><Bot className="text-indigo-700" size={19}/><h3 className="text-lg font-black text-slate-900">1. Enviar código para análise e proposta</h3></div>
        <div className="grid gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
          <label className="text-xs font-bold text-slate-600">Agente responsável<select value={agent} onChange={(event) => setAgent(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm">{AGENTS.map(([key, label]) => <option key={key} value={key} disabled={key === 'cyber_guard'}>{label}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-600">Objectivo e resultado esperado<textarea value={objective} onChange={(event) => setObjective(event.target.value)} rows={3} maxLength={3000} placeholder="Ex.: corrigir o fluxo de notificações sem alterar outras funcionalidades..." className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-3 text-sm font-normal outline-none focus:border-indigo-500"/></label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => fileInput.current?.click()} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"><Upload size={15}/> Adicionar ficheiros</button>
          <input ref={fileInput} type="file" multiple accept=".ts,.tsx,.js,.jsx,.css,.scss,.json,.md,.sql,.html" onChange={(event) => void addFiles(event)} className="hidden" />
          <button type="button" disabled={taskBusy || !serverStatus} onClick={() => void createProposal()} className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-800 disabled:opacity-50"><Plus size={15}/>{taskBusy ? 'A analisar código…' : 'Pedir proposta ao agente'}</button>
          <button type="button" onClick={() => void Promise.all([loadStatus(), loadProposals()]).catch((e: any) => setError(e?.message || 'Falha ao actualizar.'))} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700"><RefreshCw size={15}/> Actualizar</button>
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-slate-500"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-600"/> O código seleccionado é enviado ao servidor KONECTA e ao Cloudflare Workers AI para gerar a proposta. O conteúdo original não fica guardado na base de dados; ficam apenas o patch e os hashes dos ficheiros. Não anexes segredos nem ficheiros de ambiente.</p>
        {files.length > 0 && <div className="mt-4 space-y-2">{files.map((file, index) => <div key={`${file.name}-${index}`} className="grid gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 sm:grid-cols-[minmax(0,1fr)_110px]">
          <label className="min-w-0 text-[11px] font-bold text-slate-500">Caminho relativo no projecto<input value={file.path} onChange={(event) => setFiles((current) => current.map((item, i) => i === index ? { ...item, path: event.target.value } : item))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-mono text-slate-800"/></label>
          <div className="flex items-center justify-between gap-2"><span className="text-xs text-slate-500">{Math.ceil(file.size / 1024)} KB</span><button type="button" aria-label={`Remover ${file.name}`} onClick={() => setFiles((current) => current.filter((_, i) => i !== index))} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15}/></button></div>
        </div>)}</div>}
        <div className="mt-2 text-xs text-slate-500">{files.length}/{MAX_FILES} ficheiros · {Math.ceil(totalBytes / 1024)} KB de {Math.round(MAX_TOTAL_BYTES / 1024)} KB</div>
        {taskMessage && <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-800">{taskMessage}</div>}
        {error && <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><ClipboardCheck size={19} className="text-indigo-700"/><h3 className="text-lg font-black text-slate-900">2. Propostas guardadas e revisão administrativa</h3></div><span className="text-xs text-slate-500">{proposals.length} registos recentes</span></div>
        {proposals.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Ainda não existem propostas guardadas neste motor.</p> : <div className="space-y-2">{proposals.map((proposal) => <button key={proposal.id} type="button" onClick={() => void openProposal(proposal.id)} className={`flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-left ${selectedProposal?.id === proposal.id ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}><span className="min-w-0"><span className="block truncate text-sm font-bold text-slate-900">{proposal.agent_key.toUpperCase()} · {proposal.objective}</span><span className="mt-1 block text-[11px] text-slate-500">{new Date(proposal.created_at).toLocaleString('pt-AO')} · {proposal.source_manifest?.length || 0} ficheiros</span></span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${proposal.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : proposal.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>{proposal.status === 'approved' ? 'Aprovada' : proposal.status === 'rejected' ? 'Rejeitada' : 'Pendente'}</span></button>)}</div>}
        {selectedProposal && <div className="mt-5 border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-black text-slate-900">Proposta {selectedProposal.id.slice(0, 8)}</p><p className="mt-1 text-xs text-slate-500">Agente: {selectedProposal.agent_key.toUpperCase()} · Modelo: {selectedProposal.model}</p></div><span className="text-xs font-bold text-slate-500">{selectedProposal.status.toUpperCase()}</span></div>
          <p className="mt-3 text-sm text-slate-700">{selectedProposal.objective}</p>
          <div className="mt-3 flex flex-wrap gap-2">{(selectedProposal.source_manifest || []).map((file) => <span key={file.path} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] text-slate-600"><FileCode2 size={12}/>{file.path}</span>)}</div>
          {warnings.length > 0 && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><div className="mb-2 flex items-center gap-2 text-sm font-black text-amber-900"><AlertTriangle size={16}/> Revisão adicional obrigatória</div><ul className="list-disc space-y-1 pl-5 text-xs text-amber-900">{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul><p className="mt-2 text-[11px] text-amber-800">O servidor bloqueia a aprovação e exportação de propostas com estes alertas.</p></div>}
          <textarea readOnly value={selectedProposal.patch || ''} rows={14} spellCheck={false} className="mt-4 w-full rounded-xl border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100"/>
          <div className="mt-4 flex flex-wrap gap-2">
            {selectedProposal.status === 'pending_review' && <>
              <button type="button" disabled={reviewBusy || warnings.length > 0} onClick={() => void decideProposal('approved')} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"><CheckCircle2 size={15}/> Aprovar exportação</button>
              <button type="button" disabled={reviewBusy} onClick={() => void decideProposal('rejected')} className="rounded-xl border border-red-300 px-4 py-2.5 text-sm font-bold text-red-700 disabled:opacity-40">Rejeitar proposta</button>
            </>}
            {selectedProposal.status === 'approved' && <button type="button" disabled={reviewBusy} onClick={() => void exportApprovedPatch()} className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"><Download size={15}/> Exportar patch aprovado</button>}
            <button type="button" onClick={() => { const blob = new Blob([JSON.stringify(selectedProposal, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `konecta-agent-review-${selectedProposal.id.slice(0, 8)}.json`; anchor.click(); URL.revokeObjectURL(url); }} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700"><FileText size={15}/> Exportar relatório</button>
          </div>
          <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500"><LockKeyhole size={14} className="mt-0.5 shrink-0"/> Aprovar permite apenas exportar o patch. Não altera ficheiros no servidor, não executa testes e não publica na KONECTA.</p>
        </div>}
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <div className="flex items-center gap-2 text-sm font-black text-amber-950"><LockKeyhole size={16}/> Executor de testes ainda não activado</div>
        <p className="mt-2 text-xs leading-relaxed text-amber-900">O motor servidor já recebe código, pede propostas ao modelo, valida os caminhos, guarda patches e regista aprovações. Ainda não executa npm/bun, testes ou builds num contentor descartável. Essa etapa exige um executor isolado separado, sem credenciais de produção; até existir e passar testes, não será apresentada como capacidade activa.</p>
      </section>
    </div>
  );
};
